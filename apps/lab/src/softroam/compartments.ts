/** Optional one-cell physics. All jobs use the same interference curve. Occupancy
 * affects contact, access to substrate, transport, carrying cost and space only.
 * No rule consults the lineage recorder, colour or identity of a specialist. */
import { roamHash } from '../roam/kernel.ts';
import type { SoftRoamWorld } from './kernel.ts';
import { Solutes } from './solutes.ts';

export interface CompartmentRules {
  room: number;
  interference: number; // Q = 256
  light: number; // maximum matter per tile per step
  exchange: 'fixed' | 'diffusion' | 'production' | 'solute' | 'channels';
  tide?: boolean;
  spring?: boolean;
  machinery?: number; // per active job, Q16
  poreCapacity?: number; // maximum passive flow per channel per step
  dayLength?: number;
  // Counterfactuals used only by the matched arms in the founder assay.
  randomPartitionControl?: boolean;
  freeJobUpkeep?: boolean;
  fixedDigest?: boolean;
  noCapture?: boolean;
}

export const SPECK_RULES: CompartmentRules = { room: 2, interference: 128, light: 12, exchange: 'fixed' };
export const TIDE_RULES: CompartmentRules = { room: 8, interference: 224, light: 8, exchange: 'diffusion', tide: true };
export const SPRING_RULES: CompartmentRules = { ...TIDE_RULES, interference: 128, light: 16, spring: true, exchange: 'solute' };
export const CHANNEL_RULES: CompartmentRules = { ...SPRING_RULES, interference: 224, machinery: 7168, exchange: 'channels' };
export const HABITATS: Record<string, CompartmentRules> = {
  plain: SPECK_RULES, tide: TIDE_RULES, spring: SPRING_RULES, cost: CHANNEL_RULES,
  short: { ...CHANNEL_RULES, dayLength: 40 },
  moderate: { ...CHANNEL_RULES, machinery: 3072 },
  inlet: { ...CHANNEL_RULES, machinery: 2048 },
  narrow: { ...CHANNEL_RULES, machinery: 2048, poreCapacity: 2 },
};
// Sixteen sites, indexed clockwise in the moving frame. The two long
// structures (feeding edges and paddles) take more material to copy.
export const FOUNDER_RIM = [0, 0, 1, 2, 1, 2, 3, 3, 3, 3, 2, 1, 2, 1, 0, 0];
export const REACH = [512, 336, 232, 464];
const Q = 65536; // yield of a 16-point specialist
export const yieldQ = (b: number, i: number) => b * (16 * (256 - i) + i * b);
const byteGenes = ['gulp', 'digest', 'leak', 'share'] as const;

export class Compartments {
  readonly jobs: Uint8Array;
  readonly solutes?: Solutes;
  readonly rim: Uint8Array;
  readonly generation: Uint32Array;
  readonly founder: Uint32Array;
  readonly capture: Uint32Array;
  readonly bornInside: Uint8Array;
  readonly origin: Uint32Array;
  readonly flux: Int32Array;
  readonly lightGain: Uint32Array;
  readonly recycled: Uint32Array;
  readonly gulp: Uint8Array;
  readonly digest: Uint8Array;
  readonly leak: Uint8Array;
  readonly share: Uint8Array;
  readonly hostCid: Uint32Array;
  // A slot cache is updated together with the cid link, including on death and reuse.
  readonly outer: Int32Array;
  readonly members = new Map<number, number[]>();
  readonly released: number[] = []; // current step, cids before slot reuse, observer only
  private readonly pendingReleases: number[] = [];
  readonly parents: number[] = [0]; // by cid, retained after death for the inspector
  readonly passed: Uint32Array;
  swallowed = 0;
  innerBirths = 0;
  freed = 0;
  partitions = 0;
  private readonly weight: Uint32Array;
  private readonly sum: Uint32Array;
  private readonly prefix: Uint32Array;
  private readonly waste: Uint32Array;
  private readonly fresh: Uint32Array;
  private readonly lit: number[] = [];

  constructor(private w: SoftRoamWorld, readonly rules: CompartmentRules) {
    const { cap, cfg } = w;
    if (cfg.planMut || cfg.kinds || cfg.drain || cfg.depth || cfg.sier || cfg.pulse || !cfg.day)
      throw new Error('Use plain one-cell plans with planMut 0 and a day for compartments');
    const { room, interference, light, exchange } = rules;
    const pore = rules.poreCapacity ?? 15;
    if (!Number.isInteger(pore) || pore < 1 || pore > 15) throw new Error('Invalid channel capacity');
    if (![1, 2, 4, 8].includes(room) || !Number.isInteger(interference) || interference < 0 || interference > 256 ||
        !Number.isInteger(light) || light < 0 || light > 64 || !['fixed', 'diffusion', 'production', 'solute', 'channels'].includes(exchange)
        || !Number.isInteger(rules.machinery ?? 0) || (rules.machinery ?? 0) < 0 || (rules.machinery ?? 0) > 65536)
      throw new Error('Invalid compartment rules');
    if (exchange === 'solute' || exchange === 'channels') this.solutes = new Solutes(cap);
    this.jobs = new Uint8Array(4 * cap);
    this.rim = new Uint8Array(rules.tide ? 16 * cap : 0);
    this.generation = new Uint32Array(cap);
    this.founder = new Uint32Array(cap);
    this.capture = new Uint32Array(cap);
    this.bornInside = new Uint8Array(cap);
    this.origin = new Uint32Array(cap);
    this.flux = new Int32Array(cap);
    this.lightGain = new Uint32Array(cap);
    this.recycled = new Uint32Array(cap);
    this.gulp = new Uint8Array(cap);
    this.digest = new Uint8Array(cap);
    this.leak = new Uint8Array(cap);
    this.share = new Uint8Array(cap);
    this.outer = new Int32Array(cap).fill(-1);
    this.hostCid = new Uint32Array(cap);
    this.passed = new Uint32Array(cap);
    this.weight = new Uint32Array(cap);
    this.sum = new Uint32Array(w.n);
    this.prefix = new Uint32Array(w.n);
    this.waste = new Uint32Array(cap);
    this.fresh = new Uint32Array(cap);
  }

  init(c: number): void {
    this.solutes?.init(c, this.w.store[c]);
    this.jobs.fill(4, 4 * c, 4 * c + 4);
    if (this.rules.tide) this.rim.set(FOUNDER_RIM, 16 * c);
    this.generation[c] = this.capture[c] = this.bornInside[c] = this.origin[c] = 0;
    this.founder[c] = this.w.cid[c];
    this.flux[c] = this.lightGain[c] = this.recycled[c] = 0;
    this.gulp[c] = 1;
    this.digest[c] = 15;
    this.leak[c] = this.share[c] = this.passed[c] = 0;
    this.parents[this.w.cid[c]] = 0;
  }

  // Reassigning a point changes the outline in that sector, not a sprite
  // index. A single draw can also relocate an existing site without changing
  // the four totals. A new rim only exists when a daughter is actually born.
  setRim(c: number, sites: number[]): void {
    if (sites.length !== 16 || sites.some(j => !Number.isInteger(j) || j < 0 || j > 3)) throw new Error('Invalid rim');
    if (this.rules.tide) this.rim.set(sites, 16 * c);
    this.jobs.fill(0, 4 * c, 4 * c + 4);
    for (const j of sites) this.jobs[4 * c + j]++;
  }

  reach(c: number, heading: number): number {
    const i = ((heading - this.w.heading[c] + 32) & 1023) >>> 6;
    return REACH[this.rim[16 * c + i]];
  }

  splitAt(c: number): number {
    const base = this.w.cfg.birthStore * 2;
    if (!this.rules.tide) return base;
    return Math.max(2 * this.w.cfg.minStore, Math.floor(base * (4 + this.jobs[c * 4] + this.jobs[c * 4 + 3]) / 12));
  }

  // Paddles on opposite sides cancel torque. A paddle moves with the
  // cell's heading. There is no sensor for who else is on board.
  turn(c: number): number {
    let n = 0;
    for (let i = 1; i < 8; i++) {
      if (this.rim[c * 16 + i] === 3) n++;
      if (this.rim[c * 16 + 16 - i] === 3) n--;
    }
    return 2 * n;
  }

  // A sweeping tide returns a fraction of stranded food to the reservoir.
  // Each row is visited once every size steps. No material is created.
  dissolve(): void {
    const w = this.w;
    const start = (w.step % w.size) * w.size;
    for (let i = start; i < start + w.size; i++) {
      const take = (w.food[i] + (roamHash(w.cfg.seed, w.step, i, 520) & 7)) >>> 3;
      w.food[i] -= take;
      w.reservoir += take;
    }
  }

  ancestry(id: number): number[] {
    const ids: number[] = [];
    for (let p = id; p; p = this.parents[p]) ids.push(p);
    return ids;
  }

  private draw(c: number, channel: number): number {
    return roamHash(this.w.cfg.seed, this.w.step, this.w.cid[c], channel);
  }

  private unlink(g: number): void {
    const h = this.outer[g];
    if (h < 0) return;
    const list = this.members.get(h)!;
    list.splice(list.indexOf(g), 1);
    if (!list.length) this.members.delete(h);
    this.outer[g] = -1;
    this.hostCid[g] = this.passed[g] = 0;
    this.origin[g] = this.capture[g] = this.bornInside[g] = 0;
  }

  // The partition control exchanges positions, never matter or identity.
  // Sample distinct previously free cells without replacement. Do not count
  // an ill-defined intervention as evidence against inheritance.
  private randomize(h: number, to: number, targets: number[]): void {
    const w = this.w;
    const guests = this.members.get(h)!.slice();
    const free: number[] = [];
    for (let c = 0; c < w.cap; c++) {
      if (c !== h && c !== to && w.alive[c] && !this.hostCid[c] && !this.members.has(c)) free.push(c);
    }
    if (free.length < guests.length) throw new Error('Not enough free cells for the partition control');
    free.sort((a, b) => w.cid[a] - w.cid[b]);
    for (const g of guests) {
      const pick = this.draw(g, 535) % free.length;
      const replacement = free[pick];
      free[pick] = free[free.length - 1];
      free.pop();
      this.unlink(g);
      this.ride(replacement, g);
      // Every swap leaves the outgoing cell on the replacement's exact
      // spot. This also holds for newborns and earlier ejections, so an
      // earlier target at these coordinates is still occupied. The buckets
      // predate fission and alone may miss this exposed position.
      targets.push(w.x[g], w.y[g]);
      this.enter(h, replacement);
      this.freed++;
      this.released.push(w.cid[g]);
    }
  }

  private spill(h: number): void {
    const list = this.members.get(h);
    if (!list) return;
    for (const g of list) this.pendingReleases.push(g);
    while (list.length) this.unlink(list[list.length - 1]);
  }

  die(c: number): void {
    this.spill(c);
    this.unlink(c);
  }

  settleReleases(): void {
    // Positions are still owned by the same identities until fission.
    // This includes a spill caused by swallowing another occupied cell.
    for (const c of this.pendingReleases) if (this.w.alive[c] && !this.hostCid[c]) {
      this.freed++;
      this.released.push(this.w.cid[c]);
    }
    this.pendingReleases.length = 0;
  }

  private ride(h: number, g: number): void {
    const w = this.w;
    w.x[g] = w.x[h];
    w.y[g] = w.y[h];
    w.vx[g] = w.vx[h];
    w.vy[g] = w.vy[h];
  }

  enter(h: number, g: number): void {
    const list = this.members.get(h) ?? [];
    if (h === g || !this.w.alive[g] || !this.w.alive[h] || this.hostCid[h] || this.hostCid[g] || list.length >= this.rules.room)
      throw new Error('Invalid containment');
    // An occupied cell can itself be eaten. Spill its contents to prevent nesting.
    this.spill(g);
    this.outer[g] = h;
    this.hostCid[g] = this.w.cid[h];
    this.capture[g] = this.w.step;
    this.origin[g] = this.w.cid[g];
    this.ride(h, g);
    list.push(g);
    list.sort((a, b) => this.w.cid[a] - this.w.cid[b]);
    this.members.set(h, list);
  }

  swallow(a: number[], b: number[]): void {
    if (this.rules.noCapture) return;
    const { store, cid } = this.w;
    const wants: { h: number; g: number; rank: number }[] = [];
    for (let k = 0; k < a.length; k++) {
      const h = store[a[k]] >= store[b[k]] ? a[k] : b[k];
      const g = h === a[k] ? b[k] : a[k];
      if (2 * store[g] > store[h] || store[g] === 0) continue;
      const rank = this.draw(h, 400) ^ this.draw(g, 401);
      if ((rank & 255) < this.gulp[h]) wants.push({ h, g, rank });
    }
    wants.sort((x, y) => x.rank - y.rank || cid[x.h] - cid[y.h] || cid[x.g] - cid[y.g]);
    for (const { h, g } of wants) {
      if (this.hostCid[h] || this.hostCid[g] || (this.members.get(h)?.length ?? 0) >= this.rules.room) continue;
      this.enter(h, g);
      this.swallowed++;
    }
  }

  copy(c: number, to: number, targets: number[]): void {
    const { cfg, cid } = this.w;
    this.solutes?.split(c, to, this.w.store[to], this.draw(to, 530) % 3);
    this.parents[cid[to]] = cid[c];
    this.founder[to] = this.founder[c];
    this.generation[to] = this.generation[c] + 1;
    this.jobs.copyWithin(4 * to, 4 * c, 4 * c + 4);
    const threshold = Math.round(cfg.mut * Q);
    const draw = this.draw(to, 410);
    if (this.rules.tide) {
      const offset = to * 16;
      this.rim.copyWithin(offset, c * 16, c * 16 + 16);
      if ((draw & 65535) < threshold) {
        const i = offset + ((draw >>> 16) & 15);
        const from = this.rim[i], dest = (from + 1 + ((draw >>> 20) % 3)) % 4;
        this.rim[i] = dest;
        this.jobs[4 * to + from]--;
        this.jobs[4 * to + dest]++;
      }
      const swap = this.draw(to, 416);
      if ((swap & 65535) < threshold) {
        const i = offset + ((swap >>> 16) & 15), j = offset + ((swap >>> 20) & 15);
        [this.rim[i], this.rim[j]] = [this.rim[j], this.rim[i]];
      }
    } else if ((draw & 65535) < threshold) {
      const from = (draw >>> 16) % 4;
      const dest = (from + 1 + ((draw >>> 18) % 3)) % 4;
      if (this.jobs[4 * to + from]) {
        this.jobs[4 * to + from]--;
        this.jobs[4 * to + dest]++;
      }
    }
    for (let i = 0; i < byteGenes.length; i++) {
      const field = this[byteGenes[i]];
      const r = this.draw(to, 411 + i);
      const delta = (r & 65535) < threshold ? ((r >>> 31) ? 1 : -1) : 0;
      field[to] = Math.min(15, Math.max(0, field[c] + delta));
    }
    if (this.rules.fixedDigest) this.digest[to] = 15;
    if (this.hostCid[c]) {
      this.enter(this.outer[c], to);
      this.passed[to] = this.passed[c];
      this.origin[to] = this.origin[c];
      this.capture[to] = this.capture[c];
      this.bornInside[to] = 1;
      this.innerBirths++;
    } else if (this.members.has(c)) {
      if (this.rules.randomPartitionControl) this.randomize(c, to, targets);
      for (const g of [...this.members.get(c)!]) {
        const depth = this.rules.randomPartitionControl ? 0 : this.passed[g] + 1;
        if (this.draw(g, 415) & 1) {
          const origin = this.origin[g], capture = this.capture[g], born = this.bornInside[g];
          this.unlink(g);
          this.enter(to, g);
          this.origin[g] = origin;
          this.capture[g] = capture;
          this.bornInside[g] = born;
        }
        this.passed[g] = depth;
        this.partitions++;
      }
    }
  }

  job(c: number, j: number): number {
    return yieldQ(this.jobs[c * 4 + j], this.rules.interference);
  }

  bite(c: number, amount: number): number {
    const n = Math.floor((amount * this.job(c, 0) + (this.draw(c, 420) & 65535)) / Q);
    return this.solutes ? Math.min(n, this.solutes.room(c, 0, this.splitAt(c))) : n;
  }

  // Each point of gulp costs 1/256, each cell carried costs 1/32 per step.
  costQ(c: number): number {
    let upkeep = this.rules.tide ? this.digest[c] * 512 : 0;
    if (!this.rules.freeJobUpkeep) {
      if (this.rules.tide) upkeep += (this.jobs[4 * c] + this.jobs[4 * c + 3]) * 768;
      if (this.rules.machinery) for (let j = c * 4; j < c * 4 + 4; j++) if (this.jobs[j]) upkeep += this.rules.machinery;
    }
    return this.gulp[c] * 256 + (this.members.get(c)?.length ?? 0) * 2048 + upkeep;
  }

  // Sample light in proportion to the tile's total demand. Cumulative rounding
  // with one offset per tile never pays more than the integer ceil of its supply.
  illuminate(live: Int32Array, n: number, ground: Uint32Array): void {
    const w = this.w;
    this.released.length = 0;
    this.fresh.set(ground);
    this.lightGain.fill(0);
    this.recycled.fill(0);
    this.flux.fill(0);
    for (const [h, list] of this.members) for (const g of list) this.ride(h, g);
    const tile = (c: number) => (w.y[c] >>> 10) * w.size + (w.x[c] >>> 10);
    const lit = this.lit;
    lit.length = 0;
    this.sum.fill(0);
    this.prefix.fill(0);
    for (let i = 0; i < n; i++) {
      const c = live[i];
      if (this.solutes) this.solutes.pools[c * 3] += ground[c];
      const light = w.light(w.x[c] >>> 10, w.y[c] >>> 10);
      if (this.solutes && !this.solutes.room(c, 1, this.splitAt(c))) continue;
      if (!light || w.store[c] >= 4 * w.cfg.birthStore) continue;
      const amount = this.job(c, 1);
      if (!amount) continue;
      this.weight[c] = amount;
      this.sum[tile(c)] += amount;
      lit.push(c);
    }
    // A fresh order also settles competition for the last units in the reservoir.
    lit.sort((a, b) => this.draw(a, 421) - this.draw(b, 421) || w.cid[a] - w.cid[b]);
    for (const c of lit) {
      if (!w.reservoir) break;
      const t = tile(c);
      const supply = this.rules.light * w.light(w.x[c] >>> 10, w.y[c] >>> 10);
      const denominator = 256 * Math.max(Q, this.sum[t]);
      // sum <= 2^30, supply <= 2^14. All products are exact below 2^45.
      const offset = Math.floor((roamHash(w.cfg.seed, w.step, t, 422) & 65535) * denominator / Q);
      const before = this.prefix[t] * supply + offset;
      this.prefix[t] += this.weight[c];
      const amount = Math.floor((before + this.weight[c] * supply) / denominator) - Math.floor(before / denominator);
      const give = Math.min(w.reservoir, amount, 4 * w.cfg.birthStore - w.store[c],
        this.solutes ? this.solutes.room(c, 1, this.splitAt(c)) : amount);
      if (this.solutes) this.solutes.pools[c * 3 + 1] += give;
      w.reservoir -= give;
      w.store[c] += give;
      this.lightGain[c] = give;
      this.fresh[c] += give;
    }
  }

  paid(c: number, amount: number): void {
    if (amount) this.solutes?.spend(c, amount, this.draw(c, 531) % 3);
    this.waste[this.outer[c] < 0 ? c : this.outer[c]] += amount;
  }

  private recover(c: number): void {
    if (this.solutes) {
      if (!this.solutes.room(c, 2, this.splitAt(c))) { this.w.reservoir++; return; }
      this.solutes.pools[3 * c + 2]++;
    }
    this.w.store[c]++;
    this.fresh[c]++;
    this.recycled[c]++;
  }

  // Each unit of upkeep is offered once. Recovery competes over the local
  // waste stream using exactly the same yield curve even for a lone cell.
  settle(live: Int32Array, n: number): void {
    const { store } = this.w;
    for (let i = 0; i < n; i++) {
      const h = live[i];
      const paid = this.waste[h];
      if (!paid) continue;
      this.waste[h] = 0;
      const list = this.members.get(h);
      let total = this.job(h, 2);
      if (list) for (const g of list) total += this.job(g, 2);
      for (let j = 0; j < paid; j++) {
        let r = this.draw(h, 430 + j) % Math.max(total, Q);
        if (r >= total) this.w.reservoir++;
        else if (r < this.job(h, 2)) this.recover(h);
        else {
          r -= this.job(h, 2);
          for (const g of list!) {
            r -= this.job(g, 2);
            if (r < 0) { this.recover(g); break; }
          }
        }
      }
    }
    for (const [h, list] of this.members) {
      const production = this.rules.exchange === 'production';
      // Shuffle a copy. Neither insertion order nor age gives first access
      // to scarce matter. Keep members in canonical order for partition.
      const order = list.length > 1 ? list.slice() : list;
      for (let k = order.length - 1; k > 0; k--) {
        const pick = this.draw(h, 510 + k) % (k + 1);
        [order[k], order[pick]] = [order[pick], order[k]];
      }
      for (let j = 0; j < list.length; j++) {
        const g = order[j];
        if (this.solutes) {
          const draw = this.draw(g, 532);
          const active = Math.min(store[g], this.digest[h]);
          this.solutes.spend(g, active, draw % 3, h);
          const cap = this.rules.poreCapacity ?? 15;
          const flow = this.solutes.exchange(h, g, this.splitAt(h), this.splitAt(g),
            Math.min(cap, this.share[h]), Math.min(cap, this.leak[g]), (draw >>> 16) % 3, this.rules.exchange === 'channels') - active;
          store[h] -= flow;
          store[g] += flow;
          this.flux[h] -= flow;
          this.flux[g] += flow;
          continue;
        }
        let leak = this.leak[g], share = this.share[h];
        if (this.rules.exchange === 'diffusion') {
          // Relax down the gradient. Even wide-open pores cannot overshoot
          // equal stores. Active digestion is independent of both pores.
          const gap = store[g] - store[h];
          leak = Math.min(leak, Math.max(0, Math.floor(gap / 2)));
          share = Math.min(share, Math.max(0, Math.floor(-gap / 2)));
        } else if (production) {
          // Intercept at most the new product. Receipts don't count a second
          // time as production. Digestion still draws directly from stores.
          leak = Math.min(leak, this.fresh[g]);
          share = Math.min(share, this.fresh[h]);
        }
        const out = Math.min(store[g], this.digest[h] + leak);
        const into = Math.min(store[h], share);
        if (production) this.fresh[h] -= into;
        store[h] += out - into;
        store[g] += into - out;
        this.flux[h] += out - into;
        this.flux[g] += into - out;
      }
    }
  }

  check(c: number): void {
    const h = this.outer[c];
    if (this.solutes) {
      const i = 3 * c, a = this.solutes.pools;
      if (a[i] + a[i + 1] + a[i + 2] !== this.w.store[c]) throw new Error('Solutes do not sum to store');
    }
    if ((h >= 0) !== (this.origin[c] > 0)) throw new Error('Broken capture ancestry');
    if (this.rules.tide) {
      const counts = [0, 0, 0, 0];
      for (let i = 16 * c; i < 16 * c + 16; i++) counts[this.rim[i]]++;
      if (counts.some((v, j) => v !== this.jobs[4 * c + j])) throw new Error('Rim and job totals differ');
    }
    if ((h < 0) !== (this.hostCid[c] === 0)) throw new Error('Stale containment link');
    if (h >= 0 && (!this.w.alive[h] || this.hostCid[c] !== this.w.cid[h] || this.hostCid[h] ||
        !this.members.get(h)?.includes(c) || this.w.x[h] !== this.w.x[c] || this.w.y[h] !== this.w.y[c]))
      throw new Error('Broken containment link');
    const list = this.members.get(c);
    if (list?.some(g => !this.w.alive[g] || this.outer[g] !== c)) throw new Error('Broken occupant list');
    if ((list?.length ?? 0) > this.rules.room || this.jobTotal(c) !== 16)
      throw new Error('Broken job or room budget');
  }

  private jobTotal(c: number): number {
    return this.jobs[4 * c] + this.jobs[4 * c + 1] + this.jobs[4 * c + 2] + this.jobs[4 * c + 3];
  }
}
