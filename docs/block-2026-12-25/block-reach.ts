/**
 * Blocked tile probe (2026-12-25), 2D Soft Roam: reach, with no ecology. Exploratory; no kernel code here. Adapted from docs/dup-2026-12-25/dup-reach.ts.
 * What can a changed blocked mode make a body do when something is in its way?
 *
 *   node docs/block-2026-12-25/block-reach.ts fixture                       the waiting founder of each plan in each layout: reach-fixture.png, and the stillness numbers
 *   node docs/block-2026-12-25/block-reach.ts run <herd|grove|pack> [n=300] grow the founder, all 240 single blocked-mode changes, n random double changes and n wholly random tables in every layout: reach-run-<plan>.json
 *   node docs/block-2026-12-25/block-reach.ts combo <herd|grove|pack> [n=300]  n random point errors of the plan, each grown waiting and with a wholly random blocked table (layouts ahead, block): reach-combo-<plan>.json
 *   node docs/block-2026-12-25/block-reach.ts report                        sheets reach-<plan>-<layout>.png and reach-<plan>-<layout>-combo.png (+ .txt), reach-tables.md, reach-results.json
 *   node docs/block-2026-12-25/block-reach.ts strip <plan> <layout> <pair>     one combo pair's plan in all six layouts, waiting and with its table: reach-strip-<plan>-<layout>-<pair>.png
 *   node docs/block-2026-12-25/block-reach.ts picks <plan>:<layout>:<tile> | <plan>:<layout>:combo:<pair> ...   reach-picks.png and reach-picks.txt (numbers as in the sheet captions)
 *
 * The world: the `bodies` start's config with `planBlock: 'on'`, made still and lone as in dup-reach (no food, patches, leaks, move cost, wear, winter
 * cost, gene or plan errors, turning; a founder that neither chases nor drives; no releaseGap, releaseMin 8 stays), and with `seal: 0`: a sealed new
 * body thrusts straight ahead for `seal` (200) steps whatever its genes, which carried dup-reach's lone bodies about 22 tiles while they grew; here
 * that would ram the body into the obstacle, so the seal is off and nothing in the world thrusts at all.
 * The obstacle: there are no walls, so it is made of cells, each a one-cell body of its own with a plan whose 16 modes all rest, the same sitter
 * genes, family 2, founded on lattice places a whole tile apart. The tool keeps each at one birth store after every step (it cannot divide, never
 * starves, and what a mouth takes from it is put back). The test founder cell is founded after them at the world's middle, facing +x, and after
 * every step every cell of its body is topped up to 4 birth stores and every released daughter is emptied (she dies the next step, before the
 * division stage). Nothing pins anything: every run records how far any obstacle cell and the founder cell moved from where they were put.
 * The changes: a single is one mode's blocked mode moved to one of the other 15 (all 240); a double is two different modes each moved so (drawn);
 * a "full" table has every one of the 16 blocked modes drawn evenly from 0..15, an upper bound on what the table alone can do with this plan.
 * A body is full-grown when its size has not changed for WAIT steps; SIZE_CAP cells or STEP_CAP steps is "runaway", recorded as it stood.
 *
 * Layouts (tiles from the founder cell, +x the way it faces, +y down; the three founder bodies fill x 0..4, y -2..2 when nothing is in the way):
 *   none    no obstacle
 *   ahead   a wall of 3 across the body's front: (3, -1..1)
 *   wide    a wall of 7, wider than the body: (3, -3..3)
 *   side    a wall of 3 along one side: (1..3, 1)
 *   block   one cell in the middle of where the body would be: (2, 0)
 *   gap     a wall of 6 with one tile open on the body's midline: (2, -3..-1) and (2, 1..3)
 *
 * "Behind the obstacle" for a cell of the test body: the straight line from the founder cell's centre to the cell's centre passes within half a
 * tile of an obstacle cell's centre (the obstacle is in the line of sight). "Touched": obstacle cells with a test cell within 1.5 tiles.
 * Node 22.18+ (runs TypeScript directly). Everything is deterministic.
 */
import { deflateSync, crc32 } from 'node:zlib';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIG_PLANS, softRoamConfig } from '../../apps/lab/src/softroam/view.ts';
import { PLAN_REST, planEntry, SOFT_U, type SoftRoamConfig, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const PLANS = ['herd', 'grove', 'pack'] as const;
type PlanName = (typeof PLANS)[number];
const SIZE_CAP = 80;
const STEP_CAP = 600;
const WAIT = 60;
const WORLD = 128;
const SITTER = [0, 0, -512, 0, 0];
const KIND_NAMES = ['plain', 'shell', 'mouth', 'leaf'];
const ACT_NAMES = ['keep front', 'keep right', 'keep back', 'keep left', 'release front', 'release right', 'release back', 'release left', 'rest'];
const IDENT = Array.from({ length: 16 }, (_, m) => m);
const REST_PLAN = new Array<number>(16).fill(planEntry(PLAN_REST, 0, 0, 0, 0));

const line = (x0: number, y0: number, x1: number, y1: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([x, y]);
  return out;
};
const LAYOUTS: Record<string, { cells: [number, number][]; text: string }> = {
  none: { cells: [], text: 'no obstacle' },
  ahead: { cells: line(3, -1, 3, 1), text: 'a wall of 3 across the front, at (3, -1..1)' },
  wide: { cells: line(3, -3, 3, 3), text: 'a wall of 7 across the front, wider than the body, at (3, -3..3)' },
  side: { cells: line(1, 1, 3, 1), text: 'a wall of 3 along one side, at (1..3, 1)' },
  block: { cells: [[2, 0]], text: 'one cell in the middle of where the body would be, at (2, 0)' },
  gap: { cells: [...line(2, -3, 2, -1), ...line(2, 1, 2, 3)], text: 'a wall of 6 with one tile open on the midline, at (2, -3..-1) and (2, 1..3)' },
};
const LAYOUT_NAMES = Object.keys(LAYOUTS);

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}
const parts = (e: number): number[] => [e & 15, (e >>> 4) & 15, (e >>> 8) & 15, (e >>> 12) & 3, e >>> 14];

// ------------------------------------------------------------------ growing

/** Places are [x, y, kind] in eighths of a tile from where the founder cell was put (real positions, not lattice places). */
type Place = [number, number, number];
interface Grown { places: Place[]; cells: number; steps: number; cap: '' | 'size' | 'steps'; releases: number; obsDrift: number; founderDrift: number; offLattice: number; obsAlive: number }

function still(seed: number): SoftRoamConfig {
  return {
    ...softRoamConfig({ start: 'bodies', seed }),
    size: WORLD, matter: 400_000, maxCells: 512, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveCost: 0,
    life: undefined, turnMax: 0, foodSpread: 0, winterCost: undefined, releaseGap: undefined, seal: 0, planBlock: 'on',
  };
}

function grow(plan: number[], blocked: number[] | undefined, layout: string, seed = 1, noKey = false): Grown {
  const cfg = still(seed);
  if (noKey) delete cfg.planBlock;
  const w = new SoftRoamWorld(cfg);
  const full = 4 * cfg.birthStore;
  const C = (WORLD / 2) * SOFT_U + 512;
  const rest = w.addPlan(REST_PLAN);
  const obs: number[] = [];
  for (const [ox, oy] of LAYOUTS[layout].cells) {
    const o = w.found(C + ox * SOFT_U, C + oy * SOFT_U, SITTER, 2, cfg.birthStore, rest);
    if (o < 0) throw new Error('could not found an obstacle cell');
    obs.push(o);
  }
  const isObs = new Uint8Array(w.cap);
  for (const o of obs) isObs[o] = 1;
  const a = w.found(C, C, SITTER, 1, full, noKey ? w.addPlan(plan) : w.addPlan(plan, 0, blocked ?? IDENT));
  if (a < 0) throw new Error('could not found');
  w.orient[a] = 0;
  w.heading[a] = 0;
  let size = 1;
  let quiet = 0;
  let cap: Grown['cap'] = 'steps';
  while (w.step < STEP_CAP) {
    w.stepOnce();
    if (!w.alive[a]) throw new Error('the founder cell died');
    const l = w.body[a];
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      if (isObs[c]) { w.reservoir -= cfg.birthStore - w.store[c]; w.store[c] = cfg.birthStore; }
      else if (w.body[c] !== l) { w.reservoir += w.store[c]; w.store[c] = 0; }
      else if (w.store[c] < full) { w.reservoir -= full - w.store[c]; w.store[c] = full; }
    }
    const n = w.bodySize[l];
    quiet = n === size ? quiet + 1 : 0;
    size = n;
    if (size >= SIZE_CAP) { cap = 'size'; break; }
    if (quiet >= WAIT) { cap = ''; break; }
  }
  const census = w.census();
  if (census.residual !== 0) throw new Error(`residual ${census.residual}`);
  const places: Place[] = [];
  const l = w.body[a];
  let offLattice = 0;
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.body[c] === l) {
    places.push([Math.round((w.x[c] - C) / 128), Math.round((w.y[c] - C) / 128), w.kind[c]]);
    offLattice = Math.max(offLattice, Math.abs(w.x[c] - w.x[a] - (w.gx[c] - w.gx[a]) * SOFT_U), Math.abs(w.y[c] - w.y[a] - (w.gy[c] - w.gy[a]) * SOFT_U));
  }
  places.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  let obsDrift = 0;
  let obsAlive = 0;
  obs.forEach((o, i) => {
    if (!w.alive[o] || !isObs[o]) return;
    obsAlive++;
    const [ox, oy] = LAYOUTS[layout].cells[i];
    obsDrift = Math.max(obsDrift, Math.abs(w.x[o] - C - ox * SOFT_U), Math.abs(w.y[o] - C - oy * SOFT_U));
  });
  return { places, cells: places.length, steps: w.step, cap, releases: census.releases, obsDrift, founderDrift: Math.max(Math.abs(w.x[a] - C), Math.abs(w.y[a] - C)), offLattice, obsAlive };
}

/** What growth can read: the modes reachable from mode 0 by daughter's mode, next mode and blocked mode, each cut to the fields its act uses. */
function growthKey(plan: number[], blk: number[]): string {
  const seen = new Array<string>(16).fill('');
  const todo = [0];
  while (todo.length) {
    const m = todo.pop()!;
    if (seen[m]) continue;
    const [act, child, next, kind] = parts(plan[m]);
    if (act === PLAN_REST) { seen[m] = 'r'; continue; }
    if (act < 4) { seen[m] = `${act}.${child}.${next}.${kind}.${blk[m]}`; todo.push(child, next, blk[m]); }
    else { seen[m] = `${act}.${next}.${kind}.${blk[m]}`; todo.push(next, blk[m]); }
  }
  return seen.join('|');
}

// ------------------------------------------------------------------ run

interface Mutant { ch: [number, number][]; r: number }
interface LayoutRun { founder: number; noKeyEqual: boolean; singles: Mutant[]; doubles: Mutant[]; fulls: Mutant[] }
interface RunFile { plan: PlanName; base: number[]; n: number; wallSeconds: number; grownWorlds: number; results: Grown[]; layouts: Record<string, LayoutRun> }

function run(name: PlanName, n: number): void {
  const t0 = Date.now();
  const base = [...BIG_PLANS[name]];
  const results: Grown[] = [];
  const layouts: Record<string, LayoutRun> = {};
  const pi = PLANS.indexOf(name);
  // The same mutants in every layout.
  const singles: [number, number][][] = [];
  for (let m = 0; m < 16; m++) for (let t = 0; t < 16; t++) if (t !== m) singles.push([[m, t]]);
  const r = rng(7000 + pi);
  const doubles: [number, number][][] = [];
  for (let i = 0; i < n; i++) {
    const m1 = r() % 16;
    const m2 = (m1 + 1 + (r() % 15)) & 15;
    doubles.push([[m1, (m1 + 1 + (r() % 15)) & 15], [m2, (m2 + 1 + (r() % 15)) & 15]]);
  }
  const fulls: [number, number][][] = [];
  for (let i = 0; i < n; i++) {
    const ch: [number, number][] = [];
    for (let m = 0; m < 16; m++) { const t = r() % 16; if (t !== m) ch.push([m, t]); }
    fulls.push(ch);
  }
  for (const layout of LAYOUT_NAMES) {
    const byKey = new Map<string, number>();
    const grown = (ch: [number, number][]): number => {
      const blk = [...IDENT];
      for (const [m, t] of ch) blk[m] = t;
      const k = growthKey(base, blk);
      let i = byKey.get(k);
      if (i === undefined) { i = results.length; results.push(grow(base, blk, layout)); byKey.set(k, i); }
      return i;
    };
    const founder = grown([]);
    const nk = grow(base, undefined, layout, 1, true);
    layouts[layout] = {
      founder, noKeyEqual: JSON.stringify(nk.places) === JSON.stringify(results[founder].places),
      singles: singles.map((ch) => ({ ch, r: grown(ch) })), doubles: doubles.map((ch) => ({ ch, r: grown(ch) })), fulls: fulls.map((ch) => ({ ch, r: grown(ch) })),
    };
    console.log(`${name} ${layout}: founder ${results[founder].cells} cells; ${results.length} worlds grown so far, ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  const out: RunFile = { plan: name, base, n, wallSeconds: Math.round((Date.now() - t0) / 1000), grownWorlds: results.length, results, layouts };
  writeFileSync(join(HERE, `reach-run-${name}.json`), JSON.stringify(out));
  console.log(`${name}: ${results.length} worlds grown in ${out.wallSeconds}s`);
}

// ------------------------------------------------------------------ measures

const posKey = (places: Place[], kinds = false): string => places.map(([x, y, k]) => `${x},${y}${kinds ? ',' + k : ''}`).join(';');
function behind(places: Place[], layout: string): number {
  const obs = LAYOUTS[layout].cells;
  let n = 0;
  for (const [x8, y8] of places) {
    const x = x8 / 8, y = y8 / 8;
    const len2 = x * x + y * y;
    if (len2 === 0) continue;
    for (const [ox, oy] of obs) {
      const t = Math.max(0, Math.min(1, (ox * x + oy * y) / len2));
      if (Math.hypot(ox - t * x, oy - t * y) < 0.5) { n++; break; }
    }
  }
  return n;
}
function touched(places: Place[], layout: string): number {
  return LAYOUTS[layout].cells.filter(([ox, oy]) => places.some(([x, y]) => Math.hypot(x / 8 - ox, y / 8 - oy) < 1.5)).length;
}
/** Test cells at places the other body does not hold. */
function newPlaces(places: Place[], than: Place[]): number {
  const s = new Set(than.map(([x, y]) => `${x},${y}`));
  return places.filter(([x, y]) => !s.has(`${x},${y}`)).length;
}

// ------------------------------------------------------------------ PNG (as docs/dup-2026-12-25/dup-reach.ts)

function png(w: number, h: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
class Canvas {
  readonly px: Uint8Array;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; this.px = new Uint8Array(w * h * 4).fill(255); }
  rect(x: number, y: number, w: number, h: number, c: readonly number[]): void {
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) {
        const o = (j * this.w + i) * 4;
        this.px[o] = c[0]; this.px[o + 1] = c[1]; this.px[o + 2] = c[2]; this.px[o + 3] = 255;
      }
  }
  frame(x: number, y: number, w: number, h: number, t: number, c: readonly number[]): void {
    this.rect(x, y, w, t, c); this.rect(x, y + h - t, w, t, c); this.rect(x, y, t, h, c); this.rect(x + w - t, y, t, h, c);
  }
  text(s: string, x: number, y: number, k = 2, c: readonly number[] = [0, 0, 0]): void {
    for (const ch of s) {
      const g = FONT[ch];
      if (g) for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r][q] === '#') this.rect(x + q * k, y + r * k, k, k, c);
      x += 4 * k;
    }
  }
}
const FONT: Record<string, string[]> = {
  '0': ['###', '# #', '# #', '# #', '###'], '1': [' # ', '## ', ' # ', ' # ', '###'], '2': ['###', '  #', '###', '#  ', '###'], '3': ['###', '  #', '###', '  #', '###'],
  '4': ['# #', '# #', '###', '  #', '  #'], '5': ['###', '#  ', '###', '  #', '###'], '6': ['###', '#  ', '###', '# #', '###'], '7': ['###', '  #', '  #', ' # ', ' # '],
  '8': ['###', '# #', '###', '# #', '###'], '9': ['###', '# #', '###', '  #', '###'], N: ['# #', '###', '###', '###', '# #'], C: ['###', '#  ', '#  ', '#  ', '###'],
  T: ['###', ' # ', ' # ', ' # ', ' # '], F: ['###', '#  ', '## ', '#  ', '#  '], D: ['## ', '# #', '# #', '# #', '## '], B: ['## ', '# #', '## ', '# #', '## '], '=': ['   ', '###', '   ', '###', '   '], ' ': ['   ', '   ', '   ', '   ', '   '],
};
/** Plain grey, shell black, mouth red, leaf green; the obstacle purple. */
const KIND_RGB = [[150, 150, 158], [20, 20, 24], [222, 60, 44], [70, 176, 84]];
const OBS_RGB = [150, 70, 205];
const TILE = 136;

/** One tile: the obstacle and the body at their real places, in a window that always holds x -2..7, y -4..4 and grows to hold a bigger body. */
function drawBody(cv: Canvas, x0: number, y0: number, places: Place[], layout: string, label: string, sub: string, mark: 'founder' | 'runaway' | ''): void {
  let mx = -2, my = -4, Mx = 7, My = 4;
  for (const [x, y] of places) (mx = Math.min(mx, Math.floor(x / 8))), (my = Math.min(my, Math.floor(y / 8))), (Mx = Math.max(Mx, Math.ceil(x / 8))), (My = Math.max(My, Math.ceil(y / 8)));
  const ext = Math.max(Mx - mx + 1, My - my + 1);
  const s = Math.max(1, Math.min(10, Math.floor((TILE - 34) / ext)));
  const ox = x0 + ((TILE - (Mx - mx + 1) * s) >> 1);
  const oy = y0 + 15 + ((TILE - 30 - (My - my + 1) * s) >> 1);
  cv.frame(x0, y0, TILE - 2, TILE - 2, mark ? 2 : 1, mark === 'founder' ? [40, 90, 230] : mark === 'runaway' ? [230, 120, 20] : [222, 222, 222]);
  const d = s > 2 ? s - 1 : s;
  for (const [x, y] of LAYOUTS[layout].cells) cv.rect(ox + (x - mx) * s, oy + (y - my) * s, d, d, OBS_RGB);
  for (const [x, y, k] of places) {
    const px = ox + Math.round((x / 8 - mx) * s), py = oy + Math.round((y / 8 - my) * s);
    cv.rect(px, py, d, d, KIND_RGB[k]);
    // The founder cell: a white dot.
    if (x === 0 && y === 0 && s >= 5) cv.rect(px + ((s - 1) >> 1) - 1, py + ((s - 1) >> 1) - 1, 2, 2, [255, 255, 255]);
  }
  cv.text(label, x0 + 4, y0 + 4, 2);
  cv.text(sub, x0 + 4, y0 + TILE - 15, 2, [110, 110, 110]);
}

// ------------------------------------------------------------------ report

interface Tile { places: Place[]; singles: number; doubles: number; fulls: number; cells: number; cap: string; behind: number; touched: number; fresh: number; kindVariants: number; examples: Mutant[] }

function tilesOf(f: RunFile, layout: string): { tiles: Tile[]; founderTile: Tile } {
  const L = f.layouts[layout];
  const fr = f.results[L.founder];
  const fk = posKey(fr.places);
  const by = new Map<string, { s: Mutant[]; d: Mutant[]; f: Mutant[] }>();
  const add = (m: Mutant, which: 's' | 'd' | 'f') => {
    const k = posKey(f.results[m.r].places) + (f.results[m.r].cap ? '!' : '');
    if (!by.has(k)) by.set(k, { s: [], d: [], f: [] });
    by.get(k)![which].push(m);
  };
  for (const m of L.singles) add(m, 's');
  for (const m of L.doubles) add(m, 'd');
  for (const m of L.fulls) add(m, 'f');
  const mk = (g: Grown, s: Mutant[], d: Mutant[], fl: Mutant[], kv: number): Tile => ({
    places: g.places, singles: s.length, doubles: d.length, fulls: fl.length, cells: g.cells, cap: g.cap, behind: behind(g.places, layout), touched: touched(g.places, layout), fresh: newPlaces(g.places, fr.places), kindVariants: kv, examples: [...s, ...d, ...fl],
  });
  const tiles: Tile[] = [];
  let founderTile = mk(fr, [], [], [], 1);
  for (const [k, { s, d, f: fl }] of by) {
    const kv = new Map<string, number>();
    for (const m of [...s, ...d, ...fl]) { const kk = posKey(f.results[m.r].places, true); kv.set(kk, (kv.get(kk) ?? 0) + 1); }
    const top = [...s, ...d, ...fl].find((m) => posKey(f.results[m.r].places, true) === [...kv.entries()].sort((a, b) => b[1] - a[1])[0][0])!;
    const t = mk(f.results[top.r], s, d, fl, kv.size);
    if (k === fk) founderTile = { ...t, places: fr.places };
    else tiles.push(t);
  }
  tiles.sort((a, b) => b.singles - a.singles || b.doubles - a.doubles || b.fulls - a.fulls || a.cells - b.cells || (posKey(a.places) < posKey(b.places) ? -1 : 1));
  return { tiles, founderTile };
}

const entryText = (e: number): string => { const [a, c, n, k] = parts(e); return a === PLAN_REST ? 'rest' : a < 4 ? `${ACT_NAMES[a]}, a ${KIND_NAMES[k]} daughter in mode ${c}, then mode ${n}` : `${ACT_NAMES[a]} (${KIND_NAMES[k]}), then mode ${n}`; };
const changeText = (base: number[], ch: [number, number][]): string => ch.length > 2 ? `blocked modes changed: ${ch.map(([m, t]) => `${m}->${t}`).join(' ')}` : ch.map(([m, t]) => `mode ${m} [${entryText(base[m])}] when blocked goes to mode ${t} [${entryText(base[t])}]`).join(' + ');

function sheet(f: RunFile, layout: string): { png: Buffer; caption: string; shown: number; distinct: number } {
  const { tiles, founderTile } = tilesOf(f, layout);
  const L = f.layouts[layout];
  const shown = tiles.slice(0, 59);
  const COLS = Math.max(4, Math.min(10, shown.length + 1));
  const rows = Math.ceil((shown.length + 1) / COLS);
  const cv = new Canvas(COLS * TILE + 2, rows * TILE + 2);
  const cap = [`Blocked tile reach sheet: founder plan ${f.plan}, layout ${layout} (${LAYOUTS[layout].text}); ${L.singles.length} single and ${L.doubles.length} random double blocked-mode changes, and ${L.fulls.length} wholly random blocked tables.`,
    `Tile 0 (blue frame): the founder plan with the identity table (it waits). Then the ${shown.length} commonest of the ${tiles.length} other distinct outcomes (real positions; +x, the way the founder faces, to the right, +y down), by how many single changes gave each, then how many doubles, then how many random tables.`,
    `In a tile: top, N = single changes and D = double changes that gave it; bottom, F = wholly random tables that gave it, C = cells of the test body, B = how many of them are behind the obstacle as seen from the founder cell. Purple: the obstacle's cells. Grey plain, black shell, red mouth, green leaf; a white dot is the founder cell. Orange frame: runaway (size cap ${SIZE_CAP} or step cap ${STEP_CAP}), drawn as it stood.`, ''];
  [founderTile, ...shown].forEach((t, i) => {
    drawBody(cv, 1 + (i % COLS) * TILE, 1 + Math.floor(i / COLS) * TILE, t.places, layout, `N=${t.singles} D=${t.doubles}`, `F=${t.fulls} C=${t.cells} B=${t.behind}`, i === 0 ? 'founder' : t.cap ? 'runaway' : '');
    cap.push(`tile ${i}: N=${t.singles} D=${t.doubles} F=${t.fulls}, ${t.cells} cells${t.cap ? `, runaway (${t.cap} cap)` : ''}, ${t.behind} behind the obstacle, touches ${t.touched} of its ${LAYOUTS[layout].cells.length} cells, ${t.fresh} cells at places the waiting founder does not hold${i === 0 ? ' (the waiting founder)' : ''}`);
    if (i > 0) for (const m of t.examples.slice(0, 3)) cap.push(`    ${changeText(f.base, m.ch)}`);
    if (i > 0 && t.examples.length > 3) cap.push(`    ... and ${t.examples.length - 3} more`);
  });
  return { png: png(cv.w, cv.h, cv.px), caption: cap.join('\n') + '\n', shown: shown.length, distinct: tiles.length };
}

const load = (): RunFile[] => PLANS.filter((p) => existsSync(join(HERE, `reach-run-${p}.json`))).map((p) => JSON.parse(readFileSync(join(HERE, `reach-run-${p}.json`), 'utf8')) as RunFile);

function report(): void {
  const runs = load();
  const T: string[] = [];
  const json: any = { note: 'Blocked tile probe 2026-12-25, reach (no ecology); see REACH-RESULTS.md. Places are [x, y, kind] in eighths of a tile from where the founder cell was put (real positions); kinds 0 plain, 1 shell, 2 mouth, 3 leaf. A change is [mode, blocked mode].', sizeCap: SIZE_CAP, stepCap: STEP_CAP, wait: WAIT, layouts: LAYOUTS, plans: {} };
  T.push('| plan | layout | waiting founder: cells (behind) | changes | same as waiting founder | distinct other outcomes | more cells than waiting founder | fewer | runaway | cells at new places | more cells behind the obstacle than the founder (most) | cells: min / median / max | differs with no obstacle |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  let maxObs = 0, maxFounder = 0, maxOff = 0, deadObs = 0, worlds = 0, noKeyBad = 0;
  for (const f of runs) {
    const pj: any = { base: f.base, doublesPerLayout: f.n, randomTablesPerLayout: f.n, worldsGrown: f.grownWorlds, wallSeconds: f.wallSeconds, layouts: {} };
    json.plans[f.plan] = pj;
    for (const g of f.results) { maxObs = Math.max(maxObs, g.obsDrift); maxFounder = Math.max(maxFounder, g.founderDrift); maxOff = Math.max(maxOff, g.offLattice); worlds++; }
    const none = f.layouts.none;
    const noneKey = posKey(f.results[none.founder].places, true);
    for (const layout of LAYOUT_NAMES) {
      const L = f.layouts[layout];
      if (!L.noKeyEqual) noKeyBad++;
      const fr = f.results[L.founder];
      if (fr.obsAlive !== LAYOUTS[layout].cells.length) deadObs++;
      const fk = posKey(fr.places);
      const fb = behind(fr.places, layout);
      const lj: any = { obstacle: LAYOUTS[layout].cells, founder: { ...fr, behind: fb, touched: touched(fr.places, layout) }, founderEqualsRunWithoutTheKey: L.noKeyEqual, sheet: `reach-${f.plan}-${layout}.png` };
      pj.layouts[layout] = lj;
      for (const [which, list, other] of [['single', L.singles, none.singles], ['double', L.doubles, none.doubles], ['full', L.fulls, none.fulls]] as const) {
        const n = list.length;
        let same = 0, more = 0, fewer = 0, runaway = 0, fresh = 0, wrap = 0, mostBehind = 0, selfDiff = 0;
        const ex = new Set<string>();
        const sizes: number[] = [];
        list.forEach((m, i) => {
          const r = f.results[m.r];
          if (r.obsAlive !== LAYOUTS[layout].cells.length) deadObs++;
          const k = posKey(r.places) + (r.cap ? '!' : '');
          if (k === fk) same++; else ex.add(k);
          if (r.cells > fr.cells) more++;
          if (r.cells < fr.cells) fewer++;
          if (r.cap) runaway++;
          if (newPlaces(r.places, fr.places) > 0) fresh++;
          const b = behind(r.places, layout);
          if (b > fb) wrap++;
          mostBehind = Math.max(mostBehind, b);
          sizes.push(r.cells);
          if (posKey(f.results[other[i].r].places, true) !== noneKey) selfDiff++;
        });
        sizes.sort((a, b) => a - b);
        T.push(`| ${f.plan} | ${layout} | ${fr.cells} (${fb}) | ${n} ${which} | ${same} | ${ex.size} | ${more} | ${fewer} | ${runaway} | ${fresh} | ${wrap} (${mostBehind}) | ${sizes[0]} / ${sizes[n >> 1]} / ${sizes[n - 1]} | ${selfDiff} |`);
        lj[which] = { changes: n, sameAsWaitingFounder: same, distinctOtherOutcomes: ex.size, moreCells: more, fewerCells: fewer, runaway, withCellsAtNewPlaces: fresh, moreBehindThanFounder: wrap, mostBehind, cellsMin: sizes[0], cellsMedian: sizes[n >> 1], cellsMax: sizes[n - 1], differWithNoObstacle: selfDiff };
      }
      const s = sheet(f, layout);
      writeFileSync(join(HERE, `reach-${f.plan}-${layout}.png`), s.png);
      writeFileSync(join(HERE, `reach-${f.plan}-${layout}.txt`), s.caption);
      const { tiles, founderTile } = tilesOf(f, layout);
      lj.distinctOtherOutcomes = tiles.length;
      lj.outcomes = [founderTile, ...tiles.slice(0, 59)].map((t, i) => ({ tile: i, singles: t.singles, doubles: t.doubles, fulls: t.fulls, cells: t.cells, cap: t.cap, behind: t.behind, touched: t.touched, cellsAtNewPlaces: t.fresh, places: t.places, changes: t.examples.slice(0, 20).map((m) => m.ch) }));
    }
  }
  json.stillness = { worlds, maxObstacleDriftUnits: maxObs, maxFounderCellDriftUnits: maxFounder, maxOffLatticeUnits: maxOff, runsWithAnObstacleCellDead: deadObs, layoutsWhereIdentityTableDiffersFromNoKey: noKeyBad };
  T.push('', `Stillness over all ${worlds} grown worlds: an obstacle cell moved at most ${maxObs} units (1024 a tile), the founder cell at most ${maxFounder}, a test cell was at most ${maxOff} units from its lattice place; runs with an obstacle cell dead: ${deadObs}; plan-and-layout pairs where the identity table grew a different body than the same world without the key: ${noKeyBad}.`);
  T.push('', ...comboReport(json));
  writeFileSync(join(HERE, 'reach-tables.md'), T.join('\n') + '\n');
  writeFileSync(join(HERE, 'reach-results.json'), JSON.stringify(json));
  console.log(T.join('\n'));
}

// ------------------------------------------------------------------ combo: a blocked table together with one ordinary point error

const FIELDS = ['act', 'daughter mode', 'next mode', 'kind'];
/** A point error as copyPlan makes it with kinds and leaves on and toughness off (from dup-reach). Always changes the entry. */
function pointError(plan: number[], r: () => number): string {
  const m = r() % 16;
  const field = r() % 4;
  const h = r();
  const [act0, child0, next0, kind0, tough0] = parts(plan[m]);
  let v: number;
  if (field === 0) plan[m] = planEntry((v = (act0 + 1 + (h % PLAN_REST)) % (PLAN_REST + 1)), child0, next0, kind0, tough0);
  else if (field === 1) plan[m] = planEntry(act0, (v = (child0 + 1 + (h % 15)) & 15), next0, kind0, tough0);
  else if (field === 2) plan[m] = planEntry(act0, child0, (v = (next0 + 1 + (h % 15)) & 15), kind0, tough0);
  else plan[m] = planEntry(act0, child0, next0, (v = (kind0 + 1 + (h % 3)) % 4), tough0);
  return `mode ${m} ${FIELDS[field]} ${[act0, child0, next0, kind0][field]}->${v}: [${entryText(plan[m])}]`;
}
const COMBO_LAYOUTS = ['ahead', 'block'];
interface ComboRow { err: string; plan: number[]; blk: number[]; ident: Grown; table: Grown }
interface ComboFile { plan: PlanName; n: number; wallSeconds: number; layouts: Record<string, ComboRow[]> }

/** n random point errors of the founder plan, each grown in two layouts twice: with the identity table (it waits) and with one wholly random blocked table. */
function combo(name: PlanName, n: number): void {
  const t0 = Date.now();
  const r = rng(9000 + PLANS.indexOf(name));
  const muts: { err: string; plan: number[]; blk: number[] }[] = [];
  for (let i = 0; i < n; i++) {
    const plan = [...BIG_PLANS[name]];
    const err = pointError(plan, r);
    muts.push({ err, plan, blk: IDENT.map(() => r() % 16) });
  }
  const out: ComboFile = { plan: name, n, wallSeconds: 0, layouts: {} };
  for (const layout of COMBO_LAYOUTS) {
    const memo = new Map<string, Grown>();
    const g = (plan: number[], blk: number[]): Grown => {
      const k = growthKey(plan, blk);
      if (!memo.has(k)) memo.set(k, grow(plan, blk, layout));
      return memo.get(k)!;
    };
    out.layouts[layout] = muts.map((m) => ({ ...m, ident: g(m.plan, IDENT), table: g(m.plan, m.blk) }));
    console.log(`${name} combo ${layout}: ${memo.size} worlds, ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  out.wallSeconds = Math.round((Date.now() - t0) / 1000);
  writeFileSync(join(HERE, `reach-combo-${name}.json`), JSON.stringify(out));
}

function comboPairs(f: ComboFile, layout: string) {
  const rows = f.layouts[layout].map((row) => ({ ...row, bi: behind(row.ident.places, layout), bt: behind(row.table.places, layout) }));
  const gain = rows.filter((x) => x.bt > x.bi);
  // One pair per distinct pair of bodies: biggest gain first, runaways last.
  const seen = new Set<string>();
  const pairs = gain.filter((x) => { const k = posKey(x.ident.places) + '|' + posKey(x.table.places); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (a.table.cap ? 1 : 0) - (b.table.cap ? 1 : 0) || b.bt - b.bi - (a.bt - a.bi) || a.table.cells - b.table.cells).slice(0, 20);
  return { rows, gain, pairs };
}

function comboReport(json: any): string[] {
  const T = ['| plan | layout | point errors | cells behind the obstacle, waiting table: bodies with any (most) | same, random table: bodies with any (most) | random table changed the body | random table put more cells behind | fewer | runaway: waiting / random table |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'];
  json.combo = {};
  for (const p of PLANS) {
    if (!existsSync(join(HERE, `reach-combo-${p}.json`))) continue;
    const f = JSON.parse(readFileSync(join(HERE, `reach-combo-${p}.json`), 'utf8')) as ComboFile;
    json.combo[p] = { pointErrors: f.n, wallSeconds: f.wallSeconds, layouts: {} };
    for (const layout of COMBO_LAYOUTS) {
      const { rows, gain, pairs } = comboPairs(f, layout);
      const anyI = rows.filter((x) => x.bi > 0).length, anyT = rows.filter((x) => x.bt > 0).length;
      const changed = rows.filter((x) => posKey(x.ident.places, true) !== posKey(x.table.places, true)).length;
      const loss = rows.filter((x) => x.bt < x.bi).length;
      const mostI = Math.max(...rows.map((x) => x.bi)), mostT = Math.max(...rows.map((x) => x.bt));
      const runI = rows.filter((x) => x.ident.cap).length, runT = rows.filter((x) => x.table.cap).length;
      T.push(`| ${p} | ${layout} | ${f.n} | ${anyI} (${mostI}) | ${anyT} (${mostT}) | ${changed} | ${gain.length} | ${loss} | ${runI} / ${runT} |`);
      const COLS = 10;
      const cv = new Canvas(COLS * TILE + 2, Math.max(1, Math.ceil(pairs.length / 5)) * TILE + 2);
      const cap = [`Blocked tile reach, combo sheet: founder plan ${p}, layout ${layout} (${LAYOUTS[layout].text}). ${f.n} random single point errors of the plan, each grown with the waiting (identity) table and with one wholly random blocked table.`,
        `Shown: the ${pairs.length} distinct pairs (of ${gain.length} errors) where the random table put more cells behind the obstacle than waiting did, biggest gain first, runaways last. In each pair the left tile is the same changed plan waiting, the right tile (number P) the same plan with the random table. C = cells, B = cells behind the obstacle. Colours as in the reach sheets.`, ''];
      pairs.forEach((x, i) => {
        const x0 = 1 + (i % 5) * 2 * TILE, y0 = 1 + Math.floor(i / 5) * TILE;
        drawBody(cv, x0, y0, x.ident.places, layout, '', `C=${x.ident.cells} B=${x.bi}`, x.ident.cap ? 'runaway' : 'founder');
        drawBody(cv, x0 + TILE, y0, x.table.places, layout, `${i + 1}`, `C=${x.table.cells} B=${x.bt}`, x.table.cap ? 'runaway' : '');
        cap.push(`pair ${i + 1}: point error ${x.err}; waiting: ${x.ident.cells} cells, ${x.bi} behind${x.ident.cap ? ' (runaway)' : ''}; random table [${x.blk.join(' ')}]: ${x.table.cells} cells, ${x.bt} behind${x.table.cap ? ' (runaway)' : ''}`);
      });
      writeFileSync(join(HERE, `reach-${p}-${layout}-combo.png`), png(cv.w, cv.h, cv.px));
      writeFileSync(join(HERE, `reach-${p}-${layout}-combo.txt`), cap.join('\n') + '\n');
      json.combo[p].layouts[layout] = { anyBehindWaiting: anyI, mostBehindWaiting: mostI, anyBehindRandomTable: anyT, mostBehindRandomTable: mostT, tableChangedBody: changed, tablePutMoreBehind: gain.length, tablePutFewerBehind: loss, runawayWaiting: runI, runawayRandomTable: runT, sheet: `reach-${p}-${layout}-combo.png`,
        pairs: pairs.map((x, i) => ({ pair: i + 1, pointError: x.err, plan: x.plan, blockedTable: x.blk, waiting: { cells: x.ident.cells, behind: x.bi, cap: x.ident.cap, places: x.ident.places }, randomTable: { cells: x.table.cells, behind: x.bt, cap: x.table.cap, places: x.table.places } })) };
    }
  }
  return T;
}

function fixture(): void {
  const cols = LAYOUT_NAMES.length;
  const cv = new Canvas(cols * TILE + 2, PLANS.length * TILE + 2);
  PLANS.forEach((p, j) => LAYOUT_NAMES.forEach((layout, i) => {
    const g = grow([...BIG_PLANS[p]], undefined, layout);
    const long = grow([...BIG_PLANS[p]], undefined, layout, 2);
    drawBody(cv, 1 + i * TILE, 1 + j * TILE, g.places, layout, `C=${g.cells}`, `B=${behind(g.places, layout)}`, 'founder');
    console.log(`${p} ${layout}: ${g.cells} cells in ${g.steps} steps (seed 2: ${long.cells}${posKey(long.places, true) === posKey(g.places, true) ? ', same body' : ', DIFFERENT'}); obstacle cells alive ${g.obsAlive}/${LAYOUTS[layout].cells.length}, obstacle drift ${g.obsDrift} units, founder cell drift ${g.founderDrift}, off lattice ${g.offLattice}; behind ${behind(g.places, layout)}, touched ${touched(g.places, layout)}`);
  }));
  writeFileSync(join(HERE, 'reach-fixture.png'), png(cv.w, cv.h, cv.px));
}

function picks(args: string[]): void {
  const runs = load();
  const cv = new Canvas(Math.max(1, args.length) * (TILE + 40) + 2, 2 * TILE + 2 + 40);
  const cap = ['Picks (only an agent has looked). Top row: the body that waits (blue frame). Bottom row: the pick. Colours and marks as in the reach sheets.',
    'A pick written plan:layout:combo:pair is from a combo sheet: one ordinary point error of the plan, grown waiting (top) and with a wholly random blocked table (bottom). A pick written plan:layout:tile is a blocked-mode change alone on the founder plan (top: the waiting founder).', ''];
  args.forEach((a, i) => {
    const [plan, layout, tile, pair] = a.split(':');
    const x0 = 1 + i * (TILE + 40) + 20;
    cv.text(String(i + 1), x0 - 14, TILE + 24, 3);
    if (tile === 'combo') {
      const f = JSON.parse(readFileSync(join(HERE, `reach-combo-${plan}.json`), 'utf8')) as ComboFile;
      const x = comboPairs(f, layout).pairs[Number(pair) - 1];
      drawBody(cv, x0, 1, x.ident.places, layout, '', `C=${x.ident.cells} B=${x.bi}`, 'founder');
      drawBody(cv, x0, TILE + 20, x.table.places, layout, '', `C=${x.table.cells} B=${x.bt}`, x.table.cap ? 'runaway' : '');
      const nb = grow(x.plan, x.blk, 'none'), ni = grow(x.plan, [...IDENT], 'none');
      cap.push(`pick ${i + 1}: founder plan ${plan} with the point error ${x.err}; layout ${layout} (${LAYOUTS[layout].text}); sheet reach-${plan}-${layout}-combo.png pair ${pair}. Waiting: ${x.ident.cells} cells, ${x.bi} behind the obstacle. With the blocked table [${x.blk.join(' ')}]: ${x.table.cells} cells, ${x.bt} behind${x.table.cap ? ' (runaway)' : ''}. With no obstacle the same plan grows ${ni.cells} cells waiting and ${nb.cells} with the table (${posKey(ni.places, true) === posKey(nb.places, true) ? 'the same body: the table does nothing until something is in the way' : 'a different body: it blocks itself'}).`);
      return;
    }
    const f = runs.find((r) => r.plan === plan)!;
    const { tiles, founderTile } = tilesOf(f, layout);
    const t = tiles[Number(tile) - 1];
    drawBody(cv, x0, 1, founderTile.places, layout, '', `C=${founderTile.cells} B=${founderTile.behind}`, 'founder');
    drawBody(cv, x0, TILE + 20, t.places, layout, `N=${t.singles} D=${t.doubles}`, `F=${t.fulls} C=${t.cells} B=${t.behind}`, t.cap ? 'runaway' : '');
    cap.push(`pick ${i + 1}: founder plan ${plan}, a blocked-mode change alone; layout ${layout} (${LAYOUTS[layout].text}), sheet reach-${plan}-${layout}.png tile ${tile}: ${t.cells} cells (waiting founder ${founderTile.cells})${t.cap ? `, runaway (${t.cap} cap)` : ''}, ${t.behind} behind the obstacle (founder ${founderTile.behind}), from ${t.singles} single changes, ${t.doubles} double changes and ${t.fulls} random tables.`);
    for (const m of t.examples.slice(0, 4)) cap.push(`    ${changeText(f.base, m.ch)}`);
    if (t.examples.length > 4) cap.push(`    ... and ${t.examples.length - 4} more`);
  });
  writeFileSync(join(HERE, 'reach-picks.png'), png(cv.w, cv.h, cv.px));
  writeFileSync(join(HERE, 'reach-picks.txt'), cap.join('\n') + '\n');
  console.log(cap.join('\n'));
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'run' && PLANS.includes(rest[0] as PlanName)) run(rest[0] as PlanName, rest[1] ? Number(rest[1]) : 300);
else if (cmd === 'fixture') fixture();
else if (cmd === 'trace') {
  // trace <plan> <pair> <layout>: that combo pair's changed plan grown in every layout, waiting and with its random table (counts only)
  const f = JSON.parse(readFileSync(join(HERE, `reach-combo-${rest[0]}.json`), 'utf8')) as ComboFile;
  const row = comboPairs(f, rest[2]).pairs[Number(rest[1]) - 1];
  console.log(row.err, row.blk.join(' '));
  for (const layout of LAYOUT_NAMES) for (const [nm, blk] of [['waiting', IDENT], ['table', row.blk]] as const) {
    const g = grow(row.plan, [...blk], layout);
    console.log(`${layout} ${nm}: ${g.cells} cells${g.cap ? ' runaway' : ''}, ${behind(g.places, layout)} behind, releases ${g.releases}, steps ${g.steps}`);
  }
}
else if (cmd === 'combo' && PLANS.includes(rest[0] as PlanName)) combo(rest[0] as PlanName, rest[1] ? Number(rest[1]) : 300);
else if (cmd === 'report') report();
else if (cmd === 'strip') {
  // strip <plan> <layout> <pair>: that combo pair's changed plan in all six layouts, waiting (top row) and with its table (bottom row): reach-strip-<plan>-<layout>-<pair>.png
  const f = JSON.parse(readFileSync(join(HERE, `reach-combo-${rest[0]}.json`), 'utf8')) as ComboFile;
  const row = comboPairs(f, rest[1]).pairs[Number(rest[2]) - 1];
  const cv = new Canvas(LAYOUT_NAMES.length * TILE + 2, 2 * TILE + 2);
  const cap = [`One changed plan in all six layouts (${LAYOUT_NAMES.join(', ')}, left to right): founder plan ${rest[0]} with the point error ${row.err}. Top row: waiting. Bottom row: with the blocked table [${row.blk.join(' ')}]. C = cells, B = cells behind the obstacle.`];
  LAYOUT_NAMES.forEach((layout, i) => {
    const w = grow(row.plan, [...IDENT], layout), t = grow(row.plan, row.blk, layout);
    drawBody(cv, 1 + i * TILE, 1, w.places, layout, '', `C=${w.cells} B=${behind(w.places, layout)}`, w.cap ? 'runaway' : 'founder');
    drawBody(cv, 1 + i * TILE, 1 + TILE, t.places, layout, '', `C=${t.cells} B=${behind(t.places, layout)}`, t.cap ? 'runaway' : '');
    cap.push(`${layout}: waiting ${w.cells} cells, ${behind(w.places, layout)} behind${w.cap ? ' (runaway)' : ''}; with the table ${t.cells} cells, ${behind(t.places, layout)} behind${t.cap ? ' (runaway)' : ''}`);
  });
  writeFileSync(join(HERE, `reach-strip-${rest.join('-')}.png`), png(cv.w, cv.h, cv.px));
  writeFileSync(join(HERE, `reach-strip-${rest.join('-')}.txt`), cap.join('\n') + '\n');
  console.log(cap.join('\n'));
}
else if (cmd === 'picks') picks(rest);
else console.log('usage: block-reach.ts fixture | run <herd|grove|pack> [n] | combo <herd|grove|pack> [n] | report | picks <plan>:<layout>:<tile> ...');
