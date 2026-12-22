/**
 * Crust world (exploratory side line, 2026-12-22): a living crust on ground that runs from rich to poor.
 *
 * One cell to a tile of a square torus; cells never move. A cell needs two kinds of matter, carbon and mineral, and
 * neither turns into the other. Carbon comes from the air, mineral from the cell's own tile. A plain cell does both
 * jobs, a green cell only fixes carbon, a digger only frees mineral. Carbon work leaves a poison inside the cell that
 * slows that same cell's mineral work, so doing both jobs in one cell costs more than doing them in two. Every cell
 * leaks a little of what it has more of to a neighbour, whoever that is. No rule mentions partners.
 *
 * What is written by hand, so nothing found here can claim it: the three kinds, and the strength of the poison.
 *
 * Matter is closed twice over: carbon = air + cells, mineral = tiles + cells, both exact at every step. All arithmetic
 * is on integers and every draw is a hash of (seed, step, tile, channel). Each stage reads what the stage before left
 * and no cell sees another's result within a stage, so the order of tiles never matters.
 */

import { roamHash } from '../roam/kernel.ts';

export const PLAIN = 0;
export const GREEN = 1;
export const DIGGER = 2;
export const CRUST_KINDS = ['plain', 'green', 'digger'] as const;

/** Where a leak goes: to a touching tile, nowhere, or to a tile of the same column that is not chosen for touching. */
export type CrustLeak = 'touch' | 'off' | 'far';
export type CrustStart = 'plain' | 'green' | 'digger' | 'together';

export interface CrustConfig {
  /** Side of the square torus, in tiles (even). */
  size: number;
  seed: number;
  start: CrustStart;
  /** Chance that a tile starts with a founder. */
  founders: number;
  /** Units a step at full effort, at the centre column and at the edge columns. */
  rateRich: number;
  ratePoor: number;
  /** Whole, 0 to 64. Mineral work is divided by 1 + poison x (the share of effort spent on carbon). */
  poison: number;
  leak: CrustLeak;
  /** Chance per division that the daughter's kind is drawn afresh from the three. */
  mut: number;
  /** Average steps until a cell dies of wear. */
  life: number;
  /** Carbon and mineral each cell pays a step. */
  upkeepC: number;
  upkeepM: number;
  /** A cell holding this much of both divides at twice it; a founder starts with `founderStore` of each. */
  birthStore: number;
  founderStore: number;
  /** A cell under this much of either dies. */
  minStore: number;
  /** Mineral in each tile, and carbon in the air for each tile, before founders are paid for. */
  rock: number;
  air: number;
}

export function defaultCrustConfig(): CrustConfig {
  return {
    size: 60, seed: 1, start: 'plain', founders: 0.5,
    rateRich: 3.6, ratePoor: 1.4, poison: 8, leak: 'touch', mut: 0.02, life: 400,
    upkeepC: 0.25, upkeepM: 0.1, birthStore: 100, founderStore: 150, minStore: 8, rock: 1500, air: 1500,
  };
}

const CH_FOUND = 1;
const CH_FOUND_KIND = 2;
const CH_WORK_C = 3;
const CH_WORK_M = 4;
const CH_PAY_C = 5;
const CH_PAY_M = 6;
const CH_WEAR = 7;
const CH_LEAK = 8;
const CH_PLACE = 9;
const CH_WIN = 10;
const CH_MUT = 11;

/** Effort is split in sixteenths. */
const PARTS = 16;
export const CRUST_BANDS = 6;

function whole(x: number, name: string, min: number, max: number): number {
  if (!Number.isSafeInteger(x) || x < min || x > max) throw new Error(`Invalid ${name}: ${x}`);
  return x;
}
function q16(x: number, name: string, max: number): number {
  if (!Number.isFinite(x) || x < 0 || x > max) throw new Error(`Invalid ${name}: ${x}`);
  return Math.round(x * 65536);
}

/** What a cell spending `g` sixteenths of its effort on carbon earns of each, out of a full rate `r`. */
export function crustEarn(r: number, g: number, poison: number): [number, number] {
  return [Math.floor((r * g) / PARTS), Math.floor((r * (PARTS - g)) / (PARTS + poison * g))];
}

/** The split a plain cell uses: the one that earns the most of whichever it earns less of (the lower one on a tie). */
export function plainSplit(poison: number): number {
  let best = 1;
  let most = -1;
  for (let g = 1; g < PARTS; g++) {
    const least = Math.min(...crustEarn(1 << 20, g, poison));
    if (least > most) { most = least; best = g; }
  }
  return best;
}

export interface CrustCensus {
  step: number;
  cells: number;
  /** Cells of each kind: plain, green, digger. */
  kinds: [number, number, number];
  air: number;
  heldC: number;
  heldM: number;
  ground: number;
  /** Starting totals minus what is there now: 0 and 0 when matter is conserved. */
  residualC: number;
  residualM: number;
  /** For each sixth of the way from the centre to the edge: its tiles, and its cells of each kind. */
  bands: { tiles: number; kinds: [number, number, number] }[];
  divisions: number;
  deaths: number;
  /** Divisions that gave a daughter of another kind. */
  changed: number;
}

export class CrustWorld {
  readonly cfg: Readonly<CrustConfig>;
  readonly size: number;
  readonly n: number;
  readonly totalC: number;
  readonly totalM: number;
  step = 0;
  air: number;
  readonly alive: Uint8Array;
  readonly kind: Uint8Array;
  readonly carbon: Int32Array;
  readonly mineral: Int32Array;
  readonly ground: Int32Array;
  /** The band (0 rich to 5 poor) of each column. */
  readonly band: Uint8Array;
  divisions = 0;
  deaths = 0;
  changed = 0;

  private poison: number;
  private leak: CrustLeak;
  /** Rate at full effort for each column, in 65536ths; then what each kind earns there. */
  private readonly rate: Int32Array;
  private readonly earnC: Int32Array;
  private readonly earnM: Int32Array;
  private readonly payC: number;
  private readonly payM: number;
  private readonly mutQ16: number;
  private readonly wear: number;
  private readonly dC: Int32Array;
  private readonly dM: Int32Array;
  private readonly want: Int32Array;

  constructor(cfg: CrustConfig) {
    this.cfg = Object.freeze({ ...cfg });
    const s = (this.size = whole(cfg.size, 'size', 8, 512));
    if (s % 2 !== 0) throw new Error(`Invalid size: ${s} is not even`);
    whole(cfg.seed, 'seed', 0, 0xffffffff);
    const n = (this.n = s * s);
    if (!['plain', 'green', 'digger', 'together'].includes(cfg.start)) throw new Error(`Invalid start: ${cfg.start}`);
    const founders = q16(cfg.founders, 'founders', 1);
    const rich = q16(cfg.rateRich, 'rateRich', 16);
    const poor = q16(cfg.ratePoor, 'ratePoor', 16);
    whole(cfg.birthStore, 'birthStore', 1, 10_000);
    whole(cfg.minStore, 'minStore', 1, cfg.birthStore);
    whole(cfg.founderStore, 'founderStore', cfg.minStore, 4 * cfg.birthStore);
    whole(cfg.rock, 'rock', cfg.founderStore, 100_000);
    // The air can never run short: it starts with at least what every tile's cell could hold at most.
    whole(cfg.air, 'air', 4 * cfg.birthStore, 100_000);
    this.payC = q16(cfg.upkeepC, 'upkeepC', 16);
    this.payM = q16(cfg.upkeepM, 'upkeepM', 16);
    this.mutQ16 = q16(cfg.mut, 'mut', 1);
    this.wear = Math.floor(0x100000000 / whole(cfg.life, 'life', 2, 1 << 30));

    this.alive = new Uint8Array(n);
    this.kind = new Uint8Array(n);
    this.carbon = new Int32Array(n);
    this.mineral = new Int32Array(n);
    this.ground = new Int32Array(n).fill(cfg.rock);
    this.dC = new Int32Array(n);
    this.dM = new Int32Array(n);
    this.want = new Int32Array(n);
    this.air = cfg.air * n;
    this.totalC = this.air;
    this.totalM = cfg.rock * n;

    const half = s / 2;
    this.band = new Uint8Array(s);
    this.rate = new Int32Array(s);
    for (let x = 0; x < s; x++) {
      const d = Math.abs(x - half);
      this.band[x] = Math.min(CRUST_BANDS - 1, Math.floor((d * CRUST_BANDS) / half));
      this.rate[x] = rich - Math.trunc(((rich - poor) * d) / half);
    }
    this.earnC = new Int32Array(3 * s);
    this.earnM = new Int32Array(3 * s);
    this.poison = 0;
    this.leak = 'touch';
    this.setRules(cfg.poison, cfg.leak);

    for (let i = 0; i < n; i++) {
      if ((roamHash(cfg.seed, 0, i, CH_FOUND) & 0xffff) >= founders) continue;
      this.alive[i] = 1;
      this.kind[i] = cfg.start === 'together' ? roamHash(cfg.seed, 0, i, CH_FOUND_KIND) % 3 : cfg.start === 'green' ? GREEN : cfg.start === 'digger' ? DIGGER : PLAIN;
      this.carbon[i] = cfg.founderStore;
      this.mineral[i] = cfg.founderStore;
      this.air -= cfg.founderStore;
      this.ground[i] -= cfg.founderStore;
    }
  }

  /** Change the poison or the leaking, also in mid-run. Moves no matter. */
  setRules(poison: number, leak: CrustLeak): void {
    whole(poison, 'poison', 0, 64);
    if (!['touch', 'off', 'far'].includes(leak)) throw new Error(`Invalid leak: ${leak}`);
    this.poison = poison;
    this.leak = leak;
    const split = [plainSplit(poison), PARTS, 0];
    for (let x = 0; x < this.size; x++) {
      for (let k = 0; k < 3; k++) [this.earnC[3 * x + k], this.earnM[3 * x + k]] = crustEarn(this.rate[x], split[k], poison);
    }
  }

  get rules(): { poison: number; leak: CrustLeak } { return { poison: this.poison, leak: this.leak }; }

  /** Tile one step from `i` in direction `d` (0 east, 1 south, 2 west, 3 north). */
  private nb(i: number, d: number): number {
    const s = this.size;
    const x = i % s;
    if (d === 0) return x + 1 === s ? i + 1 - s : i + 1;
    if (d === 2) return x === 0 ? i + s - 1 : i - 1;
    if (d === 1) return i + s >= this.n ? i + s - this.n : i + s;
    return i - s < 0 ? i - s + this.n : i - s;
  }

  advance(steps: number): void {
    for (let k = 0; k < steps; k++) this.tick();
  }

  private tick(): void {
    const { alive, kind, carbon, mineral, ground, n, size: s } = this;
    const seed = this.cfg.seed;
    const t = ++this.step;
    const cap = 4 * this.cfg.birthStore;
    const min = this.cfg.minStore;

    // Work, pay, die. Each cell touches only itself, its own tile and the air, and the air never runs short.
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const e = 3 * (i % s) + kind[i];
      let c = carbon[i];
      let m = mineral[i];
      const gotC = Math.min(cap - c, (this.earnC[e] + (roamHash(seed, t, i, CH_WORK_C) & 0xffff)) >>> 16);
      const gotM = Math.min(cap - m, ground[i], (this.earnM[e] + (roamHash(seed, t, i, CH_WORK_M) & 0xffff)) >>> 16);
      c += gotC;
      m += gotM;
      const outC = Math.min(c, (this.payC + (roamHash(seed, t, i, CH_PAY_C) & 0xffff)) >>> 16);
      const outM = Math.min(m, (this.payM + (roamHash(seed, t, i, CH_PAY_M) & 0xffff)) >>> 16);
      c -= outC;
      m -= outM;
      this.air += outC - gotC;
      ground[i] += outM - gotM;
      if (c < min || m < min || roamHash(seed, t, i, CH_WEAR) < this.wear) {
        this.air += c;
        ground[i] += m;
        c = 0;
        m = 0;
        alive[i] = 0;
        kind[i] = 0;
        this.deaths++;
      }
      carbon[i] = c;
      mineral[i] = m;
    }

    // Leak: each cell shares with one other. At most five exchanges touch a cell, each moving at most an eighth of
    // what it holds, so no store goes below zero; and each closes at most an eighth of a gap, so none passes the cap.
    if (this.leak !== 'off') {
      const { dC, dM } = this;
      dC.fill(0);
      dM.fill(0);
      for (let i = 0; i < n; i++) {
        if (!alive[i]) continue;
        let j: number;
        if (this.leak === 'touch') j = this.nb(i, roamHash(seed, t, i, CH_LEAK) & 3);
        else {
          // One shift for the whole column a step, never 0 or a touching row: each cell then takes part in two exchanges.
          const x = i % s;
          const shift = 2 + (roamHash(seed, t, x, CH_LEAK) % (s - 3));
          j = (i + shift * s) % n;
        }
        if (!alive[j]) continue;
        const c = Math.trunc((carbon[i] - carbon[j]) / 8);
        const m = Math.trunc((mineral[i] - mineral[j]) / 8);
        dC[i] -= c; dC[j] += c;
        dM[i] -= m; dM[j] += m;
      }
      for (let i = 0; i < n; i++) { carbon[i] += dC[i]; mineral[i] += dM[i]; }
    }

    // Divide: a full cell asks for one free tile beside it; a tile asked for twice goes to one of them by a hash.
    const ready = 2 * this.cfg.birthStore;
    const want = this.want;
    want.fill(-1);
    for (let i = 0; i < n; i++) {
      if (!alive[i] || carbon[i] < ready || mineral[i] < ready) continue;
      const from = roamHash(seed, t, i, CH_PLACE) & 3;
      for (let k = 0; k < 4; k++) {
        const j = this.nb(i, (from + k) & 3);
        if (alive[j]) continue;
        const now = want[j];
        if (now < 0 || roamHash(seed, t, i, CH_WIN) < roamHash(seed, t, now, CH_WIN)) want[j] = i;
        break;
      }
    }
    for (let j = 0; j < n; j++) {
      const i = want[j];
      if (i < 0) continue;
      const c = carbon[i] >> 1;
      const m = mineral[i] >> 1;
      carbon[i] -= c;
      mineral[i] -= m;
      alive[j] = 1;
      carbon[j] = c;
      mineral[j] = m;
      const r = roamHash(seed, t, i, CH_MUT);
      kind[j] = (r & 0xffff) < this.mutQ16 ? (r >>> 16) % 3 : kind[i];
      if (kind[j] !== kind[i]) this.changed++;
      this.divisions++;
    }
  }

  census(): CrustCensus {
    const kinds: [number, number, number] = [0, 0, 0];
    const bands = Array.from({ length: CRUST_BANDS }, () => ({ tiles: 0, kinds: [0, 0, 0] as [number, number, number] }));
    let heldC = 0, heldM = 0, ground = 0;
    for (let i = 0; i < this.n; i++) {
      const b = bands[this.band[i % this.size]];
      b.tiles++;
      heldC += this.carbon[i];
      heldM += this.mineral[i];
      ground += this.ground[i];
      if (this.alive[i]) { kinds[this.kind[i]]++; b.kinds[this.kind[i]]++; }
    }
    return {
      step: this.step, cells: kinds[0] + kinds[1] + kinds[2], kinds, air: this.air, heldC, heldM, ground,
      residualC: this.totalC - this.air - heldC, residualM: this.totalM - ground - heldM,
      bands, divisions: this.divisions, deaths: this.deaths, changed: this.changed,
    };
  }

  /** A 32-bit digest of the whole state, for checking that one seed gives one history. */
  digest(): string {
    let h = 0x811c9dc5;
    const put = (v: number) => { h = Math.imul(h ^ (v & 0xffff), 0x01000193); h = Math.imul(h ^ (v >>> 16), 0x01000193); };
    put(this.step);
    put(this.air);
    for (let i = 0; i < this.n; i++) { put(this.alive[i] | (this.kind[i] << 1)); put(this.carbon[i]); put(this.mineral[i]); put(this.ground[i]); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}
