// A finite-volume stream with an integer Darcy solve and separate cellular mechanics.
export const WIDTH = 160;
export const HEIGHT = 96;
export const HEAD_SLOPE = 256;
export const TIDE_PERIOD = 720;
const HEAD = (WIDTH - 1) * HEAD_SLOPE;
const FLOW_UPDATE = 24;
const STORE_CAP = 640;
const BIRTH_STORE = 248;
const MIN_PARENT_STORE = 126;
const MIN_LIFESPAN = 153;
const DIRECTIONS = [1, WIDTH, -1, -WIDTH];
const EAST = 1;
const SOUTH = 2;

export type PresetId = "stream" | "assay" | "uniform" | "tidal";

export interface WorldOptions {
  preset: PresetId;
  seed: number;
  uniform?: boolean;
  gapOpen?: boolean;
  dam?: boolean;
}

export function mix(counter: number): number {
  counter = Math.imul(counter ^ (counter >>> 16), 0x7feb352d);
  counter = Math.imul(counter ^ (counter >>> 15), 0x846ca68b);
  return (counter ^ (counter >>> 16)) >>> 0;
}

export const site = (x: number, y: number): number => y * WIDTH + x;

// Each of the four independently bounded rates is <= 64. The cumulative
// rounding makes their total grant <= the donor's inventory, even for one grain.
function rate(flux: number): number {
  return 3 + Math.min(61, Math.max(0, flux >> 3));
}

function shares(stock: number, rates: number, roll: number, out: Uint32Array, i: number, east: number, west: number): void {
  const a = rates & 255;
  const b = a + ((rates >>> 8) & 255);
  const c = b + ((rates >>> 16) & 255);
  const d = c + (rates >>> 24);
  // Stock is at most the entire initial inventory (< 2^23); products fit i32.
  const ga = (stock * a + roll) >>> 8;
  const gb = (stock * b + roll) >>> 8;
  const gc = (stock * c + roll) >>> 8;
  const gd = (stock * d + roll) >>> 8;
  if (ga) out[east] += ga;
  if (gb > ga) out[i + WIDTH] += gb - ga;
  if (gc > gb) out[west] += gc - gb;
  if (gd > gc) out[i - WIDTH] += gd - gc;
  out[i] += stock - gd;
}

export class DarcyFlow {
  readonly pressure = new Int32Array(WIDTH * HEIGHT);
  readonly east = new Uint16Array(WIDTH * HEIGHT);
  readonly south = new Uint16Array(WIDTH * HEIGHT);
  readonly fluxX = new Int32Array(WIDTH * HEIGHT);
  readonly fluxY = new Int32Array(WIDTH * HEIGHT);
  readonly rates = new Uint32Array(WIDTH * HEIGHT);
  readonly uniform: boolean;
  direction = 1;

  constructor(uniform: boolean) {
    this.uniform = uniform;
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) this.pressure[site(x, y)] = HEAD - x * HEAD_SLOPE;
    }
    this.east.fill(256);
    this.south.fill(256);
  }

  // Cell surfaces narrow incident faces. A bond also occludes the two
  // parallel faces beside its junction. The smallest aperture at a face wins.
  rasterize(active: readonly number[], genome: Uint16Array, bonds: Uint8Array): void {
    this.east.fill(256);
    this.south.fill(256);
    if (this.uniform) return;
    for (const i of active) {
      const g = 14 + ((genome[i] >>> 8) & 3) * 31;
      this.east[i] = Math.min(this.east[i], g);
      this.east[i - 1] = Math.min(this.east[i - 1], g);
      this.south[i] = Math.min(this.south[i], g);
      this.south[i - WIDTH] = Math.min(this.south[i - WIDTH], g);
      if (bonds[i] & EAST) {
        this.east[i] = Math.min(this.east[i], g >>> 1);
        this.east[i - WIDTH] = Math.min(this.east[i - WIDTH], g + 32);
        this.east[i + WIDTH] = Math.min(this.east[i + WIDTH], g + 32);
      }
      if (bonds[i] & SOUTH) {
        this.south[i] = Math.min(this.south[i], g >>> 1);
        this.south[i - 1] = Math.min(this.south[i - 1], g + 32);
        this.south[i + 1] = Math.min(this.south[i + 1], g + 32);
      }
    }
  }

  // Red and black sites each read a stable opposite-color stencil. The side
  // walls have zero normal flux and the left/right columns are fixed heads.
  relax(sweeps: number): void {
    if (this.uniform) return;
    const { pressure: p, east: gx, south: gy } = this;
    for (let sweep = 0; sweep < sweeps; sweep++) {
      for (let color = 0; color < 2; color++) {
        for (let y = 0; y < HEIGHT; y++) {
          const row = y * WIDTH;
          for (let x = 1 + ((1 + color + y) & 1); x < WIDTH - 1; x += 2) {
            const i = row + x;
            const l = gx[i - 1];
            const r = gx[i];
            const u = y ? gy[i - WIDTH] : 0;
            const d = y + 1 < HEIGHT ? gy[i] : 0;
            let total = l * p[i - 1] + r * p[i + 1];
            if (u) total += u * p[i - WIDTH];
            if (d) total += d * p[i + WIDTH];
            const average = (total / (l + r + u + d)) | 0;
            p[i] = Math.max(0, Math.min(HEAD, p[i] + (((average - p[i]) * 3) >> 1)));
          }
        }
      }
    }
  }

  setDirection(direction: number): void {
    this.direction = direction;
    const { pressure: p, east: gx, south: gy, fluxX, fluxY, rates } = this;
    for (let y = 0; y < HEIGHT; y++) {
      const row = y * WIDTH;
      for (let x = 0; x < WIDTH; x++) {
        const i = row + x;
        if (x + 1 < WIDTH) fluxX[i] = (direction * gx[i] * (p[i] - p[i + 1]) / 256) | 0;
        if (y + 1 < HEIGHT) fluxY[i] = (direction * gy[i] * (p[i] - p[i + WIDTH]) / 256) | 0;
      }
      // The terminal cell discharges into the recirculating reservoir.
      fluxX[row + WIDTH - 1] = Math.max(0, fluxX[row + WIDTH - 2]);
    }
    for (let y = 0; y < HEIGHT; y++) {
      const row = y * WIDTH;
      for (let x = 0; x < WIDTH; x++) {
        const i = row + x;
        const e = x + 1 < WIDTH ? rate(fluxX[i]) : rate(fluxX[i]) - 3;
        const s = y + 1 < HEIGHT ? rate(fluxY[i]) : 0;
        const w = x ? rate(-fluxX[i - 1]) : rate(-fluxX[i]) - 3;
        const n = y ? rate(-fluxY[i - WIDTH]) : 0;
        rates[i] = (e | (s << 8) | (w << 16) | (n << 24)) >>> 0;
      }
    }
  }

  drag(i: number): number {
    const p = this.pressure;
    return Math.abs(p[i - 1] - p[i + 1]) + Math.abs(p[i - WIDTH] - p[i + WIDTH]);
  }
}

// Positions are confined to the interior. Bits describe local orientation,
// turning interval, chirality, branching, porosity, adhesion, and anchoring.
const FIXTURE_GENOME = 0x4001;
const COLLECTOR_GENOME = FIXTURE_GENOME | (2 << 8);
export const GAP_SITE = site(58, 29);
export const CUP_COLLECTOR = site(64, 29);
export const CUP_NEIGHBOR = site(74, 29);
export const COMB_COLLECTOR = site(64, 66);
export const COMB_NEIGHBOR = site(74, 66);
export const DAM_CORE = site(60, 48);

const feedRows = new Uint8Array(HEIGHT);
for (let y = 0; y < HEIGHT; y++) {
  const center = y < 48 ? 29 : 66;
  feedRows[y] = center + ((y * 13) % 15) - 7;
}

export class BaffleWorld {
  readonly preset: PresetId;
  readonly seed: number;
  readonly flow: DarcyFlow;
  food = new Uint32Array(WIDTH * HEIGHT);
  waste = new Uint32Array(WIDTH * HEIGHT);
  readonly store = new Uint16Array(WIDTH * HEIGHT);
  readonly genome = new Uint16Array(WIDTH * HEIGHT);
  readonly heading = new Uint8Array(WIDTH * HEIGHT);
  readonly bonds = new Uint8Array(WIDTH * HEIGHT);
  readonly depth = new Uint32Array(WIDTH * HEIGHT);
  readonly active: number[] = [];
  readonly intake = new Uint32Array(WIDTH * HEIGHT);
  readonly bornAt = new Uint32Array(WIDTH * HEIGHT);
  private readonly growAt = new Uint32Array(WIDTH * HEIGHT);
  private readonly expiresAt = new Uint32Array(WIDTH * HEIGHT);
  private readonly bondDelta = new Int16Array(WIDTH * HEIGHT);
  private readonly winners = new Int32Array(WIDTH * HEIGHT);
  private readonly winnerKeys = new Uint32Array(WIDTH * HEIGHT);
  private readonly requests: number[] = [];
  private readonly requestDirs: number[] = [];
  private nextFood = new Uint32Array(WIDTH * HEIGHT);
  private nextWaste = new Uint32Array(WIDTH * HEIGHT);
  private readonly dam: boolean;
  private readonly totalMatter: number;
  gapOpen: boolean;
  step = 0;
  births = 0;
  birthAgeSum = 0;
  deaths = 0;
  fractures = 0;
  drifts = 0;
  maximumDepth = 0;

  constructor(options: WorldOptions) {
    this.preset = options.preset;
    this.seed = options.seed >>> 0;
    this.dam = options.dam ?? false;
    this.gapOpen = options.gapOpen ?? true;
    this.flow = new DarcyFlow(options.uniform ?? options.preset === "uniform");
    for (let y = 0; y < HEIGHT; y++) {
      const band = Math.min(Math.abs(y - 29), Math.abs(y - 66));
      for (let x = 0; x < WIDTH; x++) {
        const i = site(x, y);
        this.food[i] = 24 + (band < 8 ? 352 : 0);
        this.waste[i] = 16;
      }
    }
    if (this.preset === "assay") this.seedAssay();
    else this.seedStream();
    this.totalMatter = this.countMatter();
    this.refreshFlow(this.preset === "assay" ? 420 : 40);
  }

  private place(i: number, genome: number, store: number, direction: number, depth = 0): void {
    this.genome[i] = genome;
    this.store[i] = store;
    this.heading[i] = direction;
    this.depth[i] = depth;
    this.bornAt[i] = this.step;
    this.growAt[i] = this.step + this.maturity(i);
    this.expiresAt[i] = this.step + MIN_LIFESPAN + (mix(this.seed ^ i ^ this.step) & 31);
    this.bonds[i] = 0;
    this.active.push(i);
  }

  private maturity(i: number): number {
    return 72 + mix(this.seed ^ i ^ Math.imul(this.step, 0x9e3779b1)) % 12;
  }

  private seedStream(): void {
    for (let y = 8; y < HEIGHT - 8; y += 4) {
      for (let x = 7; x < WIDTH - 8; x += 6) {
        const r = mix(this.seed ^ site(x, y));
        if ((r & 7) > 4) continue;
        const i = site(x + ((r >>> 3) & 3), y + ((r >>> 5) & 3));
        this.place(i, ((r >>> 11) & 0x7ffe) | 1, r & 128 ? 480 : 380, (r >>> 9) & 3);
      }
    }
  }

  private seedAssay(): void {
    const fixture = (x: number, y: number, genome = FIXTURE_GENOME) => this.place(site(x, y), genome, 360, 0);
    if (this.dam) {
      for (let y = 5; y < HEIGHT - 5; y++) {
        for (let x = 58; x <= 62; x++) fixture(x, y);
      }
    } else {
      for (let dy = -8; dy <= 8; dy++) {
        if (dy || !this.gapOpen) fixture(58, 29 + dy);
      }
      for (let x = 59; x <= 68; x++) {
        fixture(x, 21);
        fixture(x, 37);
        fixture(x, 58);
        fixture(x, 74);
      }
      for (let dy = -8; dy <= 8; dy += 4) fixture(58, 66 + dy);
      for (const i of [CUP_COLLECTOR, CUP_NEIGHBOR, COMB_COLLECTOR, COMB_NEIGHBOR]) {
        fixture(i % WIDTH, (i / WIDTH) | 0, COLLECTOR_GENOME);
      }
      // Seed an equal-size, conserved food challenge ahead of both shapes.
      for (const center of [29, 66]) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let x = 47; x <= 55; x++) this.food[site(x, center + dy)] += 720;
        }
      }
      // A closed well starts with the same total matter as its open partner.
      if (this.gapOpen) this.waste[GAP_SITE] += 360;
    }
    for (const i of this.active) {
      if (this.genome[i] === COLLECTOR_GENOME) continue;
      for (const d of [0, 1]) {
        const other = i + DIRECTIONS[d];
        if (this.genome[other] === FIXTURE_GENOME) this.link(i, other, d);
      }
    }
  }

  toggleGap(): void {
    if (this.preset !== "assay" || this.dam) return;
    if (this.gapOpen) {
      const grant = Math.min(360, this.food[GAP_SITE] + this.waste[GAP_SITE]);
      const fromWaste = Math.min(grant, this.waste[GAP_SITE]);
      this.waste[GAP_SITE] -= fromWaste;
      this.food[GAP_SITE] -= grant - fromWaste;
      this.place(GAP_SITE, FIXTURE_GENOME, grant, 0);
      this.link(GAP_SITE, GAP_SITE - WIDTH, 3);
      this.link(GAP_SITE, GAP_SITE + WIDTH, 1);
    } else {
      this.remove(GAP_SITE);
      this.active.splice(this.active.indexOf(GAP_SITE), 1);
    }
    this.gapOpen = !this.gapOpen;
    this.refreshFlow(160);
  }

  private refreshFlow(sweeps: number): void {
    this.flow.rasterize(this.active, this.genome, this.bonds);
    this.flow.relax(sweeps);
    this.flow.setDirection(this.preset === "tidal" && ((this.step / TIDE_PERIOD) | 0) % 2 ? -1 : 1);
  }

  private transport(clock: number): void {
    const { food, waste, nextFood, nextWaste } = this;
    const { direction, rates } = this.flow;
    const inlet = direction > 0 ? 0 : WIDTH - 1;
    const tidal = this.preset === "tidal";
    const farReservoir = direction > 0 ? WIDTH - 13 : 12;
    nextFood.fill(0);
    nextWaste.fill(0);
    for (let y = 0; y < HEIGHT; y++) {
      const first = y * WIDTH;
      const last = first + WIDTH - 1;
      const feedRow = feedRows[y] * WIDTH;
      const target = feedRow + inlet;
      const farTarget = feedRow + farReservoir;
      for (let i = first; i <= last; i++) {
        const f = food[i];
        const w = waste[i];
        if (!(f | w)) continue;
        const r = mix(clock ^ i);
        const east = i < last ? i + 1 : target;
        const west = i > first ? i - 1 : target;
        const recycled = (w + (r & 511)) >>> 9;
        if (recycled) {
          // A tidal stream keeps a bank of recyclable matter in both end
          // strips. The outgoing bank feeds cells near the next incoming head.
          nextFood[tidal && (r & 0x60000) === 0 ? farTarget : target] += recycled;
        }
        if (f) shares(f, rates[i], (r >>> 9) & 255, nextFood, i, east, west);
        if (w > recycled) shares(w - recycled, rates[i], r >>> 24, nextWaste, i, east, west);
      }
    }
    this.food = nextFood;
    this.waste = nextWaste;
    this.nextFood = food;
    this.nextWaste = waste;
  }

  private link(i: number, other: number, d: number): void {
    this.bonds[i] |= 1 << d;
    this.bonds[other] |= 1 << ((d + 2) & 3);
  }

  private unlink(i: number, other: number, d: number): void {
    this.bonds[i] &= ~(1 << d);
    this.bonds[other] &= ~(1 << ((d + 2) & 3));
  }

  private remove(i: number): void {
    this.waste[i] += this.store[i];
    for (let d = 0; d < 4; d++) {
      if (this.bonds[i] & (1 << d)) this.unlink(i, i + DIRECTIONS[d], d);
    }
    this.store[i] = 0;
    this.genome[i] = 0;
    this.depth[i] = 0;
    this.heading[i] = 0;
    this.bornAt[i] = 0;
    this.growAt[i] = 0;
    this.expiresAt[i] = 0;
  }

  private feed(): void {
    for (const i of this.active) {
      const fixture = this.preset === "assay" && !this.dam;
      const g = this.genome[i];
      // Assay walls are living, low-demand fixtures. The four collectors
      // share one uptake law; all other worlds use the evolvable uptake cap.
      const mouth = fixture ? (g === COLLECTOR_GENOME ? 28 : 2) : 11 + ((g >>> 12) & 3) * 2;
      const uptake = Math.min(mouth, (this.food[i] + 5) >>> 3, STORE_CAP - this.store[i]);
      const upkeep = Math.min(this.store[i] + uptake, fixture ? mouth : 4 + ((g >>> 12) & 3));
      this.food[i] -= uptake;
      this.store[i] += uptake - upkeep;
      this.waste[i] += upkeep;
      if (fixture && g === COLLECTOR_GENOME) this.intake[i] += uptake;
    }
  }

  private strainAndShare(clock: number): void {
    for (const i of this.active) {
      const links = this.bonds[i];
      if (!links) continue;
      for (let d = 0; d < 2; d++) {
        if (!(links & (1 << d))) continue;
        const j = i + DIRECTIONS[d];
        const a = this.genome[i];
        const b = this.genome[j];
        // Pressure load on tight cells is greater. Compare both endpoints to
        // the weaker adhesion; high loads can tear across a whole barrier.
        const dragA = (this.flow.drag(i) * (8 - ((a >>> 8) & 3))) >> 3;
        const dragB = (this.flow.drag(j) * (8 - ((b >>> 8) & 3))) >> 3;
        const limit = 720 + 200 * Math.min((a >>> 10) & 3, (b >>> 10) & 3);
        const overload = Math.max(dragA, dragB) - limit;
        if (overload > (mix(clock ^ (i * 2 + d)) & 1023)) {
          this.unlink(i, j, d);
          this.fractures++;
          continue;
        }
        const transfer = ((this.store[i] - this.store[j]) / 16) | 0;
        this.bondDelta[i] -= transfer;
        this.bondDelta[j] += transfer;
      }
    }
    for (const i of this.active) {
      this.store[i] += this.bondDelta[i];
      this.bondDelta[i] = 0;
    }
  }

  private canPlace(i: number): boolean {
    const x = i % WIDTH;
    return i >= WIDTH && i < WIDTH * (HEIGHT - 1) && x > 0 && x < WIDTH - 1 && !this.genome[i];
  }

  private growthDirection(i: number, roll: number): number {
    const g = this.genome[i];
    const turn = g & 32 ? 1 : 3;
    const plan = (g >>> 3) & 3;
    let d = this.heading[i];
    if (plan === 1 && this.depth[i] % 3 === 2) d = (d + turn) & 3;
    if (plan === 2 && this.depth[i] % 5 === 4) d = (d + turn) & 3;
    if (plan === 3 && (roll & 7) < 2) d = (d + turn) & 3;
    if (this.canPlace(i + DIRECTIONS[d])) return d;
    if ((roll & 3) > ((g >>> 6) & 3)) return -1;
    const branch = (d + ((roll & 4) ? turn : 4 - turn)) & 3;
    return this.canPlace(i + DIRECTIONS[branch]) ? branch : -1;
  }

  private driftDirection(i: number, roll: number): number {
    if (this.bonds[i] || ((this.genome[i] & 0x4000) && this.flow.drag(i) < 1200) || (roll & 31)) return -1;
    const fx = this.flow.fluxX[i] + this.flow.fluxX[i - 1];
    const fy = this.flow.fluxY[i] + this.flow.fluxY[i - WIDTH];
    if (Math.abs(fx) + Math.abs(fy) < 32) return -1;
    const d = Math.abs(fx) >= Math.abs(fy) ? (fx > 0 ? 0 : 2) : (fy > 0 ? 1 : 3);
    return this.canPlace(i + DIRECTIONS[d]) ? d : -1;
  }

  private propose(i: number, d: number, drift: boolean, key: number): void {
    const target = i + DIRECTIONS[d];
    if (this.winners[target]) {
      const previous = this.winners[target] - 1;
      if (key > this.winnerKeys[target] || (key === this.winnerKeys[target] && i > this.requests[previous])) return;
      this.requests[previous] = i;
      this.requestDirs[previous] = d + (drift ? 4 : 0);
      this.winnerKeys[target] = key;
      return;
    }
    this.requests.push(i);
    this.requestDirs.push(d + (drift ? 4 : 0));
    this.winners[target] = this.requests.length;
    this.winnerKeys[target] = key;
  }

  private growAndMove(clock: number): void {
    let alive = 0;
    for (const i of this.active) {
      if (this.store[i] === 0 || this.step >= this.expiresAt[i]) {
        this.remove(i);
        this.deaths++;
      } else {
        this.active[alive++] = i;
      }
    }
    this.active.length = alive;
    for (const i of this.active) {
      const roll = mix(clock ^ i ^ 0x63d83595);
      const ready = this.step >= this.growAt[i] && this.store[i] >= MIN_PARENT_STORE + BIRTH_STORE;
      const growth = ready ? this.growthDirection(i, roll) : -1;
      if (growth >= 0) this.propose(i, growth, false, roll);
      else {
        const drift = this.driftDirection(i, roll);
        if (drift >= 0) this.propose(i, drift, true, roll);
      }
    }
    for (let k = 0; k < this.requests.length; k++) {
      const i = this.requests[k];
      const request = this.requestDirs[k];
      const d = request & 3;
      const target = i + DIRECTIONS[d];
      this.winners[target] = 0;
      let genome = this.genome[i];
      if (request >= 4) {
        this.place(target, genome, this.store[i], this.heading[i], this.depth[i]);
        this.bornAt[target] = this.bornAt[i];
        this.growAt[target] = this.growAt[i];
        this.expiresAt[target] = this.expiresAt[i];
        this.store[i] = 0;
        this.remove(i);
        this.drifts++;
        continue;
      }
      const mutation = mix(clock ^ target ^ 0xb5297a4d);
      if ((mutation & 31) === 0) genome ^= 1 << (1 + ((mutation >>> 8) % 14));
      const depth = this.depth[i] + 1;
      this.place(target, genome, BIRTH_STORE, (d + ((genome >>> 1) & 3) - ((this.genome[i] >>> 1) & 3)) & 3, depth);
      this.store[i] -= BIRTH_STORE;
      this.growAt[i] = this.step + 32 + (this.maturity(i) & 15);
      this.link(i, target, d);
      this.maximumDepth = Math.max(this.maximumDepth, depth);
      this.births++;
      this.birthAgeSum += this.step - this.bornAt[i];
    }
    this.requests.length = 0;
    this.requestDirs.length = 0;
    if (this.active.length > alive) {
      let length = 0;
      for (const i of this.active) {
        if (this.genome[i]) this.active[length++] = i;
      }
      this.active.length = length;
    }
  }

  tick(): void {
    this.step++;
    if (!this.flow.uniform && this.step % FLOW_UPDATE === 0) this.refreshFlow(5);
    else if (this.preset === "tidal" && this.step % TIDE_PERIOD === 0) this.flow.setDirection(-this.flow.direction);
    const clock = mix(this.seed ^ Math.imul(this.step, 0x6c8e9cf5));
    this.transport(clock);
    this.feed();
    if (this.preset !== "assay" || this.dam) {
      this.strainAndShare(clock);
      if (!this.dam) this.growAndMove(clock);
      else {
        let alive = 0;
        for (const i of this.active) {
          if (this.store[i]) this.active[alive++] = i;
          else {
            this.remove(i);
            this.deaths++;
          }
        }
        this.active.length = alive;
      }
    }
  }

  /** Matched transport counterfactual with the bodies and tide phase frozen. */
  probeFood(steps: number, uniform: boolean): Uint32Array {
    const probe = new BaffleWorld({ preset: this.preset, seed: this.seed, uniform });
    probe.food.set(this.food);
    probe.waste.set(this.waste);
    if (!uniform) {
      probe.flow.pressure.set(this.flow.pressure);
      probe.flow.rasterize(this.active, this.genome, this.bonds);
      probe.flow.relax(100);
    }
    probe.flow.setDirection(this.flow.direction);
    for (let k = 1; k <= steps; k++) {
      probe.transport(mix(this.seed ^ Math.imul(this.step + k, 0x6c8e9cf5)));
    }
    return probe.food;
  }

  private countMatter(): number {
    let count = 0;
    for (let i = 0; i < this.food.length; i++) count += this.food[i] + this.waste[i] + this.store[i];
    return count;
  }

  matterResidual(): number {
    return this.countMatter() - this.totalMatter;
  }
}
