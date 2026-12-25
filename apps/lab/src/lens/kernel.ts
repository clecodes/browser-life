/**
 * Lens: clear drops that bend sunlight.
 *
 * A side-on tank of water holds clear jelly drops. Light packets start at the top and move down one row at a time,
 * each with a whole-number sideways slope. Where a packet crosses a drop's rim its slope changes by the law of
 * refraction, looked up in a table by the rim's tilt there. A drop feeds only from packets that land on the one small
 * dark spot inside it, so its outline decides its meals. Too many packets on a spot in one cast burn jelly off.
 *
 * Declared: a drop is a thing with a centre, an amount of jelly, a ring of rim pieces and a spot place; it splits at
 * twice its birth size and dissolves below half of it; drops do not turn. Not declared: what an outline does to the
 * light. No rule mentions focus, lens or shape.
 *
 * Three simplifications in the light, all the same for every drop. Packets only ever travel down, and at most one
 * cell sideways per row (45 degrees); a steeper ray is held at that. Light that meets a rim from inside too shallowly
 * to get out would be mirrored back in glass; here it leaves along the rim. Where two drops overlap, the cell belongs
 * to the later drop in the list and light treats the line between them as a rim.
 *
 * Conserved exactly: jelly in drops plus jelly in the water. Also counted: every packet ends on a spot, a side wall or
 * the floor. All state is whole numbers. Every random draw is a hash of (seed, step, the drop's own key, channel); a
 * drop's key comes from its mother's, so a family's draws do not depend on births elsewhere in the tank. Keys are 32
 * bits, so now and then (about once in a million runs of this size) two living drops share one and draw alike for a
 * while; that moves no jelly wrongly and favours no outline.
 */

export interface LensConfig {
  seed: number;
  width: number;
  height: number;
  /** All the jelly there is, in drops and in the water. */
  total: number;
  /** How many founders. */
  start: number;
  /** Jelly of a newborn. A drop splits at twice this and dissolves below half of it. 8 units cover one cell. */
  birth: number;
  /** Light is cast every this many steps. */
  lightEvery: number;
  /** Packets per cast, spread evenly along the top. */
  packets: number;
  /** The sun's greatest slant, in 64ths of a cell sideways per row down. */
  sunSwing: number;
  /** Steps for the sun to swing there and back. */
  sunPeriod: number;
  /** Jelly a drop could take per packet on its spot if all the jelly were in the water. */
  gain: number;
  /** Jelly a drop leaks back to the water per cast. */
  leak: number;
  /** More packets than this on a spot in one cast burn. */
  burnAt: number;
  /** Jelly burnt off per packet over the limit. */
  burnCost: number;
  /** Chance in 1024 that copying one rim piece goes wrong (half change its length, a quarter repeat it, a quarter lose it). */
  copyError: number;
  /** Chance in 1024 that the copied spot place shifts by one. */
  spotError: number;
  /** Speed of the current that carries drops round the tank: one turn takes about 412,000 steps divided by this.
   *  It has to turn the tank over about as fast as drops breed, or being on top is inherited and the drops pile into
   *  a mat under the surface. */
  current: number;
  /** The knock-out control: feeding and burning are worked out from straight rays. Nothing else changes. */
  straight: boolean;
}

export const defaultLensConfig = (): LensConfig => ({
  seed: 1, width: 384, height: 256, total: 420_000, start: 48, birth: 4800, lightEvery: 8, packets: 768,
  sunSwing: 16, sunPeriod: 1024, gain: 16, leak: 24, burnAt: 72, burnCost: 32, copyError: 12, spotError: 32, current: 64,
  straight: false,
});
/** The settings in a fixed order, for the digest. */
const KEYS = ['seed', 'width', 'height', 'total', 'start', 'birth', 'lightEvery', 'packets', 'sunSwing', 'sunPeriod', 'gain', 'leak', 'burnAt', 'burnCost', 'copyError', 'spotError', 'current'] as const;

/** What is inherited: the ring of rim pieces, and where the dark spot sits (in 16ths of the drop's mean radius). */
export interface Genome { rim: number[]; sx: number; sy: number }
/** `id` only names a drop. `key` is what its random draws hang on. */
export interface Drop extends Genome { id: number; key: number; x: number; y: number; j: number; gen: number }

export const MIN_PIECES = 4, MAX_PIECES = 32, MIN_LEN = 2, MAX_LEN = 24, SPOT_REACH = 24, MAX_DROPS = 250;
/** A lumpy ring with the spot in the middle. */
export const founderGenome = (): Genome => ({ rim: [9, 12, 8, 11, 13, 8, 10, 13, 9, 12, 8, 11], sx: 0, sy: 0 });
export const cloneGenome = (g: Genome): Genome => ({ rim: [...g.rim], sx: g.sx, sy: g.sy });
export const sameGenome = (a: Genome, b: Genome): boolean => a.sx === b.sx && a.sy === b.sy && a.rim.length === b.rim.length && a.rim.every((v, i) => v === b.rim[i]);
const goodGenome = (g: Genome): boolean => Array.isArray(g.rim) && g.rim.length >= MIN_PIECES && g.rim.length <= MAX_PIECES
  && g.rim.every((v) => Number.isInteger(v) && v >= MIN_LEN && v <= MAX_LEN) && [g.sx, g.sy].every((v) => Number.isInteger(v) && Math.abs(v) <= SPOT_REACH);

const POS = 4096; // drop centres are kept in 4096ths of a cell
const FP = 64; // packet places and slopes in 64ths of a cell
const DIRS = 128; // directions round the circle
const REACH = 47; // the furthest a rim can stand from its centre, in cells
const SIDE = 2 * REACH + 1;
const SPOT_R2 = 4; // the spot is a disc two cells in radius, the same for every drop
const INDEX = 3; // the jelly bends light as glass does: 3/2
const INDEX_DEN = 2;
const AREA_DEN = 355 * 8 * 1024; // pi is 355/113; 8 jelly a cell; outlines are normalised to 1024

/** Unit vectors round the circle (x right, y down). Built from square roots and arithmetic only, which every machine
 *  rounds alike, so the tables below are the same everywhere. */
const DX = new Float64Array(DIRS), DY = new Float64Array(DIRS);
const IX = new Int32Array(DIRS), IY = new Int32Array(DIRS);
{
  let c = 0, s = 1; // a right angle, halved five times, is one step of 128 round the circle
  for (let i = 0; i < 5; i++) { const half = Math.sqrt((1 + c) / 2); s = Math.sqrt((1 - c) / 2); c = half; }
  let x = 1, y = 0;
  for (let k = 0; k < DIRS / 4; k++) { DX[k] = x; DY[k] = y; const nx = x * c - y * s; y = x * s + y * c; x = nx; }
  DY[DIRS / 4] = 1;
  // The other three quarters are mirror images of the first, exactly, so the tank treats left and right alike.
  for (let k = DIRS / 4 + 1; k <= DIRS / 2; k++) { DX[k] = -DX[DIRS / 2 - k]; DY[k] = DY[DIRS / 2 - k]; }
  for (let k = DIRS / 2 + 1; k < DIRS; k++) { DX[k] = DX[DIRS - k]; DY[k] = -DY[DIRS - k]; }
  for (let k = 0; k < DIRS; k++) { IX[k] = Math.sign(DX[k]) * Math.round(Math.abs(DX[k]) * 4096); IY[k] = Math.sign(DY[k]) * Math.round(Math.abs(DY[k]) * 4096); }
}
const nearestDir = (x: number, y: number): number => {
  let best = 0, top = -Infinity;
  for (let k = 0; k < DIRS; k++) { const v = x * IX[k] + y * IY[k]; if (v > top) { top = v; best = k; } }
  return best;
};
/** Which direction a cell lies in from a centre. */
const ANG = new Uint8Array(SIDE * SIDE);
for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) ANG[(dy + REACH) * SIDE + dx + REACH] = nearestDir(dx, dy);

/** The law of refraction as a table: [going in, coming out] x [the rim's outward tilt] x [slope] gives the new slope. */
const SLOPES = 2 * FP + 1;
const BEND = new Int8Array(2 * DIRS * SLOPES);
for (let leave = 0; leave < 2; leave++) for (let k = 0; k < DIRS; k++) for (let m = -FP; m <= FP; m++) {
  const len = Math.sqrt(m * m + FP * FP), dx = m / len, dy = FP / len, ox = DX[k], oy = DY[k];
  const cos = leave ? dx * ox + dy * oy : -(dx * ox + dy * oy);
  let out = m;
  if (cos > 0) { // otherwise the rim faces the wrong way for this crossing (a cell-grid corner) and the packet goes on
    const eta = leave ? INDEX / INDEX_DEN : INDEX_DEN / INDEX, sign = leave ? -1 : 1;
    const k2 = 1 - eta * eta * (1 - cos * cos);
    let tx: number, ty: number;
    if (k2 >= 0) {
      const f = eta * cos - Math.sqrt(k2);
      tx = eta * dx + f * sign * ox; ty = eta * dy + f * sign * oy;
    } else { tx = dx - cos * ox; ty = dy - cos * oy; } // too shallow to get out: it leaves along the rim, the way it was going
    // A ray that would head up, or more than one cell sideways per row, is held at one cell per row.
    out = ty > 1e-9 ? Math.sign(tx) * Math.min(FP, Math.round((FP * Math.abs(tx)) / ty)) : tx > 0 ? FP : tx < 0 ? -FP : m;
  }
  BEND[(leave * DIRS + k) * SLOPES + m + FP] = out;
}

/** The table, for the tests. */
export const bendSlope = (leave: boolean, dir: number, slope: number): number => BEND[((leave ? DIRS : 0) + dir) * SLOPES + slope + FP];

/** A sum of the tables, for the tests to pin. */
export function tableSum(): number {
  let h = 2166136261;
  for (const t of [IX, IY, ANG, BEND]) for (let i = 0; i < t.length; i++) h = Math.imul(h ^ (t[i] & 0xffff), 16777619);
  return h >>> 0;
}

/** Mixes four whole numbers below 2^32 into one. */
export function hash(a: number, b: number, c: number, d: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15) ^ b, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13) ^ c, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16) ^ d, 0x165667b1);
  return (h ^ (h >>> 15)) >>> 0;
}
const CH_PLACE = 1, CH_SIZE = 2, CH_SUN = 3, CH_FEED = 4, CH_SPLIT = 5, CH_KEY = 6, CH_COPY = 16; // copying uses 16 to 81

/**
 * Copy a ring piece by piece, and the spot place, with errors. `draw(i)` gives the 32 random bits for piece i, and
 * `draw(MAX_PIECES)` those for the spot. The world and the assays both copy with this.
 */
export function copyGenome(g: Genome, copyError: number, spotError: number, draw: (i: number) => number): Genome {
  const rim: number[] = [];
  g.rim.forEach((len, i) => {
    const u = draw(i), kind = (u >>> 10) & 3;
    if ((u & 1023) >= copyError) rim.push(len);
    else if (kind < 2) rim.push(Math.max(MIN_LEN, Math.min(MAX_LEN, len + ((u >>> 12) & 1 ? 1 : -1))));
    else if (kind === 2) rim.push(len, len);
    // else the piece is lost
  });
  while (rim.length > MAX_PIECES) rim.pop();
  for (let i = rim.length; i < MIN_PIECES; i++) rim.push(g.rim[i]); // too few left: the missing ones are copied after all
  let { sx, sy } = g;
  const u = draw(MAX_PIECES);
  if ((u & 1023) < spotError) {
    const by = (u >>> 10) & 1 ? 1 : -1;
    if ((u >>> 11) & 1) sx = Math.max(-SPOT_REACH, Math.min(SPOT_REACH, sx + by)); else sy = Math.max(-SPOT_REACH, Math.min(SPOT_REACH, sy + by));
  }
  return { rim, sx, sy };
}

/** What a ring of pieces looks like: how far the rim stands out in each direction (normalised so the mean square is
 *  1024) and which way the rim faces there. Worked out from the ring alone, so it is not state. */
interface Shape { n2: Int32Array; tilt: Uint8Array }
function shapeOf(rim: number[]): Shape {
  const n = rim.length;
  let fine = new Array<number>(DIRS);
  for (let a = 0; a < DIRS; a++) { const p = a * n, i = Math.floor(p / DIRS), f = p % DIRS; fine[a] = rim[i] * (DIRS - f) + rim[(i + 1) % n] * f; }
  for (let pass = 0; pass < 3; pass++) fine = fine.map((v, a) => fine[(a + DIRS - 1) % DIRS] + 2 * v + fine[(a + 1) % DIRS]);
  let sum = 0;
  for (const v of fine) sum += v * v;
  const n2 = new Int32Array(DIRS), tilt = new Uint8Array(DIRS);
  for (let a = 0; a < DIRS; a++) {
    n2[a] = Math.floor((fine[a] * fine[a] * DIRS * 1024) / sum);
    const b = (a + 1) % DIRS, c = (a + DIRS - 1) % DIRS;
    const tx = fine[b] * IX[b] - fine[c] * IX[c], ty = fine[b] * IY[b] - fine[c] * IY[c];
    const out = ty * IX[a] - tx * IY[a] >= 0 ? 1 : -1; // of the two normals, the one that points away from the centre
    tilt[a] = nearestDir(out * ty, -out * tx);
  }
  return { n2, tilt };
}
const shapes = new Map<string, Shape>(); // only saves working a shape out twice
function shapeFor(rim: number[]): Shape {
  const key = rim.join(',');
  let s = shapes.get(key);
  if (!s) { if (shapes.size > 4000) shapes.clear(); s = shapeOf(rim); shapes.set(key, s); }
  return s;
}
/** Mean radius in cells of a drop holding j jelly. */
export const radiusOf = (j: number): number => Math.floor(Math.sqrt(Math.floor((j * 113) / (355 * 8))));

export interface Census {
  step: number; drops: number; inDrops: number; water: number; total: number; residual: number;
  cast: number; onSpot: number; onWall: number; onFloor: number; lightResidual: number;
  births: number; deaths: number; burnt: number; burns: number;
}
export interface Snapshot {
  cfg: LensConfig; step: number; nextId: number; water: number;
  tally: number[]; drops: Drop[];
}
/**
 * What one cast did, for readouts. Not state. `entered` counts a packet each time it comes into a drop it was not in
 * last; `foreign` counts spot hits by packets that had just left another drop. Both are rough where drops crowd.
 */
export interface Cast { slope: number; hits: Int32Array; foreign: Int32Array; entered: Int32Array; ends: Int32Array }

export class LensWorld {
  readonly cfg: LensConfig;
  step = 0;
  drops: Drop[] = [];
  water = 0;
  nextId = 1;
  /** cast, onSpot, onWall, onFloor, births, deaths, burnt, burns */
  tally = [0, 0, 0, 0, 0, 0, 0, 0];
  /** The last cast, for readouts and drawing. Not state. */
  last: Cast | null = null;
  private own: Uint8Array;
  private rim: Uint8Array;
  private spot: Uint8Array;
  private rad2 = new Int32Array(DIRS);
  private tiltNow = new Uint8Array(DIRS);
  private gap: number;

  constructor(over: Partial<LensConfig> = {}, empty = false) {
    const c = this.cfg = { ...defaultLensConfig(), ...over };
    for (const k of KEYS) if (!(Number.isSafeInteger(c[k]) && c[k] >= 0)) throw new Error(`${k} must be a whole number`);
    if (typeof c.straight !== 'boolean') throw new Error('straight must be true or false');
    const within = (k: (typeof KEYS)[number], lo: number, hi: number) => { if (c[k] < lo || c[k] > hi) throw new Error(`${k} must be from ${lo} to ${hi}`); };
    within('seed', 0, 0xffffffff); within('width', 8, 2048); within('height', 8, 2048); within('birth', 400, 6000);
    within('total', c.birth, 2 ** 31); within('lightEvery', 1, 4096); within('packets', 1, c.width * FP); within('sunSwing', 0, FP);
    within('sunPeriod', 2, 2 ** 20); within('gain', 0, 4096); within('leak', 0, 2 ** 20); within('burnCost', 0, 2 ** 20);
    within('copyError', 0, 1024); within('spotError', 0, 1024); within('current', 0, 4096);
    if (c.sunPeriod % 2) throw new Error('sunPeriod must be even');
    if ((c.width * FP) % c.packets) throw new Error('packets must divide the width in 64ths of a cell');
    // A cell holds one drop's number in a byte, so there may never be more than 250 drops.
    if (Math.floor(c.total / Math.ceil(c.birth / 2)) > MAX_DROPS) throw new Error('too much jelly for this birth size: more than 250 drops could live');
    // One meal can never carry a drop so far past the splitting size that its daughters would have to split at once.
    if (c.burnAt * c.gain > c.birth) throw new Error('burnAt times gain may not exceed birth');
    const cells = c.width * c.height;
    this.own = new Uint8Array(cells); this.rim = new Uint8Array(cells); this.spot = new Uint8Array(cells);
    this.gap = (c.width * FP) / c.packets;
    this.water = c.total;
    if (empty) return;
    const cols = Math.ceil(Math.sqrt((c.start * c.width) / c.height)), rows = Math.ceil(c.start / cols);
    for (let i = 0; i < c.start && i < MAX_DROPS; i++) {
      const j = Math.min(this.water, c.birth + hash(c.seed, 0, i, CH_SIZE) % c.birth);
      if (j < c.birth) break;
      const x = Math.floor(((i % cols) * 2 + 1) * c.width * POS / (2 * cols)) + (hash(c.seed, 0, i, CH_PLACE) % (8 * POS)) - 4 * POS;
      const y = Math.floor((Math.floor(i / cols) * 2 + 1) * c.height * POS / (2 * rows)) + (hash(c.seed, 1, i, CH_PLACE) % (8 * POS)) - 4 * POS;
      this.add(founderGenome(), x, y, j, 0);
    }
  }

  /** Put a drop in, taking its jelly from the water. */
  add(g: Genome, x: number, y: number, j: number, gen = 0): Drop {
    if (!Number.isInteger(j) || j < Math.ceil(this.cfg.birth / 2) || j >= 2 * this.cfg.birth || j > this.water) throw new Error('a drop must hold from half to twice the birth size, and the water must have it');
    if (!goodGenome(g)) throw new Error('bad rim or spot place');
    if (this.drops.length >= MAX_DROPS) throw new Error('too many drops');
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isSafeInteger(gen) || gen < 0 || gen > 2 ** 31) throw new Error('bad place or generation');
    const id = this.nextId++;
    const d: Drop = { id, key: hash(this.cfg.seed, id, 0, CH_KEY), x: Math.floor(x), y: Math.floor(y), j, gen, rim: [...g.rim], sx: g.sx, sy: g.sy };
    this.water -= j;
    this.drops.push(d);
    this.keepIn(d);
    return d;
  }

  /** The sun's slant at a step: a slow even swing from one side to the other and back. */
  sunSlope(step: number): number {
    const half = this.cfg.sunPeriod / 2, p = step % this.cfg.sunPeriod, t = p < half ? p : this.cfg.sunPeriod - p;
    return Math.trunc(((2 * t - half) * this.cfg.sunSwing) / half);
  }

  private keepIn(d: Drop): void {
    const r = radiusOf(d.j) * POS, w = this.cfg.width * POS, h = this.cfg.height * POS;
    d.x = Math.max(0, Math.min(w - 1, Math.max(r, Math.min(w - r - 1, d.x)))); d.y = Math.max(0, Math.min(h - 1, Math.max(r, Math.min(h - r - 1, d.y))));
  }

  /** Paint every drop into the cell grids. Worked out from the state; changes none of it. */
  private raster(): void {
    const { width: W, height: H } = this.cfg, { own, rim, spot, rad2, tiltNow } = this;
    own.fill(0); spot.fill(0);
    this.drops.forEach((d, i) => {
      const s = shapeFor(d.rim), k = d.j * 113;
      let max = 0;
      for (let a = 0; a < DIRS; a++) {
        let v = Math.floor((s.n2[a] * k) / AREA_DEN);
        // A rim that would stand out too far is cut off on a circle, and there it faces straight out.
        if (v > REACH * REACH) { v = REACH * REACH; tiltNow[a] = a; } else tiltNow[a] = s.tilt[a];
        rad2[a] = v;
        if (v > max) max = v;
      }
      const R = Math.floor(Math.sqrt(max)), cx = Math.floor(d.x / POS), cy = Math.floor(d.y / POS);
      for (let dy = -R; dy <= R; dy++) {
        const y = cy + dy;
        if (y < 0 || y >= H) continue;
        for (let dx = -R; dx <= R; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= W) continue;
          const a = ANG[(dy + REACH) * SIDE + dx + REACH];
          if (dx * dx + dy * dy <= rad2[a]) { own[y * W + x] = i + 1; rim[y * W + x] = tiltNow[a]; }
        }
      }
    });
    this.drops.forEach((d, i) => {
      const r = radiusOf(d.j), cx = Math.floor(d.x / POS) + Math.trunc((d.sx * r) / 16), cy = Math.floor(d.y / POS) + Math.trunc((d.sy * r) / 16);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = cx + dx, y = cy + dy;
        // The spot only works where it lies in its own drop's jelly.
        if (dx * dx + dy * dy <= SPOT_R2 && x >= 0 && x < W && y >= 0 && y < H && own[y * W + x] === i + 1) spot[y * W + x] = i + 1;
      }
    });
  }

  /**
   * March packets `from`..`to` down through the grids. With bend off they go straight. Changes no state: results go
   * to `out`, and if `path` is given every straight stretch is added to it as x0, y0, x1, y1 (in cells).
   */
  private march(bend: boolean, slope: number, jitter: number, from: number, to: number, rows: number, out: Cast, path?: number[]): void {
    const { width: W } = this.cfg, { own, rim, spot, gap } = this, right = W * FP;
    for (let p = from; p < to; p++) {
      // `med` is the drop the packet is in (0 in water) and `tilt` the rim's tilt at the last cell it was in there.
      let x = p * gap + jitter, m = slope, med = 0, tilt = 0, through = 0, met = 0, y = 0, x0 = x, y0 = 0, end = 2;
      for (; y < rows; y++) {
        if (x < 0 || x >= right) { end = 1; break; }
        const c = y * W + (x >> 6), cur = own[c];
        if (cur !== med) {
          const was = m;
          if (med) { if (bend) m = BEND[(DIRS + tilt) * SLOPES + m + FP]; through = med; }
          if (cur) { if (bend) m = BEND[rim[c] * SLOPES + m + FP]; if (cur !== met) { met = cur; out.entered[cur - 1]++; } }
          med = cur;
          if (path && m !== was) { path.push(x0 / FP, y0, x / FP, y); x0 = x; y0 = y; }
        }
        if (cur) {
          tilt = rim[c];
          if (spot[c] === cur) { out.hits[cur - 1]++; if (through && through !== cur) out.foreign[cur - 1]++; end = 0; break; }
        }
        x += m;
      }
      if (end === 2 && (x <= 0 || x >= right)) end = 1; // its last move took it to a side wall before the floor (a corner counts as wall on both sides)
      out.ends[end]++;
      if (path) path.push(x0 / FP, y0, x / FP, y);
    }
  }

  private blankCast(slope: number): Cast {
    const n = this.drops.length;
    return { slope, hits: new Int32Array(n), foreign: new Int32Array(n), entered: new Int32Array(n), ends: new Int32Array(3) };
  }

  /** The light as it would bend right now (or under a sun at the given slant), for drawing. Changes nothing. */
  beams(slope?: number): number[] {
    const c = this.cfg, at = this.step - (this.step % c.lightEvery), path: number[] = [];
    this.raster();
    // Packets are drawn from the middle of their places every time, so the threads do not shimmer from cast to cast.
    this.march(true, slope ?? this.sunSlope(at), this.gap >> 1, 0, c.packets, c.height, this.blankCast(0), path);
    return path;
  }

  /** One cast at a given slant, bent or straight, of the packets that start in columns from..to, down the top `rows`
   *  rows. Packets start in the middle of their places. Changes nothing. */
  cast(bend: boolean, slope: number, from = 0, to = this.cfg.width, rows = this.cfg.height): Cast {
    if (!Number.isInteger(slope) || Math.abs(slope) > FP) throw new Error('slope must be a whole number from -64 to 64');
    const { gap } = this, jitter = gap >> 1, out = this.blankCast(slope);
    this.raster();
    this.march(bend, slope, jitter, Math.max(0, Math.ceil((from * FP - jitter) / gap)), Math.min(this.cfg.packets, Math.ceil((to * FP - jitter) / gap)), Math.max(0, Math.min(rows, this.cfg.height)), out);
    return out;
  }

  /** A drop's rim as points round its centre (x, y, x, y, ... in cells), for drawing. Changes nothing. */
  outline(d: Drop): number[] {
    const s = shapeFor(d.rim), k = d.j * 113, cx = Math.floor(d.x / POS) + 0.5, cy = Math.floor(d.y / POS) + 0.5, out: number[] = [];
    for (let a = 0; a < DIRS; a++) { const r = Math.sqrt(Math.min(REACH * REACH, Math.floor((s.n2[a] * k) / AREA_DEN))) + 0.5; out.push(cx + r * DX[a], cy + r * DY[a]); }
    return out;
  }

  /** The cells of each drop's outline and spot, for drawing. Changes nothing. */
  grids(): { own: Uint8Array; spot: Uint8Array } { this.raster(); return { own: this.own, spot: this.spot }; }

  private light(): void {
    const c = this.cfg, t = this.tally;
    this.raster();
    const cast = this.last = this.blankCast(this.sunSlope(this.step));
    // The one place the control acts: with `straight` the packets that feed and burn do not bend.
    this.march(!c.straight, cast.slope, hash(c.seed, this.step, 0, CH_SUN) % this.gap, 0, c.packets, c.height, cast);
    t[0] += c.packets; t[1] += cast.ends[0]; t[2] += cast.ends[1]; t[3] += cast.ends[2];
    const next: Drop[] = [];
    this.drops.forEach((d, i) => {
      const fed = Math.min(cast.hits[i], c.burnAt), over = cast.hits[i] - fed;
      if (over > 0) { const b = Math.min(d.j, over * c.burnCost); d.j -= b; this.water += b; t[6] += b; t[7]++; }
      // A share of the offered jelly equal to the share of all jelly that is in the water; the odd part is rounded by lot.
      const take = Math.min(this.water, Math.floor((fed * c.gain * this.water + hash(c.seed, this.step, d.key, CH_FEED) % c.total) / c.total));
      d.j += take; this.water -= take;
      const leak = Math.min(d.j, c.leak);
      d.j -= leak; this.water += leak;
      if (2 * d.j < c.birth) { this.water += d.j; t[5]++; return; }
      if (d.j < 2 * c.birth) { next.push(d); return; }
      // Split. The two halves add up to the mother exactly.
      const half = d.j >> 1, r = radiusOf(d.j), k = hash(c.seed, this.step, d.key, CH_SPLIT) % DIRS;
      const ox = Math.trunc((IX[k] * r) / 2), oy = Math.trunc((IY[k] * r) / 2); // IX is in 4096ths, as POS is
      const copy = (which: number): Genome => copyGenome(d, c.copyError, c.spotError, (p) => hash(c.seed, this.step, d.key, CH_COPY + 2 * p + which));
      const a: Drop = { ...copy(0), id: this.nextId++, key: hash(d.key, 0, 0, CH_KEY), x: d.x - ox, y: d.y - oy, j: half, gen: d.gen + 1 };
      const b: Drop = { ...copy(1), id: this.nextId++, key: hash(d.key, 1, 0, CH_KEY), x: d.x + ox, y: d.y + oy, j: d.j - half, gen: d.gen + 1 };
      this.keepIn(a); this.keepIn(b);
      next.push(a, b);
      t[4]++;
    });
    this.drops = next;
  }

  /** Drops ride the current round the tank and push apart where they overlap. */
  private move(): void {
    const c = this.cfg, n = this.drops.length, cx = Math.floor((c.width * POS) / 2), cy = Math.floor((c.height * POS) / 2);
    const mx = new Array<number>(n).fill(0), my = new Array<number>(n).fill(0), rad = this.drops.map((d) => radiusOf(d.j) * POS);
    for (let i = 0; i < n; i++) {
      const a = this.drops[i];
      mx[i] += Math.trunc((-(a.y - cy) * c.current * c.width) / (c.height * 65536));
      my[i] += Math.trunc(((a.x - cx) * c.current * c.height) / (c.width * 65536));
      for (let k = i + 1; k < n; k++) {
        const b = this.drops[k], dx = b.x - a.x, dy = b.y - a.y, reach = rad[i] + rad[k];
        if (dx >= reach || -dx >= reach || dy >= reach || -dy >= reach) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach * reach) continue;
        const dist = Math.floor(Math.sqrt(d2));
        if (!dist) { mx[i] -= POS >> 4; mx[k] += POS >> 4; continue; }
        const push = (reach - dist) >> 5, px = Math.trunc((dx * push) / dist), py = Math.trunc((dy * push) / dist);
        mx[i] -= px; my[i] -= py; mx[k] += px; my[k] += py;
      }
    }
    for (let i = 0; i < n; i++) { const d = this.drops[i]; d.x += mx[i]; d.y += my[i]; this.keepIn(d); }
  }

  stepOnce(): void {
    if (this.step % this.cfg.lightEvery === 0) this.light();
    this.move();
    this.step++;
  }

  census(): Census {
    const t = this.tally;
    let inDrops = 0;
    for (const d of this.drops) inDrops += d.j;
    return {
      step: this.step, drops: this.drops.length, inDrops, water: this.water, total: this.cfg.total, residual: inDrops + this.water - this.cfg.total,
      cast: t[0], onSpot: t[1], onWall: t[2], onFloor: t[3], lightResidual: t[0] - t[1] - t[2] - t[3],
      births: t[4], deaths: t[5], burnt: t[6], burns: t[7],
    };
  }

  /** Throws unless the state is one this world could be in: whole numbers in range, and all the jelly accounted for. */
  check(): void {
    const c = this.cfg, whole = (v: unknown, hi: number): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= hi;
    // The step and the id counter stay far below 2^32, which the hash takes whole; a run would need centuries to get there.
    if (!whole(this.step, 2 ** 31) || !whole(this.nextId, 2 ** 31) || this.nextId < 1 || !whole(this.water, c.total)) throw new Error('bad step, id counter or water');
    if (this.tally.length !== 8 || !this.tally.every((v) => whole(v, 2 ** 52))) throw new Error('bad tally');
    if (this.drops.length > MAX_DROPS) throw new Error('too many drops');
    let sum = this.water;
    const ids = new Set<number>();
    for (const d of this.drops) {
      if (!goodGenome(d)) throw new Error('bad rim or spot place');
      if (!whole(d.j, 2 * c.birth - 1) || 2 * d.j < c.birth) throw new Error('a drop holds an amount no living drop can');
      if (!whole(d.x, c.width * POS - 1) || !whole(d.y, c.height * POS - 1)) throw new Error('a drop is outside the tank');
      if (!whole(d.id, this.nextId - 1) || d.id < 1 || ids.has(d.id) || !whole(d.key, 2 ** 32 - 1) || !whole(d.gen, 2 ** 32)) throw new Error('bad id, key or generation');
      ids.add(d.id);
      sum += d.j;
    }
    if (sum !== c.total) throw new Error(`jelly does not add up: ${sum} against ${c.total}`);
    if (this.tally[0] !== this.tally[1] + this.tally[2] + this.tally[3]) throw new Error('light does not add up');
  }

  snapshot(): Snapshot {
    return { cfg: { ...this.cfg }, step: this.step, nextId: this.nextId, water: this.water, tally: [...this.tally], drops: this.drops.map((d) => ({ ...d, rim: [...d.rim] })) };
  }

  /** Rebuild a world from a snapshot. The snapshot is checked: one that does not add up is refused. */
  static restore(s: Snapshot): LensWorld {
    const w = new LensWorld(s.cfg, true);
    w.step = s.step; w.nextId = s.nextId; w.water = s.water; w.tally = [...s.tally];
    w.drops = s.drops.map((d) => ({ id: d.id, key: d.key, x: d.x, y: d.y, j: d.j, gen: d.gen, rim: [...d.rim], sx: d.sx, sy: d.sy }));
    w.check();
    return w;
  }

  /** A hash of the settings and the whole state. */
  digest(): string {
    let a = 2166136261, b = 0x9747b28c;
    const put = (v: number) => {
      const lo = v >>> 0, hi = Math.floor(v / 4294967296) >>> 0;
      a = Math.imul(a ^ lo, 16777619); a = Math.imul(a ^ hi, 16777619) ^ (a >>> 15);
      b = Math.imul(b ^ hi, 0x5bd1e995); b = Math.imul(b ^ lo, 0x5bd1e995) ^ (b >>> 13);
    };
    for (const k of KEYS) put(this.cfg[k]);
    put(this.cfg.straight ? 1 : 0);
    put(this.step); put(this.nextId); put(this.water); this.tally.forEach(put); put(this.drops.length);
    for (const d of this.drops) { put(d.id); put(d.key); put(d.x); put(d.y); put(d.j); put(d.gen); put(d.sx + 64); put(d.sy + 64); put(d.rim.length); d.rim.forEach(put); }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
}

export interface Catch { casts: number; entered: number; bent: number; straight: number; share: number; straightShare: number }
/**
 * The bench: one outline alone in clean water at a standard size (one and a half times the birth size unless given),
 * under every slant the sun takes in one swing, each counted as often as the sun casts it. Returns how many packets
 * entered the drop, how many of those reached its spot with the light bending (`bent`), and how many did with
 * straight rays (`straight`), which shows what the spot's place and the drop's width do without any bending.
 * `share` is bent over entered. This is the one measure of what an outline does; the tools and tests all use it.
 * It is made for the default tank; a much narrower one would cut the drop off.
 */
export function catchOf(g: Genome, over: Partial<LensConfig> = {}, jelly?: number): Catch {
  const w = new LensWorld({ ...over, straight: false, start: 0, total: Math.max(over.total ?? 0, defaultLensConfig().total) }, true), c = w.cfg; // the bench tank only needs jelly enough for one drop
  const down = Math.min(64, c.height >> 1), mid = c.width >> 1, side = 2 * REACH + down + 4; // a packet moves at most one cell sideways per row
  w.add(g, mid * POS, down * POS, jelly ?? (c.birth * 3) >> 1);
  const often = new Map<number, number>();
  for (let s = 0; s < c.sunPeriod * c.lightEvery; s += c.lightEvery) often.set(w.sunSlope(s), (often.get(w.sunSlope(s)) ?? 0) + 1);
  let casts = 0, entered = 0, bent = 0, straight = 0;
  for (const [slope, n] of often) {
    const a = w.cast(true, slope, mid - side, mid + side, down + REACH + 1), b = w.cast(false, slope, mid - side, mid + side, down + REACH + 1);
    casts += n; entered += n * a.entered[0]; bent += n * a.hits[0]; straight += n * b.hits[0];
  }
  return { casts, entered, bent, straight, share: entered ? bent / entered : 0, straightShare: entered ? straight / entered : 0 };
}
