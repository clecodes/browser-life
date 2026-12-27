/**
 * The picture of cells inside cells (the `inner` start of Soft Roam) and a cell's line of descent, for the page (view.ts) and for
 * experiments/softroam/look.ts. Reads the world and never writes to it. Positions come from the caller, so this does not import view.ts.
 *
 * The picture: a cell that holds others is a large pale disc with a rim in its own colour and its guests as small discs inside, set out in a
 * fixed pattern for their number; a cell that holds none is a smaller disc filled with its colour. The size says only which of the two it is:
 * in the rules every cell is as wide as the next. A cell's colour is its split over the four jobs (`splitColour` in inner.ts); in a world of forms it
 * is the form it takes up, with a middle in the colour of the one it lets out (forms-view.ts).
 */
import { type ChainPast, type ChainsFrame, ChainWatch, formColour, type FormsCard, formsCard, formsOf } from './forms-view.ts';
import { innerCensus, JOB_COLOURS, mainJob, makeup, splitColour, type InnerCensus } from './inner.ts';
import { JOBS, softRoamLight, type SoftRoamWorld } from './kernel.ts';

type Rgb = readonly [number, number, number];
const PALE: Rgb = [226, 229, 216];
const INK: Rgb = [18, 24, 26];
const MARK: Rgb = [255, 255, 255];
/** The band between two joined cells. */
const BOND: Rgb = [250, 214, 120];
/** Radii in tiles (two cells touch at one tile), the rim's width, and the room kept clear inside it. */
const HOST_R = 0.49;
const ALONE_R = 0.33;
const RIM = 0.085;
const CLEAR = 0.02;
/** Food on a tile that shows as about two thirds of the full haze. */
const HAZE = 12;

/** How `n` guests sit in a circle of radius 1: how many are in the inner ring, that ring's radius, the outer ring's, and a guest's own. */
const RINGS: readonly (readonly [inner: number, rIn: number, rOut: number, r: number])[] = [
  [0, 0, 0, 0], [1, 0, 0, 0.5], [0, 0, 0.5, 0.42], [0, 0, 0.55, 0.4], [0, 0, 0.6, 0.37], [0, 0, 0.64, 0.33], [1, 0, 0.67, 0.3],
  [1, 0, 0.68, 0.29], [1, 0, 0.71, 0.27], [1, 0, 0.73, 0.25], [2, 0.26, 0.76, 0.225], [3, 0.29, 0.77, 0.22], [3, 0.29, 0.77, 0.215],
];

/** The places of `n` guests in a circle of radius 1, as x, y pairs, and the radius each is drawn with. */
export function guestPlaces(n: number): { at: number[]; r: number } {
  const at: number[] = [];
  if (n >= RINGS.length) {
    // More than the usual room: a sunflower.
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const d = 0.84 * Math.sqrt((i + 0.5) / n);
      at.push(d * Math.cos(a), d * Math.sin(a));
    }
    return { at, r: 0.62 / Math.sqrt(n) };
  }
  const [inner, rIn, rOut, r] = RINGS[n];
  const ring = (k: number, d: number, turn: number): void => {
    for (let i = 0; i < k; i++) { const a = turn + (i * 2 * Math.PI) / k - Math.PI / 2; at.push(d * Math.cos(a), d * Math.sin(a)); }
  };
  ring(inner, rIn, 0);
  ring(n - inner, rOut, inner > 1 ? Math.PI / (n - inner) : 0);
  return { at, r };
}

/** A square window on the dish: its middle and width in tiles, and its side in pixels. */
export interface InnerWindow { cx: number; cy: number; tiles: number; side: number }
export const wholeDish = (world: SoftRoamWorld, side: number): InnerWindow => ({ cx: world.size / 2, cy: world.size / 2, tiles: world.size, side });

/** The short way from a to b on the torus, in tiles. */
function gap(a: number, b: number, size: number): number {
  const d = (((b - a) % size) + size) % size;
  return d > size / 2 ? d - size : d;
}

/** Each guest of cell c with its place about the host's centre and its radius, in tiles. */
function eachGuest(world: SoftRoamWorld, c: number, then: (g: number, dx: number, dy: number, r: number) => void): void {
  const { at, r } = guestPlaces(world.guestN[c]);
  const room = HOST_R - RIM - CLEAR;
  let i = 0;
  for (let g = world.gHead[c]; g >= 0; g = world.gNext[g], i++) then(g, at[2 * i] * room, at[2 * i + 1] * room, r * room);
}

/** A disc with soft edges, in pixels, laid over what is there. */
function disc(out: Uint8ClampedArray | Uint8Array, side: number, x: number, y: number, r: number, [cr, cg, cb]: Rgb): void {
  const x0 = Math.max(0, Math.floor(x - r - 1)), x1 = Math.min(side - 1, Math.ceil(x + r + 1));
  const y0 = Math.max(0, Math.floor(y - r - 1)), y1 = Math.min(side - 1, Math.ceil(y + r + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const a = Math.min(1, r + 0.5 - Math.hypot(px + 0.5 - x, py + 0.5 - y));
      if (a <= 0) continue;
      const p = (py * side + px) * 4;
      out[p] += (cr - out[p]) * a;
      out[p + 1] += (cg - out[p + 1]) * a;
      out[p + 2] += (cb - out[p + 2]) * a;
    }
  }
}

/** A band of half width `r` from one point to another, in pixels. */
function band(out: Uint8ClampedArray | Uint8Array, side: number, ax: number, ay: number, bx: number, by: number, r: number, [cr, cg, cb]: Rgb): void {
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r - 1)), x1 = Math.min(side - 1, Math.ceil(Math.max(ax, bx) + r + 1));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r - 1)), y1 = Math.min(side - 1, Math.ceil(Math.max(ay, by) + r + 1));
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy || 1;
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const t = Math.min(1, Math.max(0, ((px + 0.5 - ax) * dx + (py + 0.5 - ay) * dy) / len));
      const a = Math.min(1, r + 0.5 - Math.hypot(px + 0.5 - ax - t * dx, py + 0.5 - ay - t * dy));
      if (a <= 0) continue;
      const p = (py * side + px) * 4;
      out[p] += (cr - out[p]) * a;
      out[p + 1] += (cg - out[p + 1]) * a;
      out[p + 2] += (cb - out[p + 2]) * a;
    }
  }
}

/** The colours of a cell: its own, and in a world of forms the one of its middle too. */
type Look = (c: number) => { own: Rgb; mid: Rgb | null };
function lookOf(world: SoftRoamWorld, chains?: ChainWatch): Look {
  if (!world.formsOn) return (c) => ({ own: splitColour(world, c), mid: null });
  const top = world.formN + 1;
  return (c) => { const [a, b] = formsOf(world, c, chains?.ledger); return { own: formColour(a, top), mid: formColour(b, top) }; };
}

/** The ground: dark, lighter where it is day, blue where there is food, or in a world of forms in the colours of what lies there. */
function ground(world: SoftRoamWorld, win: InnerWindow, out: Uint8ClampedArray | Uint8Array): void {
  const s = world.size;
  const { side, tiles } = win;
  const tone = new Float32Array(s * s);
  for (let i = 0; i < tone.length; i++) tone[i] = 1 - Math.exp(-world.food[i] / HAZE);
  // What a full haze adds to the dark, a tile at a time.
  const hue = new Float32Array(s * s * 3);
  for (let i = 0; i < tone.length; i++) {
    if (!world.formsOn) { hue[3 * i] = 14; hue[3 * i + 1] = 30; hue[3 * i + 2] = 62; continue; }
    if (world.food[i] === 0) continue;
    for (let f = 1; f <= world.formN; f++) { const q = world.lying[i * world.formN + f - 1] / world.food[i]; if (q > 0) { const h = formColour(f, world.formN + 1); for (let k = 0; k < 3; k++) hue[3 * i + k] += 0.3 * q * h[k]; } }
  }
  const light = Float32Array.from({ length: s }, (_, tx) => softRoamLight(world.cfg, tx, 0, world.step) / 256);
  // For each pixel along a side: the two tiles it lies between, and how far.
  const lay = (mid: number): { a: Int32Array; b: Int32Array; w: Float32Array } => {
    const a = new Int32Array(side), b = new Int32Array(side), w = new Float32Array(side);
    for (let i = 0; i < side; i++) {
      const t = mid - tiles / 2 + ((i + 0.5) * tiles) / side - 0.5;
      const f = Math.floor(t);
      a[i] = ((f % s) + s) % s;
      b[i] = (a[i] + 1) % s;
      w[i] = t - f;
    }
    return { a, b, w };
  };
  const X = lay(win.cx), Y = lay(win.cy);
  for (let py = 0, p = 0; py < side; py++) {
    const ra = Y.a[py] * s, rb = Y.b[py] * s, wy = Y.w[py];
    for (let px = 0; px < side; px++, p += 4) {
      const xa = X.a[px], xb = X.b[px], wx = X.w[px];
      const top = tone[ra + xa] + (tone[ra + xb] - tone[ra + xa]) * wx;
      const low = tone[rb + xa] + (tone[rb + xb] - tone[rb + xa]) * wx;
      const f = top + (low - top) * wy;
      const l = light[xa] + (light[xb] - light[xa]) * wx;
      const h = 3 * ((wy < 0.5 ? ra : rb) + (wx < 0.5 ? xa : xb));
      out[p] = 13 + hue[h] * f + 17 * l;
      out[p + 1] = 18 + hue[h + 1] * f + 16 * l;
      out[p + 2] = 24 + hue[h + 2] * f + 9 * l;
      out[p + 3] = 255;
    }
  }
}

/** Every outer cell that shows in the window, with the middle of its disc in pixels (more than once when it shows on both sides of a seam); `margin` is how far outside it may lie, in tiles. */
function eachOuter(world: SoftRoamWorld, px: ArrayLike<number>, py: ArrayLike<number>, win: InnerWindow, then: (c: number, x: number, y: number) => void, margin = 0.6): void {
  const s = world.size;
  const k = win.side / win.tiles;
  const reach = win.tiles / 2 + margin;
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c] || world.hostOf[c] >= 0) continue;
    const dx = gap(win.cx, px[c], s), dy = gap(win.cy, py[c], s);
    for (let ox = -s; ox <= s; ox += s) {
      if (Math.abs(dx + ox) > reach) continue;
      for (let oy = -s; oy <= s; oy += s) if (Math.abs(dy + oy) <= reach) then(c, (dx + ox + win.tiles / 2) * k, (dy + oy + win.tiles / 2) * k);
    }
  }
}

/**
 * Paint a window of the dish into `out` (RGBA, `side` squared). `px` and `py` are the drawn places of the cells by slot, in tiles; `grow` is how
 * far each is grown in (0 to 1); `mark` is the serial number (cid) of a cell to ring, 0 for none.
 */
export function paintInner(world: SoftRoamWorld, px: ArrayLike<number>, py: ArrayLike<number>, grow: ArrayLike<number>, win: InnerWindow, out: Uint8ClampedArray | Uint8Array, mark = 0, chains?: ChainWatch): void {
  const { side } = win;
  if (out.length !== side * side * 4) throw new Error('paintInner: wrong buffer size');
  ground(world, win, out);
  const k = side / win.tiles;
  const line = Math.max(1, 0.02 * k);
  const look = lookOf(world, chains);
  const lines = k >= 24; // dark outlines only where there are pixels for them
  // Bonds first: a pale band from each joined cell to its mother, under both.
  eachOuter(world, px, py, win, (c, x, y) => {
    const m = world.mother[c];
    if (m < 0) return;
    const dx = gap(px[c], px[m], world.size) * k, dy = gap(py[c], py[m], world.size) * k;
    band(out, side, x, y, x + dx, y + dy, 0.17 * k + line, INK);
    band(out, side, x, y, x + dx, y + dy, 0.17 * k, BOND);
  }, 2);
  // Cells that hold others are drawn last, so no neighbour hides a guest.
  for (const holds of [false, true]) {
    eachOuter(world, px, py, win, (c, x, y) => {
      if ((world.guestN[c] > 0) !== holds) return;
      const e = outerSize(grow[c]);
      const { own, mid } = look(c);
      const r = (holds ? HOST_R : ALONE_R) * k * e;
      if (mark !== 0 && world.cid[c] === mark) disc(out, side, x, y, r + 2.5 * line + 1, MARK);
      if (lines || mark === world.cid[c]) disc(out, side, x, y, r + line, INK);
      disc(out, side, x, y, r, own);
      if (!holds) {
        if (mid) disc(out, side, x, y, r * 0.55, mid);
        else if (lines) disc(out, side, x, y, r - 0.05 * k, [own[0] * 0.72, own[1] * 0.72, own[2] * 0.72]);
        return;
      }
      if (mid) disc(out, side, x, y, r - Math.max(1.2, RIM * k) * 0.6, mid);
      disc(out, side, x, y, r - Math.max(1.2, RIM * k), PALE);
      eachGuest(world, c, (g, dx, dy, gr) => {
        const gx = x + dx * k * e, gy = y + dy * k * e, w = gr * k * e * guestSize(grow[g]);
        const picked = mark !== 0 && world.cid[g] === mark;
        if (lines) disc(out, side, gx, gy, w, INK);
        if (picked) { disc(out, side, gx, gy, w + 2 * line, INK); disc(out, side, gx, gy, w + 0.8 * line, MARK); disc(out, side, gx, gy, w - 0.4 * line, INK); }
        const l = look(g), gw = lines ? w - (picked ? 1.4 : 1) * line : w;
        disc(out, side, gx, gy, gw, l.own);
        if (l.mid) disc(out, side, gx, gy, gw * 0.55, l.mid);
      });
    });
  }
}

/** How far a cell grown in by `g` (0 to 1) is drawn at full size: an outer cell, and a guest within its host. */
const outerSize = (g: number): number => 0.55 + 0.45 * g;
const guestSize = (g: number): number => 0.6 + 0.4 * g;

/**
 * The slot of the cell drawn at a place (tiles), by the sizes and the order `paintInner` draws in, so what is on top is what is hit; with
 * `guests`, the guest whose disc is there, else the outer cell. Off every disc, the outer cell whose edge is nearest within `slack` tiles, or -1.
 */
export function cellAt(world: SoftRoamWorld, px: ArrayLike<number>, py: ArrayLike<number>, grow: ArrayLike<number>, x: number, y: number, guests: boolean, slack: number): number {
  let on = -1;
  let near = -1;
  let nearD = slack;
  for (const holds of [false, true]) {
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c] || world.hostOf[c] >= 0 || (world.guestN[c] > 0) !== holds) continue;
      const off = Math.hypot(gap(px[c], x, world.size), gap(py[c], y, world.size)) - (holds ? HOST_R : ALONE_R) * outerSize(grow[c]);
      if (off <= 0) on = c;
      else if (off <= nearD) { nearD = off; near = c; }
    }
  }
  if (on < 0) return near;
  if (!guests) return on;
  const e = outerSize(grow[on]);
  const hx = gap(px[on], x, world.size), hy = gap(py[on], y, world.size);
  let hit = on;
  eachGuest(world, on, (g, dx, dy, r) => { if (Math.hypot(hx - dx * e, hy - dy * e) <= r * e * guestSize(grow[g])) hit = g; });
  return hit;
}

/** How many different main jobs the guests of cell c have, or main steps in a world of forms. A guest with none (two jobs tie for most) is mixed, not a kind. */
export function guestKinds(world: SoftRoamWorld, c: number): number {
  const seen = new Set<number>();
  for (let g = world.gHead[c]; g >= 0; g = world.gNext[g]) { const s = world.formsOn ? formsOf(world, g) : null; const m = s ? s[0] * 8 + s[1] : mainJob(world, g); if (m >= 0) seen.add(m); }
  return seen.size;
}

/** The outer cell with most to see in it: most kinds of guest, then most guests, then the oldest. -1 when no cell holds another. */
export function richestCell(world: SoftRoamWorld): number {
  let best = -1;
  let score = 0;
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c] || world.guestN[c] === 0) continue;
    const v = 100 * guestKinds(world, c) + world.guestN[c];
    if (v > score || (v === score && world.cid[c] < world.cid[best])) { score = v; best = c; }
  }
  return best;
}

/** The window of `tiles` with most cells holding two kinds of guest, or where there are none, most guests, or before any cell holds another, most cells. Centred on one of those cells. */
export function richestWindow(world: SoftRoamWorld, px: ArrayLike<number>, py: ArrayLike<number>, tiles: number, side: number): InnerWindow {
  const hosts: { c: number; two: number; n: number }[] = [];
  for (let c = 0; c < world.cap; c++) if (world.alive[c] && world.guestN[c] > 0) hosts.push({ c, two: guestKinds(world, c) > 1 ? 1 : 0, n: world.guestN[c] });
  if (hosts.length === 0) for (let c = 0; c < world.cap; c++) if (world.alive[c]) hosts.push({ c, two: 0, n: 1 });
  let at = wholeDish(world, side);
  let best = -1;
  for (const h of hosts) {
    let v = 0;
    for (const o of hosts) {
      if (Math.abs(gap(px[h.c], px[o.c], world.size)) <= tiles / 2 - 0.5 && Math.abs(gap(py[h.c], py[o.c], world.size)) <= tiles / 2 - 0.5) v += 1000 * o.two + o.n;
    }
    if (v > best) { best = v; at = { ...at, cx: px[h.c], cy: py[h.c] }; }
  }
  return { ...at, tiles };
}

// ------------------------------------------------------------------ descent

/**
 * When each cell was swallowed, and by whom, kept by watching the world after every step: `kin` holds births only, and a cell's own `inSince` is
 * gone once it is dead or out. Call `observe` after each step, from the first.
 */
export class SwallowLog {
  private readonly at: Map<number, { step: number; into: number }[]>;
  private seen = -1;

  /** `entries`: a log kept earlier (keep.ts). */
  constructor(entries: readonly [number, { step: number; into: number }[]][] = []) { this.at = new Map(entries); }
  entries(): [number, { step: number; into: number }[]][] { return [...this.at]; }

  observe(world: SoftRoamWorld): void {
    // Nothing went in since the last look (the swap arm moves cells in without counting them as swallowed, so there every step is read).
    if (world.swallowed === this.seen && world.cfg.armSwap !== true) return;
    this.seen = world.swallowed;
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c] || world.hostOf[c] < 0 || world.inBorn[c]) continue;
      const cid = world.cid[c];
      const spells = this.at.get(cid) ?? [];
      if (spells.length > 0 && spells[spells.length - 1].step === world.inSince[c]) continue;
      // Swallowing comes before division within a step, so a host born in that same step got the guest from its mother, who did the swallowing.
      // (The swap arm puts cells in after division: there the host is the one it names.)
      const h = world.cid[world.hostOf[c]];
      const passed = world.cfg.armSwap !== true && (world.kin.mother[h] ?? 0) !== 0 && world.kin.born[h] === world.inSince[c];
      spells.push({ step: world.inSince[c], into: passed ? world.kin.mother[h] : h });
      this.at.set(cid, spells);
    }
  }

  /** The last time cell `cid` was swallowed at or before `step`, or null. */
  last(cid: number, step: number): { step: number; into: number } | null {
    const spells = this.at.get(cid);
    if (spells) for (let i = spells.length - 1; i >= 0; i--) if (spells[i].step <= step) return spells[i];
    return null;
  }
}

/** `split`: the four jobs' points, or in a world of forms the main step it was born with (from, to, points, 0). */
export interface DescentMark { cid: number; born: number; /** Born inside another cell. */ inside: boolean; split: number[]; colour: Rgb }
export interface Descent {
  /** For a cell that is inside another: births inside since its line last went in, and the free cell that was swallowed then. */
  entry: { generations: number; cid: number; step: number | null; into: number | null } | null;
  /** Generations from the founder to the cell the line went in with (or, for a free cell, to the cell itself), and how many of those cells were born inside another. */
  before: number;
  beforeInside: number;
  founder: number;
  /** Ancestors evenly spaced from the founder to the cell itself, at most `DESCENT_MARKS`. */
  marks: DescentMark[];
}
export const DESCENT_MARKS = 24;

const unpack = (v: number): number[] => [v & 31, (v >>> 5) & 31, (v >>> 10) & 31, (v >>> 15) & 31];

/** `splitColour` for a split on its own, by the same mix. */
export function pointsColour(points: ArrayLike<number>): Rgb {
  const o = [0, 0, 0];
  let s = 0;
  for (let k = 0; k < 4; k++) {
    const q = points[k] ** 2;
    s += q;
    for (let i = 0; i < 3; i++) o[i] += q * JOB_COLOURS[k][i];
  }
  return [Math.round(o[0] / s), Math.round(o[1] / s), Math.round(o[2] / s)];
}

/** The line of cell `cid`, alive or dead, back to its founder. `inside` says whether the cell is (or when it died, was) inside another. */
export function descentOf(world: SoftRoamWorld, log: SwallowLog, cid: number, inside: boolean, now: number): Descent {
  const { mother, born, host, split } = world.kin;
  const line: number[] = [];
  for (let id = cid; id > 0; id = mother[id] ?? 0) line.push(id);
  let entry: Descent['entry'] = null;
  let from = 0;
  if (inside) {
    // Back from daughter to mother until one that was swallowed before she had the daughter (a cell can be born inside, let out and swallowed again).
    let t = now;
    for (;; from++) {
      const went = log.last(line[from], t);
      const bornIn = (host[line[from]] ?? 0) !== 0;
      if (went || !bornIn || from === line.length - 1) { entry = { generations: from, cid: line[from], step: went?.step ?? null, into: went?.into ?? null }; break; }
      t = born[line[from]];
    }
  }
  let beforeInside = 0;
  for (let i = from; i < line.length; i++) if ((host[line[i]] ?? 0) !== 0) beforeInside++;
  const marks: DescentMark[] = [];
  const n = Math.min(DESCENT_MARKS, line.length);
  for (let i = 0; i < n; i++) {
    const id = line[line.length - 1 - (n === 1 ? 0 : Math.round((i * (line.length - 1)) / (n - 1)))];
    const s = unpack(split[id]);
    marks.push({ cid: id, born: born[id], inside: (host[id] ?? 0) !== 0, split: s, colour: world.formsOn ? formColour(s[0], world.formN + 1) : pointsColour(s) });
  }
  return { entry, before: line.length - 1 - from, beforeInside, founder: line[line.length - 1], marks };
}

// ------------------------------------------------------------------ what the page shows

export interface InnerGuestRow { cid: number; colour: Rgb; /** In a world of forms: what it takes up and lets out. */ way: [number, number] | null; split: number[]; born: boolean; since: number; passes: number }
export interface InnerCard {
  cid: number;
  /** The step the cell was last seen alive, when it is dead. */
  gone: number | null;
  colour: Rgb;
  split: number[];
  /** The job with most points, or -1 when two tie (mixed). */
  main: number;
  traits: number[];
  store: number;
  /** The cell it is in, or null when it is free. */
  host: { cid: number; colour: Rgb; way: [number, number] | null; split: number[]; since: number; born: boolean; passes: number } | null;
  guests: InnerGuestRow[];
  descent: Descent;
  /** Cells in the body it is part of; 1 when it is joined to none, or is inside another. */
  joined: number;
  /** The split it carries and does not work by, in a world where cells carry two. */
  other: number[] | null;
  /** What it lives by in a world of forms. */
  forms: FormsCard | null;
}
/** The page's part of a frame: the counts, the picked cell and a close-up of it. */
export interface InnerFrame { census: InnerCensus; /** The chains found, in a world of forms. */ chains: ChainsFrame | null; /** Mixed bodies (makeup in inner.ts). */ mixed: { cells: number; bodies: number }; card: InnerCard | null; /** A cell with guests was asked for and there is none. */ none: boolean; close: { side: number; pixels: Uint8ClampedArray } | null }
/** What a visitor picked: a place in the dish or in the close-up (0 to 1 each way), a cell by its number, a cell with much in it, or one that a chain ends with. */
export type InnerPick = { at: 'dish' | 'close'; x: number; y: number } | { at: 'cell'; cid: number } | { at: 'rich' } | { at: 'chain'; name: string };

export const CLOSE_TILES = 3;
const CLOSE_SIDE = 480;

const four = (a: ArrayLike<number>, c: number): number[] => [a[c * 4], a[c * 4 + 1], a[c * 4 + 2], a[c * 4 + 3]];

/** The picked cell of one world, followed by its number (cid) from frame to frame. */
export class InnerWatch {
  private cid = 0;
  private card: InnerCard | null = null;
  private none = false;
  private cx = 0;
  private cy = 0;

  /** The chains of a world of forms. */
  readonly chains: ChainWatch | null;

  constructor(world: SoftRoamWorld, readonly log = new SwallowLog(), past?: ChainPast, kept?: number) { this.chains = world.formsOn ? new ChainWatch(world, past, kept) : null; }

  /** Call after every step. */
  observe(world: SoftRoamWorld): void {
    this.log.observe(world);
    this.chains?.observe(world);
  }

  private slot(world: SoftRoamWorld): number {
    if (this.cid !== 0) for (let c = 0; c < world.cap; c++) if (world.alive[c] && world.cid[c] === this.cid) return c;
    return -1;
  }

  /** Pick a cell, by the places of the last picture drawn. In the whole dish a guest is a few pixels wide, so there
   *  a click takes the outer cell, also from just beside it; in the close-up it takes the disc under it. A click on bare ground changes nothing. */
  pick(world: SoftRoamWorld, px: ArrayLike<number>, py: ArrayLike<number>, grow: ArrayLike<number>, p: InnerPick): void {
    let c = -1;
    if (p.at === 'rich') {
      c = richestCell(world);
      this.none = c < 0;
    } else if (p.at === 'chain') c = this.chains?.cellIn(world, p.name) ?? -1;
    else if (p.at === 'cell') {
      for (let i = 0; i < world.cap && c < 0; i++) if (world.alive[i] && world.cid[i] === p.cid) c = i;
    } else if (p.at === 'dish') c = cellAt(world, px, py, grow, p.x * world.size, p.y * world.size, false, 1);
    else c = cellAt(world, px, py, grow, this.cx + (p.x - 0.5) * CLOSE_TILES, this.cy + (p.y - 0.5) * CLOSE_TILES, true, 0.03);
    if (c < 0) return;
    this.none = false;
    this.cid = world.cid[c];
    this.card = null;
  }

  get picked(): number { return this.cid; }

  frame(world: SoftRoamWorld, px: ArrayLike<number>, py: ArrayLike<number>, grow: ArrayLike<number>): InnerFrame {
    const census = innerCensus(world);
    const made = makeup(world);
    const mixed = { cells: made.mixed, bodies: made.mixedBodies };
    const chains = this.chains?.frame(world) ?? null;
    const ledger = this.chains?.ledger;
    const colour = lookOf(world, this.chains ?? undefined);
    const way = (c: number): [number, number] | null => (ledger ? formsOf(world, c, ledger) : null);
    if (this.cid === 0) return { census, chains, mixed, card: null, none: this.none, close: null };
    const c = this.slot(world);
    if (c >= 0) {
      const h = world.hostOf[c];
      const at = h >= 0 ? h : c;
      this.cx = px[at];
      this.cy = py[at];
      const guests: InnerGuestRow[] = [];
      for (let g = world.gHead[c]; g >= 0; g = world.gNext[g]) guests.push({ cid: world.cid[g], colour: colour(g).own, way: way(g), split: four(world.job, g), born: world.inBorn[g] === 1, since: world.inSince[g], passes: world.passes[g] });
      this.card = {
        cid: this.cid, gone: null, colour: colour(c).own, split: four(world.job, c), main: mainJob(world, c), traits: four(world.trait, c), store: world.store[c],
        host: h < 0 ? null : { cid: world.cid[h], colour: colour(h).own, way: way(h), split: four(world.job, h), since: world.inSince[c], born: world.inBorn[c] === 1, passes: world.passes[c] },
        guests, descent: descentOf(world, this.log, this.cid, h >= 0, world.step), joined: h >= 0 ? 1 : world.bodySize[world.body[c]],
        other: world.rolesOn ? four(world.twoSplits, c * 2 + 1 - world.role[c]) : null,
        forms: ledger ? formsCard(world, c, ledger) : null,
      };
    } else if (this.card && this.card.gone === null) this.card = { ...this.card, gone: world.step };
    const pixels = new Uint8ClampedArray(CLOSE_SIDE * CLOSE_SIDE * 4);
    paintInner(world, px, py, grow, { cx: this.cx, cy: this.cy, tiles: CLOSE_TILES, side: CLOSE_SIDE }, pixels, this.cid, this.chains ?? undefined);
    return { census, chains, mixed, card: this.card, none: false, close: { side: CLOSE_SIDE, pixels } };
  }
}

/** The points of a split as words, most first: "9 feed, 4 swim, 3 light". */
export function splitWords(split: readonly number[]): string {
  return split.map((v, k) => ({ v, k })).filter((o) => o.v > 0).sort((a, b) => b.v - a.v || a.k - b.k).map((o) => `${o.v} ${JOBS[o.k]}`).join(', ');
}
