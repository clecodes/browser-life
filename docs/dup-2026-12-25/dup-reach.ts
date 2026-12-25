/**
 * Duplicate and diverge probe (2026-12-25), 2D Soft Roam: reach, with no ecology. Exploratory; no kernel code here.
 * What full-grown body outlines can each sort of plan copy error reach from the `bodies` founder plans (herd, grove, pack)?
 *
 *   node docs/dup-2026-12-25/dup-reach.ts run <herd|grove|pack> [n=300]   grow the mutants of one plan: reach-run-<plan>.json
 *   node docs/dup-2026-12-25/dup-reach.ts report                          sheets reach-<plan>-<chain>-<sort>.png (+ .txt), reach-tables.md, reach-results.json
 *   node docs/dup-2026-12-25/dup-reach.ts picks <plan>:<group>:<tile> ... reach-picks.png and reach-picks.txt (tile numbers as in the sheet captions)
 *   node docs/dup-2026-12-25/dup-reach.ts check <plan>                    the founder and the 240 single duplications again under other settings (seed 2; a wait of 400 steps)
 *
 * The two error sorts are written again here from `copyPlan` in apps/lab/src/softroam/kernel.ts, as the `bodies` start has them: kinds on, leaves on,
 * toughness off, so a point error falls on one of 16 entries and one of 4 fields (act: one of the other 8 of 0..8; daughter's mode and next mode: one
 * of the other 15; kind: one of the other 3 of plain, shell, mouth, leaf), each evenly. A duplication falls on one of 16 entries and copies one of the
 * other 15 over it, whole. The kernel adds no plan when the two entries are already equal, so a chain here draws again in that case: a chain of k is k
 * errors that each changed the table.
 *
 * Growing: the `bodies` start's config (softRoamConfig), then made still and lone: no food, no patches, no leaks, no move cost, no wear (life off), no
 * winter cost, no gene or plan errors, no turning, a founder that neither chases nor drives, and no releaseGap (releaseMin 8 stays). One founder cell,
 * facing +x (orient 0), in a 128-tile world. After every step this tool tops every cell of the founder's body up to 4 birth stores from the reservoir
 * (so every cell that may divide is ready every step: "well-fed"), and empties the store of every cell outside the founder's body (a released daughter
 * dies in the next step's death stage, before the division stage, so she never grows and never blocks a second step). The body is full-grown when its
 * size has not changed for WAIT steps; a body that reaches SIZE_CAP cells, or is still changing at STEP_CAP, is "runaway" and is recorded as it stood.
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

// ------------------------------------------------------------------ errors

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
const FIELDS = ['act', 'daughter mode', 'next mode', 'kind'];

/** A point error as copyPlan makes it with kinds and leaves on and toughness off. Always changes the entry. */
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
  return `point: mode ${m} ${FIELDS[field]} ${[act0, child0, next0, kind0][field]}->${v}`;
}
/** A duplication as copyPlan makes it. Draws again when the two entries are equal (the kernel then adds no plan). */
function dupError(plan: number[], r: () => number): string {
  for (;;) {
    const m = r() % 16;
    const src = (m + 1 + (r() % 15)) & 15;
    if (plan[src] === plan[m]) continue;
    plan[m] = plan[src];
    return `dup: mode ${m} <- mode ${src}`;
  }
}

// ------------------------------------------------------------------ growing

interface Grown { places: [number, number, number][]; cells: number; steps: number; cap: '' | 'size' | 'steps'; releases: number }

function lonely(seed: number): SoftRoamConfig {
  return {
    ...softRoamConfig({ start: 'bodies', seed }),
    size: WORLD, matter: 400_000, maxCells: 512, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveCost: 0,
    life: undefined, turnMax: 0, foodSpread: 0, winterCost: undefined, releaseGap: undefined,
  };
}

function grow(plan: number[], seed = 1, wait = WAIT): Grown {
  const cfg = lonely(seed);
  const w = new SoftRoamWorld(cfg);
  const full = 4 * cfg.birthStore;
  const a = w.found((WORLD / 2) * SOFT_U + 512, (WORLD / 2) * SOFT_U + 512, SITTER, 1, full, w.addPlan(plan));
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
      if (w.body[c] !== l) { w.reservoir += w.store[c]; w.store[c] = 0; }
      else if (w.store[c] < full) { w.reservoir -= full - w.store[c]; w.store[c] = full; }
    }
    const n = w.bodySize[l];
    quiet = n === size ? quiet + 1 : 0;
    size = n;
    if (size >= SIZE_CAP) { cap = 'size'; break; }
    if (quiet >= wait) { cap = ''; break; }
  }
  const census = w.census();
  if (census.residual !== 0) throw new Error(`residual ${census.residual}`);
  const places: [number, number, number][] = [];
  const l = w.body[a];
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.body[c] === l) places.push([w.gx[c] - w.gx[a], w.gy[c] - w.gy[a], w.kind[c]]);
  places.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return { places, cells: places.length, steps: w.step, cap, releases: census.releases };
}

/** What of a plan growth can read: the entries reachable from mode 0, each cut to the fields that act uses. Plans with the same key grow the same body. */
function growthKey(plan: number[]): string {
  const seen = new Array<string>(16).fill('');
  const todo = [0];
  while (todo.length) {
    const m = todo.pop()!;
    if (seen[m]) continue;
    const [act, child, next, kind] = parts(plan[m]);
    if (act === PLAN_REST) { seen[m] = 'r'; continue; }
    if (act < 4) { seen[m] = `${act}.${child}.${next}.${kind}`; todo.push(child, next); }
    else { seen[m] = `${act}.${next}.${kind}`; todo.push(next); }
  }
  return seen.join('|');
}

// ------------------------------------------------------------------ run

interface Mutant { errs: string[]; plan: number[]; r: number }
interface RunFile { plan: PlanName; base: number[]; n: number; wallSeconds: number; grownWorlds: number; founder: Grown; results: Grown[]; groups: Record<string, Mutant[]> }

function run(name: PlanName, n: number): void {
  const t0 = Date.now();
  const base = [...BIG_PLANS[name]];
  const results: Grown[] = [];
  const byKey = new Map<string, number>();
  const grown = (plan: number[]): number => {
    const k = growthKey(plan);
    let i = byKey.get(k);
    if (i === undefined) { i = results.length; results.push(grow(plan)); byKey.set(k, i); }
    return i;
  };
  const founder = results[grown(base)];
  const groups: Record<string, Mutant[]> = {};
  const pi = PLANS.indexOf(name);
  for (const chain of [1, 2, 4]) for (const sort of chain === 1 ? ['point', 'dup'] : ['point', 'dup', 'mixed']) {
    const r = rng(1000 * (pi + 1) + 10 * chain + ['point', 'dup', 'mixed'].indexOf(sort));
    const list: Mutant[] = [];
    for (let i = 0; i < n; i++) {
      const plan = [...base];
      // Mixed: half of each sort, in a drawn order.
      const kinds: string[] = [];
      for (let k = 0; k < chain; k++) kinds.push(sort === 'mixed' ? (k < chain / 2 ? 'point' : 'dup') : sort);
      for (let k = kinds.length - 1; k > 0; k--) { const j = r() % (k + 1); [kinds[k], kinds[j]] = [kinds[j], kinds[k]]; }
      const errs = kinds.map((s) => (s === 'point' ? pointError(plan, r) : dupError(plan, r)));
      list.push({ errs, plan, r: grown(plan) });
    }
    groups[`${chain}-${sort}`] = list;
    console.log(`${name} ${chain}-${sort}: ${n} mutants, ${results.length} worlds grown so far, ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  const all: Mutant[] = [];
  for (let m = 0; m < 16; m++) for (let src = 0; src < 16; src++) {
    if (src === m) continue;
    const plan = [...base];
    plan[m] = plan[src];
    all.push({ errs: [`dup: mode ${m} <- mode ${src}`], plan, r: grown(plan) });
  }
  groups['1-alldup'] = all;
  const out: RunFile = { plan: name, base, n, wallSeconds: Math.round((Date.now() - t0) / 1000), grownWorlds: results.length, founder, results, groups };
  writeFileSync(join(HERE, `reach-run-${name}.json`), JSON.stringify(out));
  console.log(`${name}: founder ${founder.cells} cells in ${founder.steps} steps; ${results.length} worlds grown in ${out.wallSeconds}s`);
}

function check(name: PlanName): void {
  const base = [...BIG_PLANS[name]];
  let n = 0, seedDiff = 0, seedDiffRunaway = 0, seedDiffOutline = 0, waitDiff = 0;
  const same = (a: Grown, b: Grown) => a.cap === b.cap && JSON.stringify(a.places) === JSON.stringify(b.places);
  const seen = new Set<string>();
  const one = (plan: number[]) => {
    const k = growthKey(plan);
    if (seen.has(k)) return;
    seen.add(k);
    const a = grow(plan);
    n++;
    const b = grow(plan, 2);
    if (!same(a, b)) { seedDiff++; if (a.cap || b.cap) seedDiffRunaway++; if (shapeKey(a.places) !== shapeKey(b.places)) seedDiffOutline++; }
    if (!same(a, grow(plan, 1, 400))) waitDiff++;
  };
  one(base);
  for (let m = 0; m < 16; m++) for (let src = 0; src < 16; src++) if (src !== m) { const p = [...base]; p[m] = p[src]; one(p); }
  console.log(`${name}: ${n} different growths (founder and single duplications); body differs under seed 2 in ${seedDiff} (${seedDiffRunaway} of them runaway under either seed; the outline, kinds aside, differs in ${seedDiffOutline}); differs with a wait of 400 steps in ${waitDiff}`);
}

// ------------------------------------------------------------------ outlines

type Place = [number, number, number];
function shapeKey(places: Place[], kinds = false): string {
  let mx = Infinity, my = Infinity;
  for (const [x, y] of places) (mx = Math.min(mx, x)), (my = Math.min(my, y));
  return places.map(([x, y, k]) => ((x - mx) * 256 + (y - my)) * 4 + (kinds ? k : 0)).sort((a, b) => a - b).join('.');
}
function symKey(places: Place[]): string {
  let best = '';
  for (let mir = 0; mir < 2; mir++) {
    let p: Place[] = places.map(([x, y, k]) => [x, mir ? -y : y, k]);
    for (let k = 0; k < 4; k++) {
      const s = shapeKey(p);
      if (best === '' || s < best) best = s;
      p = p.map(([x, y, kk]) => [-y, x, kk]);
    }
  }
  return best;
}

// ------------------------------------------------------------------ PNG (as docs/bud-2026-12-25/bud-probe.ts)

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
  T: ['###', ' # ', ' # ', ' # ', ' # '], '=': ['   ', '###', '   ', '###', '   '], ' ': ['   ', '   ', '   ', '   ', '   '],
};
/** Plain grey, shell black, mouth red, leaf green: four shades that also differ in lightness. */
const KIND_RGB = [[150, 150, 158], [20, 20, 24], [222, 60, 44], [70, 176, 84]];
const TILE = 128;

function drawBody(cv: Canvas, x0: number, y0: number, places: Place[], label: string, sub: string, mark: 'founder' | 'runaway' | ''): void {
  let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
  for (const [x, y] of places) (mx = Math.min(mx, x)), (my = Math.min(my, y)), (Mx = Math.max(Mx, x)), (My = Math.max(My, y));
  const ext = Math.max(Mx - mx + 1, My - my + 1);
  const s = Math.max(1, Math.min(10, Math.floor((TILE - 32) / ext)));
  const ox = x0 + ((TILE - (Mx - mx + 1) * s) >> 1);
  const oy = y0 + 14 + ((TILE - 28 - (My - my + 1) * s) >> 1);
  cv.frame(x0, y0, TILE - 2, TILE - 2, mark ? 2 : 1, mark === 'founder' ? [40, 90, 230] : mark === 'runaway' ? [230, 120, 20] : [222, 222, 222]);
  for (const [x, y, k] of places) {
    cv.rect(ox + (x - mx) * s, oy + (y - my) * s, s > 2 ? s - 1 : s, s > 2 ? s - 1 : s, KIND_RGB[k]);
    // The founder cell: a white dot.
    if (x === 0 && y === 0 && s >= 5) cv.rect(ox + (x - mx) * s + ((s - 1) >> 1) - 1, oy + (y - my) * s + ((s - 1) >> 1) - 1, 2, 2, [255, 255, 255]);
  }
  cv.text(label, x0 + 4, y0 + 4, 2);
  cv.text(sub, x0 + 4, y0 + TILE - 15, 2, [110, 110, 110]);
}

// ------------------------------------------------------------------ report

interface Tile { places: Place[]; count: number; cells: number; cap: string; kindVariants: number; example: Mutant; sameAsFounder: boolean }

function tilesOf(f: RunFile, list: Mutant[]): { tiles: Tile[]; founderTile: Tile } {
  const fk = shapeKey(f.founder.places);
  const by = new Map<string, Mutant[]>();
  for (const m of list) {
    const k = shapeKey(f.results[m.r].places) + (f.results[m.r].cap ? '!' : '');
    by.set(k, [...(by.get(k) ?? []), m]);
  }
  const tiles: Tile[] = [];
  let founderTile: Tile = { places: f.founder.places, count: 0, cells: f.founder.cells, cap: '', kindVariants: 0, example: { errs: [], plan: f.base, r: 0 }, sameAsFounder: true };
  for (const [k, ms] of by) {
    // The tile shows the commonest pattern of kinds for this outline.
    const kv = new Map<string, Mutant[]>();
    for (const m of ms) { const kk = shapeKey(f.results[m.r].places, true); kv.set(kk, [...(kv.get(kk) ?? []), m]); }
    const top = [...kv.values()].sort((a, b) => b.length - a.length)[0][0];
    const g = f.results[top.r];
    const t: Tile = { places: g.places, count: ms.length, cells: g.cells, cap: g.cap, kindVariants: kv.size, example: top, sameAsFounder: k === fk };
    if (k === fk) founderTile = { ...t, places: f.founder.places, example: top };
    else tiles.push(t);
  }
  tiles.sort((a, b) => b.count - a.count || a.cells - b.cells || (shapeKey(a.places) < shapeKey(b.places) ? -1 : 1));
  return { tiles, founderTile };
}

const entryText = (e: number): string => { const [a, c, n, k] = parts(e); return a === PLAN_REST ? 'rest' : a < 4 ? `${ACT_NAMES[a]}, a ${KIND_NAMES[k]} daughter in mode ${c}, then mode ${n}` : `${ACT_NAMES[a]} (${KIND_NAMES[k]}), then mode ${n}`; };
function changedEntries(base: number[], plan: number[]): string {
  const out: string[] = [];
  for (let m = 0; m < 16; m++) if (plan[m] !== base[m]) out.push(`mode ${m}: [${entryText(base[m])}] -> [${entryText(plan[m])}]`);
  return out.join('; ') || 'no entry differs from the founder plan';
}

function sheet(f: RunFile, group: string, title: string): { png: Buffer; caption: string; shown: number; distinct: number } {
  const { tiles, founderTile } = tilesOf(f, f.groups[group]);
  const COLS = 10;
  const shown = tiles.slice(0, 59);
  const rows = Math.ceil((shown.length + 1) / COLS);
  const cv = new Canvas(COLS * TILE + 2, rows * TILE + 2);
  const cap = [title,
    `Tile 0 (blue frame): the founder plan's own grown body; its N is how many of the ${f.groups[group].length} mutants grew that same outline. Then the ${shown.length} commonest of the ${tiles.length} other distinct outlines (places as stored, no turning; +x, the way the founder faces, to the right, +y down), by how many mutants grew each.`,
    'In a tile: top, N = mutants with that outline; bottom, C = cells. Grey plain, black shell, red mouth, green leaf (the commonest pattern of kinds for that outline); a white dot is the founder cell. Orange frame: runaway (reached the size cap of ' + SIZE_CAP + ' cells, or still changing at step ' + STEP_CAP + '), drawn as it stood.', ''];
  [founderTile, ...shown].forEach((t, i) => {
    drawBody(cv, 1 + (i % COLS) * TILE, 1 + Math.floor(i / COLS) * TILE, t.places, `N=${t.count}`, `C=${t.cells}`, i === 0 ? 'founder' : t.cap ? 'runaway' : '');
    cap.push(`tile ${i}: N=${t.count}, ${t.cells} cells${t.cap ? `, runaway (${t.cap} cap)` : ''}, ${t.kindVariants} pattern(s) of kinds${i === 0 ? ' (founder outline)' : ''}${t.count ? `; e.g. ${t.example.errs.join(' + ')} => ${changedEntries(f.base, t.example.plan)}` : ''}`);
  });
  return { png: png(cv.w, cv.h, cv.px), caption: cap.join('\n') + '\n', shown: shown.length, distinct: tiles.length };
}

const GROUPS = ['1-point', '1-dup', '1-alldup', '2-point', '2-dup', '2-mixed', '4-point', '4-dup', '4-mixed'];
const load = (): RunFile[] => PLANS.filter((p) => existsSync(join(HERE, `reach-run-${p}.json`))).map((p) => JSON.parse(readFileSync(join(HERE, `reach-run-${p}.json`), 'utf8')) as RunFile);

function report(): void {
  const runs = load();
  const pc = (x: number, n: number) => ((100 * x) / n).toFixed(1) + ' %';
  const L: string[] = [];
  const json: any = { note: 'Duplicate and diverge probe 2026-12-25, reach (no ecology); see REACH-RESULTS.md. Places are [gx, gy, kind] from the founder cell; kinds 0 plain, 1 shell, 2 mouth, 3 leaf.', sizeCap: SIZE_CAP, stepCap: STEP_CAP, wait: WAIT, plans: {} };
  L.push('| plan | errors | sort | mutants | same outline as founder (and same kinds) | stunted | runaway: size cap / step cap | distinct outlines: exact / turned and mirrored | new outlines (not the founder\'s), exact | finished and bigger than the founder (biggest finished) | cells: min / median / max |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const f of runs) {
    const fk = shapeKey(f.founder.places), fkk = shapeKey(f.founder.places, true);
    const pj: any = { base: f.base, founder: f.founder, mutantsPerGroup: f.n, worldsGrown: f.grownWorlds, wallSeconds: f.wallSeconds, groups: {} };
    json.plans[f.plan] = pj;
    for (const g of GROUPS) {
      const list = f.groups[g];
      const n = list.length;
      let same = 0, sameK = 0, stunted = 0, capSize = 0, capSteps = 0, bigger = 0, biggestDone = 0;
      const ex = new Set<string>(), sy = new Set<string>(), exK = new Set<string>();
      const sizes: number[] = [];
      for (const m of list) {
        const r = f.results[m.r];
        const k = shapeKey(r.places);
        if (k === fk && !r.cap) same++;
        if (shapeKey(r.places, true) === fkk && !r.cap) sameK++;
        if (r.cells * 2 < f.founder.cells) stunted++;
        if (r.cap === 'size') capSize++;
        if (r.cap === 'steps') capSteps++;
        if (!r.cap && r.cells > f.founder.cells) bigger++;
        if (!r.cap && r.cells > biggestDone) biggestDone = r.cells;
        ex.add(k); sy.add(symKey(r.places)); exK.add(shapeKey(r.places, true));
        sizes.push(r.cells);
      }
      sizes.sort((a, b) => a - b);
      const newEx = ex.size - (ex.has(fk) ? 1 : 0);
      const [chain, sort] = g.split('-');
      L.push(`| ${f.plan} | ${chain} | ${sort === 'alldup' ? 'dup, all 240' : sort} | ${n} | ${pc(same, n)} (${pc(sameK, n)}) | ${pc(stunted, n)} | ${pc(capSize, n)} / ${pc(capSteps, n)} | ${ex.size} / ${sy.size} | ${newEx} | ${pc(bigger, n)} (${biggestDone}) | ${sizes[0]} / ${sizes[n >> 1]} / ${sizes[n - 1]} |`);
      const s = sheet(f, g, `Reach sheet: founder plan ${f.plan} (${f.founder.cells} cells), ${chain} error(s), sort ${sort}, ${n} mutants.`);
      const file = `reach-${f.plan}-${g}`;
      writeFileSync(join(HERE, `${file}.png`), s.png);
      writeFileSync(join(HERE, `${file}.txt`), s.caption);
      const { tiles, founderTile } = tilesOf(f, list);
      pj.groups[g] = {
        mutants: n, sameOutline: same / n, sameOutlineAndKinds: sameK / n, stunted: stunted / n, runawaySizeCap: capSize / n, runawayStepCap: capSteps / n, finishedBiggerThanFounder: bigger / n, biggestFinished: biggestDone,
        distinctOutlines: ex.size, distinctOutlinesTurnedMirrored: sy.size, distinctOutlinesWithKinds: exK.size, newOutlines: newEx, cellsMin: sizes[0], cellsMedian: sizes[n >> 1], cellsMax: sizes[n - 1],
        sheet: `${file}.png`, outlines: [founderTile, ...tiles.slice(0, 59)].map((t, i) => ({ tile: i, mutants: t.count, cells: t.cells, cap: t.cap, kindPatterns: t.kindVariants, places: t.places, example: t.count ? { errors: t.example.errs, plan: t.example.plan } : null })),
      };
    }
  }
  writeFileSync(join(HERE, 'reach-tables.md'), L.join('\n') + '\n');
  writeFileSync(join(HERE, 'reach-results.json'), JSON.stringify(json));
  console.log(L.join('\n'));
}

function picks(args: string[]): void {
  const runs = load();
  const cv = new Canvas(args.length * (TILE + 40) + 2, 2 * TILE + 2 + 40);
  const cap = ['Picks: outlines an agent judged most clearly "a repeated unit nobody drew" (only an agent has looked). Top row: the founder plan\'s body. Bottom row: the pick. Colours and marks as in the reach sheets.', ''];
  args.forEach((a, i) => {
    const [plan, group, tile] = a.split(':');
    const f = runs.find((r) => r.plan === plan)!;
    const { tiles } = tilesOf(f, f.groups[group]);
    const t = tiles[Number(tile) - 1];
    const x0 = 1 + i * (TILE + 40) + 20;
    drawBody(cv, x0, 1, f.founder.places, '', `C=${f.founder.cells}`, 'founder');
    drawBody(cv, x0, TILE + 20, t.places, `N=${t.count}`, `C=${t.cells}`, t.cap ? 'runaway' : '');
    cv.text(String(i + 1), x0 - 14, TILE + 24, 3);
    const same = f.groups[group].filter((m) => shapeKey(f.results[m.r].places) === shapeKey(t.places) && (f.results[m.r].cap !== '') === (t.cap !== ''));
    cap.push(`pick ${i + 1}: founder plan ${plan}, sheet reach-${plan}-${group}.png tile ${tile}: ${t.cells} cells${t.cap ? `, runaway (${t.cap} cap; the body would go on growing)` : ''}, grown by ${t.count} of ${f.groups[group].length} mutants.`);
    for (const m of same.slice(0, 4)) cap.push(`    ${m.errs.join(' + ')} => ${changedEntries(f.base, m.plan)}`);
    if (same.length > 4) cap.push(`    ... and ${same.length - 4} more`);
  });
  writeFileSync(join(HERE, 'reach-picks.png'), png(cv.w, cv.h, cv.px));
  writeFileSync(join(HERE, 'reach-picks.txt'), cap.join('\n') + '\n');
  console.log(cap.join('\n'));
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'run' && PLANS.includes(rest[0] as PlanName)) run(rest[0] as PlanName, rest[1] ? Number(rest[1]) : 300);
else if (cmd === 'check' && PLANS.includes(rest[0] as PlanName)) check(rest[0] as PlanName);
else if (cmd === 'report') report();
else if (cmd === 'picks') picks(rest);
else console.log('usage: dup-reach.ts run <herd|grove|pack> [n] | check <plan> | report | picks <plan>:<group>:<tile> ...');
