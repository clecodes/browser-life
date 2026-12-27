/**
 * Jigsaw: a sheet of soft cells with no empty space, torn now and then along its easiest route.
 *
 * A square torus of pixels. Every pixel has one owner: a cell, or the gap a dead cell leaves (owner 0). One sweep is one
 * try per pixel: pick a pixel and one of its four neighbours; if they have different owners, the neighbour's cell tries
 * to take the pixel. How keen a cell is on a pixel depends on how many of the eight pixels round it the cell already
 * owns (0 to 8, its "bend" there), on whether the pixel changed hands lately, and on the cell's inherited table:
 *
 *   keenness = tension x bend + grip x table[bend][moved lately]        table entries: +1 push out, 0 hold, -1 draw in
 *
 * The take is certain when the taker is the keener one (after the smaller cell is given a little help), and less
 * likely the more it is not. A take that would cut the loser in two, or remove its last pixel, is refused. Gap pixels
 * are taken at once. The founder's table is all "hold", so only tension shapes it.
 *
 * Every `tearEvery` sweeps the sheet is pulled. The cheapest route along cell borders from a seam line right round to
 * the same line is found (cost: its length in pixel edges). If it costs less than the pull it opens, and the cells with
 * the most border on it die: their pixels become gap and their flesh goes to the store, until neighbours grow in.
 * A cell that reaches `divSize` splits in two, and each half copies the table with a rare error.
 *
 * Declared: the cell, its table, division at a size, death on an opened tear. Not declared: any shape. The table names
 * a response to a local bend, and nothing here knows what a knob or a jigsaw is.
 *
 * Whole numbers only. One pixel is one unit of flesh: flesh in cells plus the store is always size x size.
 */

export interface JigsawConfig {
  seed: number;
  /** Side of the torus in pixels: a power of two, at most 256. */
  size: number;
  /** Founders. They start on a jittered square grid, so this is rounded to a square number. */
  cells: number;
  /** Keenness per own pixel round the contested one. This alone makes pebbles. */
  tension: number;
  /** Keenness one table entry adds or removes. */
  grip: number;
  /** Help for the smaller cell: units per 64 pixels of size difference. */
  even: number;
  /** Chance of a take, per 256, for each unit the taker is less keen than the owner. */
  heat: number;
  /** Sweeps for which a pixel that changed hands counts as "moved lately". At most 250. */
  recent: number;
  /** A cell this large splits in two. */
  divSize: number;
  /** Sweeps between pulls. */
  tearEvery: number;
  /** A pull is drawn between these, in per cent of the side, each whole per cent as likely as the next to within one part in a million. A route opens if it is shorter than the pull. */
  pullLo: number;
  pullHi: number;
  /** Cells that die on an opened tear: those with the most border on the route. */
  kill: number;
  /** Chance per 1024 that a daughter's table gets one entry changed. */
  mut: number;
  /** The knock-out. Tears are worked out and open as before, but the same number of cells die at random instead. */
  control: boolean;
}

export const defaultJigsawConfig = (): JigsawConfig => ({
  seed: 1, size: 256, cells: 144, tension: 8, grip: 12, even: 16, heat: 208, recent: 8, divSize: 560, tearEvery: 50,
  pullLo: 120, pullHi: 260, kill: 8, mut: 150, control: false,
});

/** Bends (0 to 8 own pixels round a place) times moved lately or not. */
export const BENDS = 9;
export const ENTRIES = BENDS * 2;
export const MAX_CELLS = 4096;
const OLD = -1_000_000_000;

/** A mixing hash of three whole numbers to 32 bits. Every draw outside the sweep is one of these. */
export function hash(seed: number, a: number, b: number): number {
  let h = (seed | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (a | 0), 0x85ebca6b); h ^= h >>> 15;
  h = Math.imul(h ^ (b | 0), 0xc2b2ae35); h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16;
  h = Math.imul(h, 0x165667b1); h ^= h >>> 15;
  return h >>> 0;
}

/** For each pattern of the loser's pixels in the ring of eight: how many there are, and whether losing the middle is safe. */
const POP = new Uint8Array(256);
const SAFE = new Uint8Array(256);
for (let m = 0; m < 256; m++) {
  let n = 0, runs = 0;
  for (let i = 0; i < 8; i++) if (m & (1 << i)) n++;
  POP[m] = n;
  if (m === 255) { SAFE[m] = 1; continue; }
  // Ring places 1, 3, 5, 7 touch the middle by an edge. Neighbours in the ring touch each other by an edge. A run of
  // owned places that includes an edge place is one arm of the cell meeting the middle; two arms means a cut.
  for (let i = 0; i < 8; i++) {
    if (!(m & (1 << i)) || (m & (1 << ((i + 7) & 7)))) continue; // not the start of a run
    let edge = false;
    for (let j = i; m & (1 << (j & 7)); j++) if (j & 1) edge = true;
    if (edge) runs++;
  }
  SAFE[m] = runs === 1 ? 1 : 0;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < bytes.length ? B64[c & 63] : '=');
  }
  return s;
}
function fromBase64(s: string): Uint8Array {
  const n = Math.floor((s.length * 3) / 4) - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0);
  const out = new Uint8Array(n);
  const v = (i: number) => { const k = B64.indexOf(s[i]); return k < 0 ? 0 : k; };
  for (let i = 0, o = 0; i < s.length; i += 4) {
    const w = (v(i) << 18) | (v(i + 1) << 12) | (v(i + 2) << 6) | v(i + 3);
    if (o < n) out[o++] = w >> 16;
    if (o < n) out[o++] = (w >> 8) & 255;
    if (o < n) out[o++] = w & 255;
  }
  return out;
}

export interface Snapshot {
  cfg: JigsawConfig;
  step: number;
  rng: number;
  store: number;
  /** Pulls, opened, deaths, births, takes, fills. */
  counts: number[];
  /** Owner of each pixel, two bytes each, low byte first. */
  own: string;
  /** Sweeps since each pixel changed hands, capped at `recent`. */
  age: string;
  cells: { id: number; size: number; gen: number; table: number[] }[];
}

export interface Tear {
  step: number;
  /** 0: the route runs down the picture (the sheet is pulled sideways). 1: it runs across. */
  dir: number;
  seam: number;
  /** In pixel edges. `cost` is -1 if there was no route at all. */
  pull: number;
  cost: number;
  opened: boolean;
  /** Corner points of the route, x then y, not wrapped. */
  path: number[];
  /** Every cell with border on the route and how much, most first; and the cells that died. */
  beside: [number, number][];
  dead: number[];
}

export class JigsawWorld {
  readonly cfg: JigsawConfig;
  readonly S: number;
  step = 0;
  /** Owner of each pixel: a cell id from 1, or 0 for gap. */
  readonly own: Uint16Array;
  /** The sweep in which each pixel last changed hands. A run is stopped long before this could overflow. */
  readonly moved: Int32Array;
  readonly alive = new Uint8Array(MAX_CELLS);
  readonly size = new Int32Array(MAX_CELLS);
  /** Divisions between a cell and a founder. Read by the tools; nothing in the world uses it. */
  readonly gen = new Int32Array(MAX_CELLS);
  readonly table = new Int8Array(MAX_CELLS * ENTRIES);
  /** Flesh of the dead that no neighbour has grown into yet. Always equal to the number of gap pixels. */
  store = 0;
  /** Pulls made, pulls that opened, deaths, divisions, pixels taken from another cell, gap pixels filled. */
  tears = 0; opened = 0; deaths = 0; births = 0; takes = 0; fills = 0;
  /** The last pull, for drawing. Not part of the state: it is worked out again at the next pull. */
  last: Tear | null = null;
  private rng: number;
  private readonly shift: number;
  private readonly odds = new Float64Array(256);
  private readonly dist: Int32Array;
  private readonly from: Int32Array;
  private readonly queue: Int32Array;
  private readonly seen: Int32Array;
  private stamp = 0;

  constructor(over: Partial<JigsawConfig> = {}, founder?: ArrayLike<number>) {
    const c = this.cfg = { ...defaultJigsawConfig(), ...over };
    const S = this.S = c.size;
    if (!Number.isInteger(S) || S < 16 || S > 256 || (S & (S - 1))) throw new Error('size: a power of two from 16 to 256');
    for (const k of ['seed', 'cells', 'tension', 'grip', 'even', 'heat', 'recent', 'divSize', 'tearEvery', 'pullLo', 'pullHi', 'kill', 'mut'] as const) {
      if (!Number.isInteger(c[k]) || c[k] < 0 || c[k] > 0x7fffffff) throw new Error(`${k}: a whole number from 0 to 2^31 - 1`);
    }
    if (typeof c.control !== 'boolean') throw new Error('control: true or false');
    // divSize of 64 or more keeps the sheet under 2,100 cells, well inside MAX_CELLS. heat of 240 or less makes a take
    // 255 units uphill rarer than one in ten million, so refusing anything steeper loses nothing that would have happened.
    if (c.heat > 240 || c.recent > 250 || c.recent < 1 || c.divSize < 64 || c.divSize > 1_000_000 || c.tearEvery < 1 || c.pullHi < c.pullLo || c.pullHi > 10_000 || c.mut > 1024 || c.tension > 64 || c.grip > 64 || c.even > 4096 || c.kill >= MAX_CELLS) throw new Error('settings out of range');
    this.shift = 31 - Math.clz32(S);
    this.own = new Uint16Array(S * S);
    this.moved = new Int32Array(S * S).fill(OLD);
    this.dist = new Int32Array((S + 1) * S);
    this.from = new Int32Array((S + 1) * S);
    this.queue = new Int32Array((S + 1) * S);
    this.seen = new Int32Array(S * S);
    this.odds[0] = 4294967296;
    for (let d = 1; d < 256; d++) this.odds[d] = Math.floor((this.odds[d - 1] * c.heat) / 256);
    this.rng = hash(c.seed, 0x51ed, 7) | 0;
    this.found(founder);
  }

  /** Founders: sites on a jittered grid, every pixel to its nearest site. A stray piece cut off from its site starts as gap. */
  private found(founder?: ArrayLike<number>): void {
    const { S, own, cfg } = this;
    const g = Math.max(1, Math.round(Math.sqrt(cfg.cells)));
    if (g * g >= MAX_CELLS || g > S / 4) throw new Error('too many founders');
    const sx: number[] = [], sy: number[] = [];
    for (let gy = 0; gy < g; gy++) for (let gx = 0; gx < g; gx++) {
      const id = gy * g + gx + 1;
      sx.push(Math.floor(((gx * 1024 + 256 + (hash(cfg.seed, id, 11) & 511)) * S) / (g * 1024)));
      sy.push(Math.floor(((gy * 1024 + 256 + (hash(cfg.seed, id, 12) & 511)) * S) / (g * 1024)));
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let best = 0, bd = 1 << 30;
      for (let k = 0; k < sx.length; k++) {
        let dx = Math.abs(x - sx[k]), dy = Math.abs(y - sy[k]);
        if (dx > S / 2) dx = S - dx;
        if (dy > S / 2) dy = S - dy;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = k; }
      }
      own[y * S + x] = best + 1;
    }
    const base = this.stamp;
    for (let k = 0; k < sx.length; k++) {
      const id = k + 1, n = this.flood(sy[k] * S + sx[k], id); // the flood for cell `id` marks its pixels base + id
      this.alive[id] = 1; this.size[id] = n;
      if (founder) for (let e = 0; e < ENTRIES; e++) this.table[id * ENTRIES + e] = Math.max(-1, Math.min(1, Math.trunc(founder[e] ?? 0)));
    }
    for (let i = 0; i < S * S; i++) if (this.seen[i] !== base + own[i]) { own[i] = 0; this.store++; }
  }

  /**
   * The pixels of cell `id` joined to `start` by edges, in order of distance, left in `queue`. Returns how many.
   * With `within`, only pixels carrying that mark are entered. Every pixel reached gets a new mark of its own.
   */
  private flood(start: number, id: number, within = 0): number {
    const { S, own, seen, queue } = this, S1 = S - 1, mark = ++this.stamp;
    let head = 0, tail = 0;
    queue[tail++] = start; seen[start] = mark;
    while (head < tail) {
      const p = queue[head++], x = p & S1, row = p - x;
      const n0 = row | ((x + 1) & S1), n1 = row | ((x - 1) & S1), n2 = ((p + S) & (S * S - 1)), n3 = ((p - S) & (S * S - 1));
      for (const q of [n0, n1, n2, n3]) {
        if (seen[q] === mark || own[q] !== id || (within && seen[q] !== within)) continue;
        seen[q] = mark; queue[tail++] = q;
      }
    }
    return tail;
  }

  stepOnce(): void {
    if (this.step >= 1_000_000_000) throw new Error('a run ends at a thousand million sweeps');
    this.freshMarks();
    this.sweep();
    this.step++;
    const top = this.cfg.divSize;
    for (let id = 1; id < MAX_CELLS; id++) if (this.alive[id] && this.size[id] >= top) this.divide(id);
    if (this.step % this.cfg.tearEvery === 0) this.tear();
  }

  private sweep(): void {
    const { S, own, moved, size, table, odds, step } = this;
    const { tension, grip, even, recent } = this.cfg;
    const N = S * S, S1 = S - 1, NM = N - 1;
    let a = this.rng, store = this.store, takes = 0, fills = 0;
    for (let k = 0; k < N; k++) {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      const r = (t ^ (t >>> 14)) >>> 0;
      const q = r & NM, x = q & S1, row = q - x;
      const way = (r >>> 16) & 3;
      const p = way === 0 ? row | ((x + 1) & S1) : way === 1 ? row | ((x - 1) & S1) : way === 2 ? (q + S) & NM : (q - S) & NM;
      const A = own[p], B = own[q];
      if (A === B || A === 0) continue;
      if (B === 0) { own[q] = A; size[A]++; store--; moved[q] = step; fills++; continue; }
      const xm = (x - 1) & S1, xp = (x + 1) & S1, up = (row - S) & NM, dn = (row + S) & NM;
      const o0 = own[up | xm], o1 = own[up | x], o2 = own[up | xp], o3 = own[row | xp], o4 = own[dn | xp], o5 = own[dn | x], o6 = own[dn | xm], o7 = own[row | xm];
      const mB = (o0 === B ? 1 : 0) | (o1 === B ? 2 : 0) | (o2 === B ? 4 : 0) | (o3 === B ? 8 : 0) | (o4 === B ? 16 : 0) | (o5 === B ? 32 : 0) | (o6 === B ? 64 : 0) | (o7 === B ? 128 : 0);
      if (!SAFE[mB]) continue;
      const nB = POP[mB];
      const nA = (o0 === A ? 1 : 0) + (o1 === A ? 1 : 0) + (o2 === A ? 1 : 0) + (o3 === A ? 1 : 0) + (o4 === A ? 1 : 0) + (o5 === A ? 1 : 0) + (o6 === A ? 1 : 0) + (o7 === A ? 1 : 0);
      const m = step - moved[q] < recent ? 1 : 0;
      const d = tension * (nB - nA) + grip * (table[B * ENTRIES + nB * 2 + m] - table[A * ENTRIES + nA * 2 + m]) + (((size[A] - size[B] + 1) * even) >> 6);
      if (d > 0) {
        if (d > 255) continue;
        a = (a + 0x6d2b79f5) | 0;
        t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        if (((t ^ (t >>> 14)) >>> 0) >= odds[d]) continue;
      }
      own[q] = A; size[A]++; size[B]--; moved[q] = step; takes++;
    }
    this.rng = a; this.store = store; this.takes += takes; this.fills += fills;
  }

  /**
   * Split a cell. The half nearest one far end stays; of what is left, the largest piece in one part becomes the other
   * daughter and any small pieces stay with the first. Both are whole, and both copy the table with a rare error.
   */
  private divide(id: number): void {
    const { S, own, seen, queue } = this;
    let d = 1;
    while (d < MAX_CELLS && this.alive[d]) d++;
    if (d >= MAX_CELLS) return;
    let start = -1;
    for (let i = 0; i < S * S; i++) if (own[i] === id) { start = i; break; }
    let n = this.flood(start, id);
    n = this.flood(queue[n - 1], id); // from the far end: the first half of this order is in one piece
    const rest = queue.slice(n >> 1, n), mark = ++this.stamp;
    for (const p of rest) seen[p] = mark;
    let piece: Int32Array = rest.subarray(0, 0);
    for (const p of rest) {
      if (seen[p] !== mark) continue; // already counted in an earlier piece
      const k = this.flood(p, id, mark);
      if (k > piece.length) piece = queue.slice(0, k);
    }
    const k = piece.length;
    for (const p of piece) { own[p] = d; this.moved[p] = this.step; }
    this.alive[d] = 1; this.size[d] = k; this.size[id] -= k;
    this.gen[d] = ++this.gen[id];
    for (let e = 0; e < ENTRIES; e++) this.table[d * ENTRIES + e] = this.table[id * ENTRIES + e];
    this.copyError(id, 21); this.copyError(d, 22);
    this.births++;
  }

  private copyError(id: number, channel: number): void {
    const h = hash(this.cfg.seed, this.step, id * 64 + channel);
    if ((h & 1023) >= this.cfg.mut) return;
    const at = id * ENTRIES + ((h >>> 10) % ENTRIES), was = this.table[at];
    const other = was === -1 ? [0, 1] : was === 0 ? [-1, 1] : [-1, 0];
    this.table[at] = other[(h >>> 20) & 1];
  }

  private at(dir: number, seam: number, i: number, j: number): number {
    const S1 = this.S - 1, a = (seam + j) & S1, b = i & S1;
    return dir ? this.own[b * this.S + a] : this.own[a * this.S + b];
  }

  /**
   * The cheapest route along borders from the seam line right round to the same line. Think of the torus cut open along
   * the seam into a strip, held by its two cut edges and pulled: the tear crosses the strip from one cut edge to the
   * other. It need not end at the corner it began at, so it is a crossing and not a closed loop. Corner (i, j) is the top left
   * corner of the pixel i across and j along from the seam; an edge between two corners can be walked only if the two
   * pixels beside it have different owners. Cost is the number of edges. Changes nothing.
   */
  route(dir: number, seam: number): { cost: number; path: number[]; contact: Map<number, number> } {
    const { S, dist, from, queue } = this, S1 = S - 1;
    dist.fill(-1);
    let head = 0, tail = 0, end = -1;
    for (let i = 0; i < S; i++) { dist[i] = 0; from[i] = -1; queue[tail++] = i; }
    while (head < tail) {
      const v = queue[head++], j = v >> this.shift, i = v & S1;
      if (j === S) { end = v; break; }
      const dv = dist[v] + 1;
      if (this.at(dir, seam, i - 1, j) !== this.at(dir, seam, i, j)) { const u = v + S; if (dist[u] < 0) { dist[u] = dv; from[u] = v; queue[tail++] = u; } }
      if (j > 0 && this.at(dir, seam, i - 1, j - 1) !== this.at(dir, seam, i, j - 1)) { const u = v - S; if (dist[u] < 0) { dist[u] = dv; from[u] = v; queue[tail++] = u; } }
      if (this.at(dir, seam, i, j - 1) !== this.at(dir, seam, i, j)) { const u = j * S + ((i + 1) & S1); if (dist[u] < 0) { dist[u] = dv; from[u] = v; queue[tail++] = u; } }
      if (this.at(dir, seam, i - 1, j - 1) !== this.at(dir, seam, i - 1, j)) { const u = j * S + ((i - 1) & S1); if (dist[u] < 0) { dist[u] = dv; from[u] = v; queue[tail++] = u; } }
    }
    const path: number[] = [], contact = new Map<number, number>();
    if (end < 0) return { cost: -1, path, contact };
    const corners: number[] = [];
    for (let v = end; v >= 0; v = from[v]) corners.push(v);
    corners.reverse();
    // Unwrap across the picture so the line can be drawn without jumps.
    let wrap = 0, pi = corners[0] & S1;
    for (let k = 0; k < corners.length; k++) {
      const v = corners[k], j = v >> this.shift, i = v & S1;
      if (i - pi > 1) wrap -= S; else if (pi - i > 1) wrap += S;
      if (dir) path.push(seam + j, i + wrap); else path.push(i + wrap, seam + j);
      if (k) {
        const u = corners[k - 1], uj = u >> this.shift, ui = u & S1;
        let a: number, b: number;
        if (uj !== j) { const jj = Math.min(uj, j); a = this.at(dir, seam, i - 1, jj); b = this.at(dir, seam, i, jj); }
        else { const ii = ((ui + 1) & S1) === i ? ui : i; a = this.at(dir, seam, ii, j - 1); b = this.at(dir, seam, ii, j); }
        if (a) contact.set(a, (contact.get(a) ?? 0) + 1);
        if (b) contact.set(b, (contact.get(b) ?? 0) + 1);
      }
      pi = i;
    }
    return { cost: dist[end], path, contact };
  }

  private tear(): void {
    const { cfg, step, S } = this;
    const dir = hash(cfg.seed, step, 1) & 1, seam = hash(cfg.seed, step, 2) & (S - 1);
    const pull = Math.floor((S * (cfg.pullLo + (hash(cfg.seed, step, 3) % (cfg.pullHi - cfg.pullLo + 1)))) / 100);
    const { cost, path, contact } = this.route(dir, seam);
    const opened = cost >= 0 && cost < pull;
    this.tears++;
    // Most border on the route first; equal ones in an order drawn for this pull.
    const beside = [...contact].sort((p, q) => q[1] - p[1] || hash(cfg.seed, step, 4096 + p[0]) - hash(cfg.seed, step, 4096 + q[0]));
    this.last = { step, dir, seam, pull, cost, opened, path, beside, dead: [] };
    if (!opened) return;
    this.opened++;
    const n = Math.min(cfg.kill, beside.length);
    let dying = beside.slice(0, n).map((e) => e[0]);
    if (cfg.control) {
      const all: number[] = [];
      for (let id = 1; id < MAX_CELLS; id++) if (this.alive[id]) all.push(id);
      dying = all.sort((p, q) => hash(cfg.seed, step, 8192 + p) - hash(cfg.seed, step, 8192 + q) || p - q).slice(0, n);
    }
    if (!dying.length) return;
    const dead = new Uint8Array(MAX_CELLS);
    // A dead cell's table and generation are left where they were, for the tools to read. They are not state: nothing reads
    // them until the id is given to a daughter, and division writes both first.
    for (const id of dying) { dead[id] = 1; this.alive[id] = 0; this.size[id] = 0; }
    for (let i = 0; i < S * S; i++) if (dead[this.own[i]]) { this.own[i] = 0; this.moved[i] = step; this.store++; }
    this.deaths += dying.length;
    this.last.dead = dying;
  }

  /** Counted afresh from the picture and checked against the running totals. `residual` is 0 when they agree. */
  census(): { step: number; cells: number; flesh: number; store: number; gap: number; total: number; residual: number } {
    const count = new Int32Array(MAX_CELLS);
    for (let i = 0; i < this.own.length; i++) count[this.own[i]]++;
    let cells = 0, flesh = 0, residual = 0;
    for (let id = 1; id < MAX_CELLS; id++) {
      if (this.alive[id]) { cells++; flesh += this.size[id]; if (this.size[id] < 1) residual++; }
      residual += Math.abs(count[id] - this.size[id]);
    }
    residual += Math.abs(count[0] - this.store) + Math.abs(flesh + this.store - this.S * this.S);
    return { step: this.step, cells, flesh, store: this.store, gap: count[0], total: flesh + this.store, residual };
  }

  /** Flood marks are 32-bit numbers that only ever grow. Long before they could wrap, start them again. */
  private freshMarks(): void {
    if (this.stamp > 1_000_000_000) { this.seen.fill(0); this.stamp = 0; }
  }

  /** True when every living cell is in one piece. */
  whole(): boolean {
    this.freshMarks();
    const start = new Int32Array(MAX_CELLS).fill(-1);
    for (let i = this.own.length - 1; i >= 0; i--) start[this.own[i]] = i;
    for (let id = 1; id < MAX_CELLS; id++) if (this.alive[id] && (start[id] < 0 || this.flood(start[id], id) !== this.size[id])) return false;
    return true;
  }

  ids(): number[] {
    const out: number[] = [];
    for (let id = 1; id < MAX_CELLS; id++) if (this.alive[id]) out.push(id);
    return out;
  }

  tableOf(id: number): number[] { return Array.from(this.table.subarray(id * ENTRIES, (id + 1) * ENTRIES)); }

  /** Give living cells a table by hand. For the assays only: the world never does this. */
  plant(ids: number[], table: ArrayLike<number>): void {
    for (const id of ids) if (this.alive[id]) for (let e = 0; e < ENTRIES; e++) this.table[id * ENTRIES + e] = Math.max(-1, Math.min(1, Math.trunc(table[e] ?? 0)));
  }

  private ages(): Uint8Array {
    const out = new Uint8Array(this.moved.length), cap = this.cfg.recent;
    for (let i = 0; i < out.length; i++) out[i] = Math.min(cap, this.step - this.moved[i]);
    return out;
  }

  private ownBytes(): Uint8Array {
    const out = new Uint8Array(this.own.length * 2);
    for (let i = 0; i < this.own.length; i++) { out[2 * i] = this.own[i] & 255; out[2 * i + 1] = this.own[i] >> 8; }
    return out;
  }

  snapshot(): Snapshot {
    return {
      cfg: { ...this.cfg }, step: this.step, rng: this.rng, store: this.store,
      counts: [this.tears, this.opened, this.deaths, this.births, this.takes, this.fills],
      own: toBase64(this.ownBytes()), age: toBase64(this.ages()),
      cells: this.ids().map((id) => ({ id, size: this.size[id], gen: this.gen[id], table: this.tableOf(id) })),
    };
  }

  /** Rebuild a world from a snapshot. Throws unless it is a whole, consistent sheet: counts agree and every cell is in one piece. */
  static restore(s: Snapshot): JigsawWorld {
    const w = new JigsawWorld({ ...s.cfg, cells: 1 });
    (w.cfg as JigsawConfig).cells = s.cfg.cells;
    const N = w.S * w.S, own = fromBase64(s.own), age = fromBase64(s.age);
    if (own.length !== 2 * N || age.length !== N || !Array.isArray(s.counts) || s.counts.length !== 6) throw new Error('snapshot: wrong lengths');
    for (const v of [s.step, s.store, ...s.counts]) if (!Number.isInteger(v) || v < 0) throw new Error('snapshot: counts must be whole numbers');
    if (!Number.isInteger(s.rng) || s.step >= 1_000_000_000) throw new Error('snapshot: bad step or generator');
    w.step = s.step; w.rng = s.rng | 0; w.store = s.store;
    [w.tears, w.opened, w.deaths, w.births, w.takes, w.fills] = s.counts;
    w.alive.fill(0); w.size.fill(0); w.gen.fill(0); w.table.fill(0);
    for (const c of s.cells) {
      if (!Number.isInteger(c.id) || c.id < 1 || c.id >= MAX_CELLS || w.alive[c.id] || !Number.isInteger(c.size) || !Number.isInteger(c.gen) || c.gen < 0 || c.table.length !== ENTRIES || c.table.some((v) => v !== -1 && v !== 0 && v !== 1)) throw new Error('snapshot: bad cell');
      w.alive[c.id] = 1; w.size[c.id] = c.size; w.gen[c.id] = c.gen; w.table.set(c.table, c.id * ENTRIES);
    }
    for (let i = 0; i < N; i++) {
      const o = own[2 * i] | (own[2 * i + 1] << 8);
      if (o >= MAX_CELLS || (o && !w.alive[o]) || age[i] > s.cfg.recent) throw new Error('snapshot: bad pixel');
      w.own[i] = o;
      w.moved[i] = age[i] >= s.cfg.recent ? OLD : s.step - age[i];
    }
    if (w.census().residual !== 0 || !w.whole()) throw new Error('snapshot: the counts do not agree with the picture, or a cell is in pieces');
    return w;
  }

  /** Sixteen hex digits over everything the future depends on. */
  digest(): string {
    let h1 = 0x811c9dc5 | 0, h2 = 0x1b873593 | 0;
    const add = (v: number) => { h1 = Math.imul(h1 ^ v, 0x01000193); h2 = Math.imul((h2 << 5) ^ (h2 >>> 27) ^ v, 0xcc9e2d51); };
    const c = this.cfg;
    for (const v of [c.seed, c.size, c.cells, c.tension, c.grip, c.even, c.heat, c.recent, c.divSize, c.tearEvery, c.pullLo, c.pullHi, c.kill, c.mut, c.control ? 1 : 0]) add(v);
    for (const v of [this.step, this.rng, this.store, this.tears, this.opened, this.deaths, this.births]) add(v);
    add(this.takes | 0); add(Math.floor(this.takes / 4294967296)); add(this.fills | 0); add(Math.floor(this.fills / 4294967296));
    const age = this.ages();
    for (let i = 0; i < this.own.length; i++) add(this.own[i] | (age[i] << 16));
    for (let id = 1; id < MAX_CELLS; id++) {
      if (!this.alive[id]) continue;
      add(id); add(this.size[id]); add(this.gen[id]);
      for (let e = 0; e < ENTRIES; e++) add(this.table[id * ENTRIES + e]);
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }
}
