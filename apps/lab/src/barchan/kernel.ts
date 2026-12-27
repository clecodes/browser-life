/**
 * Barchan: a desert of sand grains on bare rock, blown by one wind.
 *
 * The world is a torus of squares. Each square holds a stack of grains. A step picks one square. If it has sand and is
 * not in the wind shadow of higher sand upwind, its top grain hops downwind. Where it lands it stays for certain in a
 * wind shadow, and otherwise with a better chance on sand than on rock; if it does not stay it hops again. Slopes that
 * are too steep slide. This is the usual slab model of dunes.
 *
 * Each grain carries a crust of 12 bits, or none. Nothing in the rules names a kind of crust. How far a grain hops
 * depends on how well four of its bits fit four bits of the grain it springs off. How steep a stack stands depends on how
 * well two bits of its top grain fit two bits of the grain under it. A grain with no crust, or on a grain with none, or
 * on rock, behaves as plain sand.
 *
 * Heredity is by contact. Now and then a square is visited and each of its grains that has a grain above it looks at one
 * touching grain. If that grain has a crust, the buried grain takes a copy of it, with a rare slip of one bit. A grain
 * that hops or slides has a set chance of being rubbed bare.
 *
 * The knock-out (`copyFrom: 'elsewhere'`): a buried grain takes a crust on exactly the same occasions, but the crust is
 * copied from a crusted grain drawn evenly from all the grains of the desert instead of from the touching grain.
 *
 * Nothing here declares a dune. Dunes are found afterwards, by an observer (observe.ts).
 *
 * All state is whole numbers. Every random draw is a hash of (seed, step, place, channel). Grains are conserved exactly.
 */

export interface BarchanConfig {
  seed: number;
  width: number;
  height: number;
  /** Mean grains on a square at the start, in hundredths. */
  depth100: number;
  /** Squares a plain grain hops. */
  hop: number;
  /** Chance out of 65,536 that a grain landing on sand stays; and on bare rock. */
  dropSand: number;
  dropRock: number;
  /** A plain stack slides when it stands more than this many grains above a neighbour. */
  slope: number;
  /** The wind shadow falls shadowNum grains for every shadowDen squares downwind, and reaches shadowReach squares at most. */
  shadowNum: number;
  shadowDen: number;
  shadowReach: number;
  /** Chance out of 65,536 that a hop or a slide rubs a grain bare. */
  rub: number;
  /** Squares visited for burial copying in a step, times 65,536. 65,536 means every buried grain looks once per sweep of the desert. */
  bury: number;
  /** Chance out of 65,536 that a copy slips by one bit. */
  slip: number;
  /** The crust every grain starts with, 0 to 4095, or -1 for no crust at all. */
  founder: number;
  /** 'touching': copy the touching grain. 'elsewhere' is the knock-out. */
  copyFrom: 'touching' | 'elsewhere';
}

/** Lift fit 2 of 4 and grip fit 1 of 2 with itself: a desert of this crust behaves exactly as plain sand. */
export const FOUNDER = 0b00_01_0000_0011;
export const BARE = 4096;
/** Most grains a square can hold. A landing grain cannot stay on a full square. */
export const CAP = 128;
const ELSEWHERE_TRIES = 64;
const MAX_HOPS = 255;

export function defaultBarchanConfig(): BarchanConfig {
  return {
    seed: 1, width: 384, height: 192, depth100: 150, hop: 4, dropSand: 39322, dropRock: 26214, slope: 2,
    shadowNum: 4, shadowDen: 5, shadowReach: 40, rub: 8192, bury: 131072, slip: 16, founder: FOUNDER, copyFrom: 'touching',
  };
}

export function validateConfig(c: BarchanConfig): void {
  const whole = (n: number, lo: number, hi: number, name: string) => {
    if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`${name} must be a whole number from ${lo} to ${hi}`);
  };
  whole(c.seed, 0, 0xffffffff, 'seed');
  whole(c.width, 8, 4096, 'width'); whole(c.height, 8, 4096, 'height');
  whole(c.depth100, 1, 3000, 'depth100');
  whole(c.hop, 3, 16, 'hop');
  whole(c.dropSand, 1, 65536, 'dropSand'); whole(c.dropRock, 1, 65536, 'dropRock');
  whole(c.slope, 2, 8, 'slope');
  whole(c.shadowNum, 1, 64, 'shadowNum'); whole(c.shadowDen, 1, 64, 'shadowDen'); whole(c.shadowReach, 0, 256, 'shadowReach');
  whole(c.rub, 0, 65536, 'rub'); whole(c.bury, 0, 65536 * 16, 'bury'); whole(c.slip, 0, 65536, 'slip');
  whole(c.founder, -1, 4095, 'founder');
  if (c.width * c.height > 1 << 26) throw new Error('the desert is too large');
  if (c.shadowReach >= c.width) throw new Error('shadowReach must be less than the width');
  if (c.copyFrom !== 'touching' && c.copyFrom !== 'elsewhere') throw new Error('copyFrom must be touching or elsewhere');
}

const POP4 = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
/** How many of the four lift bits of `a` match the four hold bits of `b`, the grain it springs off. 0 to 4. */
export const liftFit = (a: number, b: number): number => 4 - POP4[(a ^ (b >> 4)) & 15]!;
/** How many of the two grip bits of `a` match the two seat bits of `b`, the grain under it. 0 to 2. */
export const gripFit = (a: number, b: number): number => 2 - POP4[((a >> 8) ^ (b >> 10)) & 3]!;
/** Squares a grain with crust `a` hops off a grain with crust `b`. A better fit holds it back. */
export const hopOf = (c: BarchanConfig, a: number, b: number): number => (a >= BARE || b >= BARE ? c.hop : c.hop + 2 - liftFit(a, b));
/** Grains a stack may stand above a neighbour, with `a` on top of `b`. A better fit stands steeper. */
export const slopeOf = (c: BarchanConfig, a: number, b: number): number => (a >= BARE || b >= BARE ? c.slope : c.slope - 1 + gripFit(a, b));

/** A 32-bit hash of (seed, step), then of (place, channel) on top of it. */
function stepKey(seed: number, step: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 15;
  x = Math.imul(x ^ (step >>> 0), 0xc2b2ae35);
  x ^= x >>> 13;
  x = Math.imul(x ^ Math.floor(step / 4294967296), 0x27d4eb2f);
  x ^= x >>> 16;
  return x | 0;
}
function draw(key: number, place: number, channel: number): number {
  let x = Math.imul(key ^ Math.imul(place + 1, 0x9e3779b1), 0x85ebca6b);
  x ^= x >>> 15;
  x = Math.imul(x ^ Math.imul(channel + 1, 0x632be5ab), 0xc2b2ae35);
  x ^= x >>> 13;
  x = Math.imul(x, 0x27d4eb2f);
  x ^= x >>> 16;
  return x >>> 0;
}

// Channels. Each use of a draw in a step has its own.
const CH_PICK = 0, CH_BURY_AT = 1, CH_BURY_MORE = 2, CH_START = 3, CH_START_MORE = 4;
const CH_RUB = 1 << 13, CH_DROP = 2 << 13; // + the count of hops so far in the step, which stays under 8,192
const CH_LOOK = 1 << 20, CH_SLIP = 2 << 20, CH_BIT = 3 << 20; // + visit and level
const CH_ELSE = 8 << 20; // + visit, level and try
const CH_SLIDE = 1 << 24; // + twice the count of slides so far in the step, and one more for the rub

export interface Census {
  /** Grains in the desert now, and how many there were at the start. */
  grains: number;
  start: number;
  /** grains - start. Always 0. */
  residual: number;
  crusted: number;
  bare: number;
  /** Squares with no sand. */
  rock: number;
  highest: number;
}

export interface Snapshot {
  cfg: BarchanConfig;
  step: number;
  start: number;
  tallies: number[];
  /** Grains on each square. */
  h: Uint8Array;
  /** Every stack's grains, bottom to top, square after square. */
  g: Uint16Array;
}

export class BarchanWorld {
  readonly cfg: BarchanConfig;
  readonly cells: number;
  /** Grains on each square. */
  readonly h: Uint8Array;
  /** Crust of the grain at level z of square c, at c * CAP + z. Entries at or above h[c] mean nothing. */
  readonly g: Uint16Array;
  step = 0;
  /** Grains at the start. Never changes. */
  start = 0;
  // Tallies. They change nothing.
  hops = 0; slides = 0; rubs = 0; copies = 0; slips = 0; misses = 0;
  /** No stack is higher than this. Only saves looking; a larger value gives the same history. */
  ceiling = 0;
  private readonly queue: number[] = [];
  private sub = 0;
  private key = 0;
  /** For the knock-out only: running sums of the stack heights, so that a grain can be drawn evenly from all grains.
   *  Worked out from `h`; not part of the state. */
  private sums: Int32Array | null = null;
  private span = 1;

  constructor(over: Partial<BarchanConfig> = {}) {
    this.cfg = { ...defaultBarchanConfig(), ...over };
    validateConfig(this.cfg);
    const c = this.cfg;
    this.cells = c.width * c.height;
    this.h = new Uint8Array(this.cells);
    this.g = new Uint16Array(this.cells * CAP);
    const crust = c.founder < 0 ? BARE : c.founder;
    const key = stepKey(c.seed, -1);
    const whole = Math.floor(c.depth100 / 100), part = c.depth100 % 100;
    for (let i = 0; i < this.cells; i++) {
      // A level bed with a little roughness: one grain fewer or more on a quarter of the squares each.
      const r = draw(key, i, CH_START_MORE) & 3;
      let n = whole + (draw(key, i, CH_START) % 100 < part ? 1 : 0) + (r === 0 ? 1 : r === 1 ? -1 : 0);
      n = Math.max(0, Math.min(CAP, n));
      this.h[i] = n;
      for (let z = 0; z < n; z++) this.g[i * CAP + z] = crust;
      this.start += n;
      if (n > this.ceiling) this.ceiling = n;
    }
    this.count();
  }

  /** Build the running sums from the heights. */
  private count(): void {
    if (this.cfg.copyFrom !== 'elsewhere') return;
    while (this.span < this.cells) this.span *= 2;
    const t = this.sums = new Int32Array(this.span + 1);
    for (let i = 0; i < this.cells; i++) t[i + 1] = this.h[i]!;
    for (let k = 1; k <= this.span; k++) { const up = k + (k & -k); if (up <= this.span) t[up] = t[up]! + t[k]!; }
  }

  /** Square i has gained or lost a grain. */
  private note(i: number, by: number): void {
    const t = this.sums;
    if (t) for (let k = i + 1; k <= this.span; k += k & -k) t[k] = t[k]! + by;
  }

  /** Is square (x, y) in the wind shadow of higher sand upwind? */
  shadowed(i: number): boolean {
    const c = this.cfg, W = c.width, h = this.h;
    const h0 = h[i]!;
    const reach = Math.min(c.shadowReach, Math.floor(((this.ceiling - h0) * c.shadowDen - 1) / c.shadowNum));
    const row = i - (i % W);
    let x = i - row;
    for (let k = 1; k <= reach; k++) {
      x = x === 0 ? W - 1 : x - 1;
      if ((h[row + x]! - h0) * c.shadowDen > k * c.shadowNum) return true;
    }
    return false;
  }

  /** The crust of the top grain of square i, or BARE for rock. */
  private top(i: number): number {
    const n = this.h[i]!;
    return n === 0 ? BARE : this.g[i * CAP + n - 1]!;
  }

  /** The eight squares round i, straight ones first. */
  private around(i: number, k: number): number {
    const W = this.cfg.width, H = this.cfg.height;
    const x = i % W, y = (i - x) / W;
    const dx = DX[k]!, dy = DY[k]!;
    const nx = x + dx, ny = y + dy;
    return (ny < 0 ? ny + H : ny >= H ? ny - H : ny) * W + (nx < 0 ? nx + W : nx >= W ? nx - W : nx);
  }

  /** How much too steep the drop from s to a neighbour is, or 0. Straight neighbours count 7 a grain, diagonal ones 5. */
  private steep(s: number, drop: number, k: number): number {
    if (drop < 2) return 0;
    const n = this.h[s]!;
    const limit = slopeOf(this.cfg, this.g[s * CAP + n - 1]!, n > 1 ? this.g[s * CAP + n - 2]! : BARE);
    const score = drop * (k < 4 ? 7 : 5);
    return score > limit * 7 ? score : 0;
  }

  /** Square i has lost a grain: neighbours that now stand too steep above it must be looked at. */
  private lowered(i: number): void {
    const hi = this.h[i]!;
    for (let k = 0; k < 8; k++) {
      const n = this.around(i, k);
      if (this.steep(n, this.h[n]! - hi, k)) this.queue.push(n);
    }
  }

  /** Slide grains until no stack in the queue stands too steep. Each slide lowers the sum of squared heights, so it ends. */
  private settle(): void {
    const q = this.queue;
    while (q.length) {
      const s = q.pop()!;
      const hs = this.h[s]!;
      if (hs < 2) continue;
      const turn = draw(this.key, s, CH_SLIDE + 2 * this.sub) & 7;
      let best = 0, to = -1;
      for (let j = 0; j < 8; j++) {
        // Straight neighbours and diagonal ones are each tried from a drawn start, so ties fall evenly.
        const k = j < 4 ? (j + turn) & 3 : 4 + ((j + turn) & 3);
        const n = this.around(s, k);
        const score = this.steep(s, hs - this.h[n]!, k);
        if (score > best) { best = score; to = n; }
      }
      if (to < 0) continue;
      let crust = this.g[s * CAP + hs - 1]!;
      if (crust < BARE && (draw(this.key, s, CH_SLIDE + 2 * this.sub + 1) & 0xffff) < this.cfg.rub) { crust = BARE; this.rubs++; }
      this.sub++;
      this.h[s] = hs - 1;
      const ht = this.h[to]!;
      this.g[to * CAP + ht] = crust;
      this.h[to] = ht + 1;
      this.note(s, -1); this.note(to, 1);
      this.slides++;
      this.lowered(s);
      q.push(s, to);
    }
  }

  stepOnce(): void {
    const c = this.cfg, W = c.width, h = this.h, g = this.g;
    const key = this.key = stepKey(c.seed, this.step);
    this.sub = 0;
    if ((this.step & 0xffff) === 0) this.ceiling = this.highest();
    const from = draw(key, 0, CH_PICK) % this.cells;
    const n = h[from]!;
    if (n > 0 && !this.shadowed(from)) {
      let crust = g[from * CAP + n - 1]!;
      h[from] = n - 1;
      this.note(from, -1);
      const row = from - (from % W);
      let at = from, hopsNow = 0;
      for (;;) {
        // After 255 hops it creeps a square at a time to the first square with room.
        if (hopsNow > MAX_HOPS + W) throw new Error('a whole row of the desert is full');
        const length = hopsNow >= MAX_HOPS ? 1 : hopOf(c, crust, this.top(at));
        if (crust < BARE && (draw(key, at, CH_RUB + hopsNow) & 0xffff) < c.rub) { crust = BARE; this.rubs++; }
        at = row + ((at - row + length) % W);
        hopsNow++;
        this.hops++;
        const there = h[at]!;
        if (there >= CAP) continue; // a full square holds no more; with CAP this high it does not happen
        if (hopsNow >= MAX_HOPS || this.shadowed(at)) break;
        if ((draw(key, at, CH_DROP + hopsNow) & 0xffff) < (there > 0 ? c.dropSand : c.dropRock)) break;
      }
      // The grain was in the air until here; now it is back in a stack.
      // The square it left has a new top grain, which may stand less steeply; and its neighbours now stand higher above it.
      this.lowered(from);
      this.queue.push(from);
      this.settle();
      const there = h[at]!;
      g[at * CAP + there] = crust;
      h[at] = there + 1;
      this.note(at, 1);
      if (there + 1 > this.ceiling) this.ceiling = there + 1;
      this.queue.push(at);
      this.settle();
    }
    // Burial copying.
    const visits = (c.bury >>> 16) + ((draw(key, 0, CH_BURY_MORE) & 0xffff) < (c.bury & 0xffff) ? 1 : 0);
    for (let v = 0; v < visits; v++) this.buryAt(draw(key, v, CH_BURY_AT) % this.cells, v);
    this.step++;
  }

  /** Every grain of square i with a grain above it looks at one touching grain and may take its crust. */
  private buryAt(i: number, visit: number): void {
    const n = this.h[i]!, g = this.g, key = this.key, c = this.cfg;
    let again = false;
    for (let z = 0; z + 1 < n; z++) {
      const code = (visit << 8) | z;
      const way = draw(key, i, CH_LOOK + code) % 6;
      let seen = BARE;
      if (way === 0) seen = g[i * CAP + z + 1]!;
      else if (way === 1) { if (z > 0) seen = g[i * CAP + z - 1]!; }
      else {
        const side = this.around(i, way - 2);
        if (this.h[side]! > z) seen = g[side * CAP + z]!;
      }
      if (seen >= BARE) continue;
      let crust = seen;
      if (c.copyFrom === 'elsewhere') {
        crust = this.elsewhere(i, code);
        // No crusted grain found in 64 draws (it needs a desert that is nearly all bare): the copy still happens, from
        // the touching grain, and is counted.
        if (crust >= BARE) { this.misses++; crust = seen; }
      }
      if ((draw(key, i, CH_SLIP + code) & 0xffff) < c.slip) { crust ^= 1 << (draw(key, i, CH_BIT + code) % 12); this.slips++; }
      this.copies++;
      if (g[i * CAP + z] === crust) continue;
      g[i * CAP + z] = crust;
      // The grain under the top grain sets how steep the stack may stand, so the stack is looked at again.
      if (z === n - 2) again = true;
    }
    if (again) { this.queue.push(i); this.settle(); }
  }

  /**
   * The knock-out's source: a grain drawn evenly from all the grains of the desert, drawn again until it has a crust,
   * 64 times at most. Returns BARE if none of the 64 had one.
   */
  private elsewhere(i: number, code: number): number {
    const t = this.sums!, span = this.span;
    for (let tries = 0; tries < ELSEWHERE_TRIES; tries++) {
      let r = draw(this.key, i, CH_ELSE + code * ELSEWHERE_TRIES + tries) % this.start;
      let at = 0;
      for (let bit = span; bit > 0; bit >>= 1) if (t[at + bit]! <= r) { at += bit; r -= t[at]!; }
      if (at >= this.cells || r >= this.h[at]!) throw new Error('the running sums are out of step with the stacks');
      const crust = this.g[at * CAP + r]!;
      if (crust < BARE) return crust;
    }
    return BARE;
  }

  private highest(): number {
    let m = 0;
    for (let i = 0; i < this.cells; i++) if (this.h[i]! > m) m = this.h[i]!;
    return m;
  }

  run(steps: number): void {
    for (let k = 0; k < steps; k++) this.stepOnce();
  }

  census(): Census {
    let grains = 0, crusted = 0, rock = 0, highest = 0;
    for (let i = 0; i < this.cells; i++) {
      const n = this.h[i]!;
      grains += n;
      if (n === 0) rock++;
      if (n > highest) highest = n;
      for (let z = 0; z < n; z++) {
        const crust = this.g[i * CAP + z]!;
        if (crust > BARE) throw new Error('a grain holds something that is not a crust');
        if (crust < BARE) crusted++;
      }
    }
    return { grains, start: this.start, residual: grains - this.start, crusted, bare: grains - crusted, rock, highest };
  }

  private tallies(): number[] {
    return [this.hops, this.slides, this.rubs, this.copies, this.slips, this.misses];
  }

  snapshot(): Snapshot {
    let grains = 0;
    for (let i = 0; i < this.cells; i++) grains += this.h[i]!;
    const g = new Uint16Array(grains);
    let p = 0;
    for (let i = 0; i < this.cells; i++) for (let z = 0; z < this.h[i]!; z++) g[p++] = this.g[i * CAP + z]!;
    return { cfg: { ...this.cfg }, step: this.step, start: this.start, tallies: this.tallies(), h: this.h.slice(), g };
  }

  static restore(s: Snapshot): BarchanWorld {
    validateConfig(s.cfg);
    const w = new BarchanWorld({ ...s.cfg, depth100: 1 });
    w.cfg.depth100 = s.cfg.depth100;
    const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
    if (!count(s.step) || !count(s.start) || s.tallies.length !== 6 || !s.tallies.every(count)) throw new Error('the snapshot has a count that is not a whole number');
    if (s.g.length !== s.start) throw new Error('the snapshot does not hold the grains it started with');
    if (s.g.some((crust) => crust > BARE)) throw new Error('the snapshot has a grain that holds something that is not a crust');
    if (s.h.length !== w.cells) throw new Error('the snapshot is of another size of desert');
    w.h.set(s.h);
    w.g.fill(0);
    let p = 0;
    for (let i = 0; i < w.cells; i++) {
      if (s.h[i]! > CAP) throw new Error('the snapshot has a stack that is too high');
      for (let z = 0; z < s.h[i]!; z++) w.g[i * CAP + z] = s.g[p++]!;
    }
    if (p !== s.g.length) throw new Error('the snapshot has the wrong number of grains');
    w.step = s.step; w.start = s.start;
    [w.hops, w.slides, w.rubs, w.copies, w.slips, w.misses] = s.tallies as [number, number, number, number, number, number];
    w.ceiling = w.highest();
    w.count();
    return w;
  }

  /** Sixteen hex digits over the settings, the step, the tallies and every grain. */
  digest(): string {
    let a = 0x811c9dc5, b = 0x01000193;
    const eat = (v: number) => {
      a = Math.imul(a ^ v, 0x01000193);
      b = Math.imul(b ^ (v + 0x9e3779b9 + (a >>> 7)), 0x85ebca6b);
      b ^= b >>> 13;
    };
    for (const ch of JSON.stringify(this.cfg)) eat(ch.charCodeAt(0));
    eat(this.step >>> 0); eat(Math.floor(this.step / 4294967296)); eat(this.start);
    for (const t of this.tallies()) { eat(t >>> 0); eat(Math.floor(t / 4294967296)); }
    for (let i = 0; i < this.cells; i++) {
      const n = this.h[i]!;
      eat(n);
      for (let z = 0; z < n; z++) eat(this.g[i * CAP + z]!);
    }
    const hex = (v: number) => (v >>> 0).toString(16).padStart(8, '0');
    return hex(a) + hex(b);
  }
}

const DX = [1, 0, -1, 0, 1, -1, -1, 1];
const DY = [0, 1, 0, -1, 1, 1, -1, -1];

/** A snapshot as plain JSON, and back. */
export interface PackedSnapshot { cfg: BarchanConfig; step: number; start: number; tallies: number[]; h: string; g: string }
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toBase64(bytes: Uint8Array): string {
  const out: string[] = [];
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!, b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    s += B64[a >> 2]! + B64[((a & 3) << 4) | (b >> 4)]! + (i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)]! : '=') + (i + 2 < bytes.length ? B64[c & 63]! : '=');
    if (s.length >= 8192) { out.push(s); s = ''; }
  }
  out.push(s);
  return out.join('');
}
function fromBase64(text: string): Uint8Array {
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((text.length / 4) * 3 - pad);
  const at = (i: number) => { const v = B64.indexOf(text[i]!); return v < 0 ? 0 : v; };
  let p = 0;
  for (let i = 0; i < text.length; i += 4) {
    const n = (at(i) << 18) | (at(i + 1) << 12) | (at(i + 2) << 6) | at(i + 3);
    if (p < bytes.length) bytes[p++] = n >> 16;
    if (p < bytes.length) bytes[p++] = (n >> 8) & 255;
    if (p < bytes.length) bytes[p++] = n & 255;
  }
  return bytes;
}
export function packSnapshot(s: Snapshot): PackedSnapshot {
  const g = new Uint8Array(s.g.length * 2);
  for (let i = 0; i < s.g.length; i++) { g[2 * i] = s.g[i]! & 255; g[2 * i + 1] = s.g[i]! >> 8; }
  return { cfg: s.cfg, step: s.step, start: s.start, tallies: s.tallies, h: toBase64(s.h), g: toBase64(g) };
}
export function unpackSnapshot(p: PackedSnapshot): Snapshot {
  const b = fromBase64(p.g);
  const g = new Uint16Array(b.length / 2);
  for (let i = 0; i < g.length; i++) g[i] = b[2 * i]! | (b[2 * i + 1]! << 8);
  return { cfg: p.cfg, step: p.step, start: p.start, tallies: p.tallies, h: fromBase64(p.h), g };
}
