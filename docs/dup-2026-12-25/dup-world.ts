/**
 * Duplicate and diverge probe (2026-12-25), 2D Soft Roam, seen seeds, the world runs. Exploratory; no kernel code here.
 * Adapted from docs/bud-2026-12-25/bud-probe.ts (PNG encoder, body reading, frames).
 *
 *   node docs/dup-2026-12-25/dup-world.ts run <A|B|C> <seed> [steps=36000]   one run: world-run-*.json, world-frame-*.png, world-outlines-*.png/.txt, world-peak-*.png/.txt, world-grown-*.png/.txt
 *   node docs/dup-2026-12-25/dup-world.ts grow <A|B|C> <seed>                redo the grown outlines from world-run-*.json
 *   node docs/dup-2026-12-25/dup-world.ts report                             merge into world-results.json and world-tables.md
 *
 * Arms (all the `bodies` start, planMut 0.05): A = no planDup (point errors only); B = planDup 0.5; C = planDup 1. Never budOnly.
 * Node 22.18+ (runs TypeScript directly). Everything is deterministic in the seed.
 */
import { deflateSync, crc32 } from 'node:zlib';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { foundSoftRoam, paintSoftRoam, softRoamConfig, type SoftRoamOptions } from '../../apps/lab/src/softroam/view.ts';
import { SoftRoamWorld, SOFT_U, type SoftRoamConfig } from '../../apps/lab/src/softroam/kernel.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const FROM = 6000;
const EVERY = 500;
const BIG = 6; // a body counts for outlines from this many cells
const NOTE_SHARE = 0.02; // a new plan gets a lineage and a grown outline when it ever held this share of cells at a sample
const PLAN_MUT = 0.05;

// ------------------------------------------------------------------ PNG

function png(w: number, h: number, rgba: Uint8Array | Uint8ClampedArray): Buffer {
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
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 4).fill(255);
  }
  rect(x: number, y: number, w: number, h: number, r: number, g: number, b: number): void {
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) {
        const o = (j * this.w + i) * 4;
        this.px[o] = r;
        this.px[o + 1] = g;
        this.px[o + 2] = b;
        this.px[o + 3] = 255;
      }
  }
  text(s: string, x: number, y: number, k = 2): void {
    for (const ch of s) {
      const g = FONT[ch];
      if (g) for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r][c] === '#') this.rect(x + c * k, y + r * k, k, k, 0, 0, 0);
      x += 4 * k;
    }
  }
}
const FONT: Record<string, string[]> = {
  '0': ['###', '# #', '# #', '# #', '###'], '1': [' # ', '## ', ' # ', ' # ', '###'], '2': ['###', '  #', '###', '#  ', '###'], '3': ['###', '  #', '###', '  #', '###'],
  '4': ['# #', '# #', '###', '  #', '  #'], '5': ['###', '#  ', '###', '  #', '###'], '6': ['###', '#  ', '###', '# #', '###'], '7': ['###', '  #', '  #', ' # ', ' # '],
  '8': ['###', '# #', '###', '# #', '###'], '9': ['###', '# #', '###', '  #', '###'], P: ['###', '# #', '###', '#  ', '#  '], F: ['###', '#  ', '## ', '#  ', '#  '], '>': ['#  ', ' # ', '  #', ' # ', '#  '], '.': ['   ', '   ', '   ', '   ', ' # '], '+': ['   ', ' # ', '###', ' # ', '   '], D: ['## ', '# #', '# #', '# #', '## '], S: ['###', '#  ', '###', '  #', '###'], T: ['###', ' # ', ' # ', ' # ', ' # '], E: ['###', '#  ', '## ', '#  ', '###'], N: ['# #', '###', '###', '###', '# #'],
  '=': ['   ', '###', '   ', '###', '   '], ' ': ['   ', '   ', '   ', '   ', '   '],
};

// ------------------------------------------------------------------ reading the world

interface Body { label: number; cells: number[]; plan: number; mixed: boolean; places: [number, number][] }

/** Plans with the same 16 entries are one plan: the lowest plan number with those entries stands for all (addPlan does not merge equal plans). */
function canon(world: SoftRoamWorld, memo: number[], byKey: Map<string, number>): (pid: number) => number {
  return (pid) => {
    for (let p = memo.length; p < world.plans.length; p++) {
      const key = Array.from(world.plans[p]).join(',');
      const first = byKey.get(key);
      if (first === undefined) byKey.set(key, p);
      memo.push(first ?? p);
    }
    return memo[pid];
  };
}

function bodiesOf(world: SoftRoamWorld, cp: (pid: number) => number): Body[] {
  const by = new Map<number, number[]>();
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c]) continue;
    const l = world.body[c];
    const a = by.get(l);
    if (a) a.push(c);
    else by.set(l, [c]);
  }
  const out: Body[] = [];
  for (const [label, cells] of by) {
    const count = new Map<number, number>();
    for (const c of cells) count.set(cp(world.pid[c]), (count.get(cp(world.pid[c])) ?? 0) + 1);
    let plan = -1;
    let best = 0;
    for (const [p, n] of count) if (n > best || (n === best && p < plan)) (plan = p), (best = n);
    out.push({ label, cells, plan, mixed: count.size > 1, places: cells.map((c) => [world.gx[c], world.gy[c]]) });
  }
  out.sort((a, b) => a.label - b.label);
  return out;
}

/** The outline as a string: places moved so the bounding box starts at (0, 0), sorted. */
function outlineKey(places: [number, number][]): string {
  let mx = Infinity;
  let my = Infinity;
  for (const [x, y] of places) (mx = Math.min(mx, x)), (my = Math.min(my, y));
  return places.map(([x, y]) => (x - mx) * 64 + (y - my)).sort((a, b) => a - b).join('.');
}
const rot = (places: [number, number][]): [number, number][] => places.map(([x, y]) => [-y, x]);
function outlineKeyRot(places: [number, number][]): string {
  let best = outlineKey(places);
  let p = places;
  for (let k = 0; k < 3; k++) {
    p = rot(p);
    const s = outlineKey(p);
    if (s < best) best = s;
  }
  return best;
}
/** Does `small` fit inside `big` after some shift (no turn)? A growing body of one plan fits inside its grown form. */
function fitsInside(small: [number, number][], big: [number, number][]): boolean {
  const set = new Set(big.map(([x, y]) => x * 1000 + y));
  const [sx, sy] = small[0];
  for (const [bx, by] of big) {
    const dx = bx - sx;
    const dy = by - sy;
    if (small.every(([x, y]) => set.has((x + dx) * 1000 + (y + dy)))) return true;
  }
  return false;
}


// ------------------------------------------------------------------ plans

const FIELDS = ['act', 'child', 'next', 'kind', 'tough'];
const parts = (e: number): number[] => [e & 15, (e >>> 4) & 15, (e >>> 8) & 15, (e >>> 12) & 3, e >>> 14];
const entryWords = (e: number): string => { const p = parts(e); return `act ${p[0]} child ${p[1]} next ${p[2]} kind ${p[3]} tough ${p[4]}`; };

interface LineStep { plan: number; parent: number; mode: number; from: number; to: number; sort: string; what: string }

/** One step of a lineage: what changed between a plan and the plan it was copied from, and which sort of error it was. */
function lineStep(arm: string, parent: ArrayLike<number>, child: ArrayLike<number>, plan: number, parentId: number): LineStep {
  const changed: number[] = [];
  for (let m = 0; m < 16; m++) if (parent[m] !== child[m]) changed.push(m);
  if (changed.length !== 1) return { plan, parent: parentId, mode: -1, from: 0, to: 0, sort: 'unknown', what: `${changed.length} entries differ` };
  const m = changed[0];
  const pa = parts(parent[m]);
  const pb = parts(child[m]);
  const diff: string[] = [];
  for (let f = 0; f < 5; f++) if (pa[f] !== pb[f]) diff.push(`${FIELDS[f]} ${pa[f]}->${pb[f]}`);
  const srcs: number[] = [];
  for (let s = 0; s < 16; s++) if (s !== m && parent[s] === child[m]) srcs.push(s);
  // The arm settles most cases: A makes no duplication, C makes nothing else. In B a whole-entry match with one field changed could be either.
  let sort: string;
  if (arm === 'A') sort = 'point error';
  else if (arm === 'C') sort = 'duplication';
  else sort = srcs.length === 0 ? 'point error' : diff.length > 1 ? 'duplication' : 'duplication or point error (one field differs and the entry equals another)';
  if (arm === 'A' && srcs.length) sort = 'point error (the new entry happens to equal another entry)';
  const what = `mode ${m}: ${diff.join(', ')}` + (sort.startsWith('duplication') ? `; entry ${m} now a copy of entry ${srcs.join(' or ')} (${entryWords(child[m])}), was (${entryWords(parent[m])})` : '');
  return { plan, parent: parentId, mode: m, from: parent[m], to: child[m], sort, what };
}

// ------------------------------------------------------------------ growing one plan alone

interface Grown { hitLimit: boolean; at60: [number, number][] | null; startMode: number; releasedModes: number[]; cells: number; places: [number, number][]; founderPlace: [number, number]; lastChange: number; steps: number; released: number; residual: number }

/**
 * One founder cell with the plan in a still world with nothing else: no patches, no leaks, no wear, no turning, no errors. Each step every cell of
 * the founder's body is topped up from the reservoir to four birth stores (well fed), and any cell outside the founder's body (a released
 * daughter) is emptied back into the reservoir so it dies at the next step and never grows beside the body. releaseMin and releaseGap stay as in
 * the arm, so a release mode waits and passes as it does in the world. Runs 3,000 steps, or stops when the body has not changed for 800.
 * The founder starts in mode 0, as a founder or the head of a parted piece does. A released daughter starts in the mode her mother's entry names
 * (0 in every founder plan; a plan whose body reaches the 1,024-cell limit never stops, and its outline is kept as it was on first reaching 60 cells); `releasedModes` lists those modes, and `grow` draws one more tile for each that is not 0.
 */
function growAlone(base: SoftRoamConfig, entries: ArrayLike<number>, startMode = 0): Grown {
  const cfg: SoftRoamConfig = { ...base, size: 64, matter: 1_000_000, maxCells: 1024, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveCost: 0, life: undefined, compost: undefined, turnMax: 0, winterCost: undefined };
  delete (cfg as { planDup?: number }).planDup;
  const w = new SoftRoamWorld(cfg);
  const plan = w.addPlan(entries);
  const full = 4 * cfg.birthStore;
  const a = w.found(32 * SOFT_U, 32 * SOFT_U, [0, 0, -512, 0, 0], 1, full, plan);
  if (a < 0) throw new Error('founder not placed');
  w.mode[a] = startMode;
  const relModes = new Set<number>();
  let at60: [number, number][] | null = null;
  let size = 1;
  let lastChange = 0;
  let released = 0;
  let key = '';
  const seen = new Set<number>();
  while (w.step < 3000 && w.step - lastChange < 800) {
    w.stepOnce();
    const l = w.body[a];
    let n = 0;
    let k = 0;
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      if (w.body[c] === l) {
        n++;
        k = (k + (w.gx[c] * 131 + w.gy[c] * 7919 + 17) * 31) | 0;
        if (w.store[c] < full) { const add = Math.min(full - w.store[c], w.reservoir); w.store[c] += add; w.reservoir -= add; }
      } else {
        if (!seen.has(w.cid[c])) (seen.add(w.cid[c]), released++, relModes.add(w.made[c] >= 0 ? (entries[w.made[c]] >>> 4) & 15 : -1));
        w.reservoir += w.store[c];
        w.store[c] = 0;
      }
    }
    if (!at60 && n >= 60) { at60 = []; for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.body[c] === l) at60.push([w.gx[c], w.gy[c]]); }
    const kk = `${n}:${k}`;
    if (kk !== key) (key = kk), (size = n), (lastChange = w.step);
  }
  const l = w.body[a];
  const places: [number, number][] = [];
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.body[c] === l) places.push([w.gx[c], w.gy[c]]);
  return { hitLimit: size >= cfg.maxCells - 1, at60, startMode, releasedModes: [...relModes].sort((x, y) => x - y), cells: size, places, founderPlace: [w.gx[a], w.gy[a]], lastChange, steps: w.step, released, residual: w.census().residual };
}

function drawPlaces(cv: Canvas, x0: number, y0: number, tile: number, places: [number, number][], mark?: [number, number], maxS = 7): void {
  let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
  for (const [x, y] of places) (mx = Math.min(mx, x)), (my = Math.min(my, y)), (Mx = Math.max(Mx, x)), (My = Math.max(My, y));
  const ext = Math.max(Mx - mx + 1, My - my + 1);
  const s = Math.max(1, Math.min(maxS, Math.floor((tile - 12) / ext)));
  const ox = x0 + ((tile - (Mx - mx + 1) * s) >> 1);
  const oy = y0 + ((tile - 6 - (My - my + 1) * s) >> 1);
  cv.rect(x0 + 1, y0 + 1, tile - 2, 1, 225, 225, 225);
  cv.rect(x0 + 1, y0 + 1, 1, tile - 2, 225, 225, 225);
  for (const [x, y] of places) {
    const m = mark && mark[0] === x && mark[1] === y;
    cv.rect(ox + (x - mx) * s, oy + (y - my) * s, Math.max(1, s - 1), Math.max(1, s - 1), m ? 40 : 0, m ? 90 : 0, m ? 220 : 0);
  }
}

/** Text picture of an outline, for the caption files ('#' a cell, 'O' the founder cell). */
function ascii(places: [number, number][], mark?: [number, number]): string {
  let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
  for (const [x, y] of places) (mx = Math.min(mx, x)), (my = Math.min(my, y)), (Mx = Math.max(Mx, x)), (My = Math.max(My, y));
  const rows: string[] = [];
  for (let y = my; y <= My; y++) {
    let r = '';
    for (let x = mx; x <= Mx; x++) r += places.some(([a, b]) => a === x && b === y) ? (mark && mark[0] === x && mark[1] === y ? 'O' : '#') : '.';
    rows.push('    ' + r);
  }
  return rows.join('\n');
}

function grow(arm: string, seed: number): void {
  const tag = `${arm}-s${seed}`;
  const run = JSON.parse(readFileSync(join(HERE, `world-run-${tag}.json`), 'utf8'));
  const base = softRoamConfig(options(arm, seed));
  const memo = new Map<number, Grown>();
  const grown = (p: number): Grown => {
    let g = memo.get(p);
    if (!g) memo.set(p, (g = growAlone(base, run.planEntries[p])));
    return g;
  };
  const noted: any[] = run.notedPlans;
  const TILE = 132;
  const LEFT = 96;
  const maxChain = Math.max(1, ...noted.map((n) => n.lineage.length + 1)) + 2;
  const cv = new Canvas(LEFT + maxChain * TILE + 6, 6 + Math.max(1, noted.length) * TILE + 6);
  const cap: string[] = [`Grown alone, arm ${arm}, seed ${seed}. One row per new plan that ever held ${100 * NOTE_SHARE} % of cells at a sample (${noted.length} of them).`, 'Each tile: one founder cell with that plan grown in a still, fed world with nothing else (see growAlone in dup-world.ts), lattice places as stored, black on white; the founder cell is blue.', 'Left tile: the founder plan the row descends from (label F). Then each plan down the lineage, the row\'s plan last (label P; a grey bar at the left of a tile marks one step down the lineage). A tile labelled S<mode> is the plan before it grown from a cell that starts in that mode, as its released daughters do, drawn only when that mode is not 0.', ''];
  const out: any[] = [];
  noted.forEach((n, r) => {
    const chain: number[] = [n.lineage.length ? n.lineage[0].parent : n.plan, ...n.lineage.map((s: LineStep) => s.plan)];
    const y0 = 6 + r * TILE;
    cv.text(`P${n.plan}`, 6, y0 + 20, 3);
    cv.text(`F${chain[0]}`, 6, y0 + 44, 3);
    cap.push(`row ${r + 1}: plan ${n.plan}, peak ${(100 * n.peakShare).toFixed(1)} % of cells at step ${n.peakStep}; descends from founder plan ${chain[0]}`);
    const rowOut: any = { plan: n.plan, founder: chain[0], chain: [] };
    let col = 0;
    chain.forEach((p, i) => {
      const g = grown(p);
      const st = i === 0 ? 'founder plan' : `${n.lineage[i - 1].sort}: ${n.lineage[i - 1].what}`;
      const alts = g.releasedModes.filter((m) => m !== 0).map((m) => ({ mode: m, g: growAlone(base, run.planEntries[p], m) }));
      const x0 = LEFT + col * TILE;
      const shown = g.hitLimit && g.at60 ? g.at60 : g.places;
      drawPlaces(cv, x0, y0, TILE, shown, g.founderPlace, 9);
      cv.rect(x0 + 4, y0 + TILE - 17, 92, 15, 255, 255, 255);
      cv.text(`${i === 0 ? 'F' : 'P'}${p} N=${g.hitLimit ? shown.length + '+' : g.cells}`, x0 + 6, y0 + TILE - 14, 2);
      if (i > 0) cv.rect(x0, y0 + 8, 2, TILE - 16, 120, 120, 120);
      col++;
      cap.push(`  plan ${p} (${st}): ${g.cells} cells, last change at step ${g.lastChange} of ${g.steps}${g.steps >= 3000 && g.steps - g.lastChange < 800 ? ' (STILL CHANGING at 3,000)' : ''}, ${g.released} daughters released (starting in mode ${g.releasedModes.join(', ') || 'n/a'}), residual ${g.residual}${g.hitLimit ? `. NEVER STOPS: it reached the ${g.cells}-cell limit of the still world; drawn as it was on first reaching 60 cells (${shown.length} cells, tile label ends in +)` : ''}`, ascii(shown, g.founderPlace));
      for (const a of alts) {
        drawPlaces(cv, LEFT + col * TILE, y0, TILE, a.g.places, a.g.founderPlace, 9);
        cv.text(`P${p} S${a.mode} N=${a.g.cells}`, LEFT + col * TILE + 6, y0 + TILE - 14, 2);
        col++;
        cap.push(`    the same plan ${p} grown from a cell starting in mode ${a.mode}, as its released daughters do (tile label S${a.mode}): ${a.g.cells} cells, last change at step ${a.g.lastChange} of ${a.g.steps}, residual ${a.g.residual}`, ascii(a.g.places, a.g.founderPlace));
      }
      rowOut.chain.push({ plan: p, neverStops: g.hitLimit, cells: g.cells, lastChange: g.lastChange, steps: g.steps, released: g.released, releasedModes: g.releasedModes, residual: g.residual, outline: g.hitLimit ? 'never stops' : outlineKey(g.places), sameOutlineAsFounder: outlineKey(g.places) === outlineKey(grown(chain[0]).places), asReleasedDaughter: alts.map((a) => ({ mode: a.mode, cells: a.g.cells, outline: outlineKey(a.g.places), residual: a.g.residual })) });
    });
    out.push(rowOut);
  });
  if (!noted.length) cv.text('0', 6, 12, 3);
  writeFileSync(join(HERE, `world-grown-${tag}.png`), png(cv.w, cv.h, cv.px));
  writeFileSync(join(HERE, `world-grown-${tag}.txt`), cap.join('\n') + '\n');
  writeFileSync(join(HERE, `world-grown-${tag}.json`), JSON.stringify(out));
  console.log(`${tag}: grown outlines for ${noted.length} plans`);
}

// ------------------------------------------------------------------ run

function options(arm: string, seed: number): SoftRoamOptions {
  if (arm === 'A') return { start: 'bodies', seed, planMut: PLAN_MUT };
  if (arm === 'B') return { start: 'bodies', seed, planMut: PLAN_MUT, overrides: { planDup: 0.5 } };
  if (arm === 'C') return { start: 'bodies', seed, planMut: PLAN_MUT, overrides: { planDup: 1 } };
  throw new Error(`arm ${arm}?`);
}

interface PlanAt { cells: number; bodies: number; big: number }

function run(arm: string, seed: number, steps: number): void {
  const t0 = Date.now();
  const o = options(arm, seed);
  const world = foundSoftRoam(o);
  const cfg = softRoamConfig(o);
  if (world.cfg.planMut !== PLAN_MUT || (world.cfg.planDup ?? 0) !== (arm === 'A' ? 0 : arm === 'B' ? 0.5 : 1) || world.cfg.budOnly) throw new Error('arm config is not what was asked');
  const memo: number[] = [];
  const cp = canon(world, memo, new Map());
  const founderPlans = new Set<number>();
  for (let p = 1; p < world.plans.length; p++) founderPlans.add(cp(p));
  const series: any[] = [];
  let residualMaxAbs = 0;
  let residualChecks = 0;
  const stat = new Map<number, { peakShare: number; peakStep: number; maxBodies: number; maxBig: number; firstSeen: number; lastSeen: number; firstOver10: number; samples: number; peakBodies: { size: number; mixed: boolean; places: [number, number][] }[] }>();
  while (world.step < steps) {
    world.stepOnce();
    const t = world.step;
    if (t % 100 === 0 || t === steps) {
      residualMaxAbs = Math.max(residualMaxAbs, Math.abs(world.census().residual));
      residualChecks++;
    }
    if ((t >= FROM && t % EVERY === 0) || t === steps) {
      if (series.length && series[series.length - 1].step === t) continue;
      const c = world.census();
      const bodies = bodiesOf(world, cp);
      const at = new Map<number, PlanAt>();
      const get = (p: number): PlanAt => { let v = at.get(p); if (!v) at.set(p, (v = { cells: 0, bodies: 0, big: 0 })); return v; };
      let mixed = 0;
      let multi = 0;
      for (const b of bodies) {
        for (const cell of b.cells) get(cp(world.pid[cell])).cells++;
        const v = get(b.plan);
        v.bodies++;
        if (b.cells.length >= BIG) v.big++;
        if (b.cells.length >= 2) (multi++, b.mixed && mixed++);
      }
      let newCells = 0;
      let liveNew = 0;
      let top: { plan: number; share: number } | null = null;
      for (const [p, v] of at) {
        if (founderPlans.has(p)) continue;
        liveNew++;
        newCells += v.cells;
        const share = v.cells / c.cells;
        if (!top || share > top.share) top = { plan: p, share };
        let s = stat.get(p);
        if (!s) stat.set(p, (s = { peakShare: 0, peakStep: 0, maxBodies: 0, maxBig: 0, firstSeen: t, lastSeen: t, firstOver10: 0, samples: 0, peakBodies: [] }));
        s.lastSeen = t;
        s.samples++;
        s.maxBodies = Math.max(s.maxBodies, v.bodies);
        s.maxBig = Math.max(s.maxBig, v.big);
        if (share > 0.1 && !s.firstOver10) s.firstOver10 = t;
        if (share > s.peakShare) {
          s.peakShare = share;
          s.peakStep = t;
          s.peakBodies = share >= NOTE_SHARE ? bodies.filter((b) => b.plan === p && b.cells.length >= 2).sort((x, y) => y.cells.length - x.cells.length || x.label - y.label).slice(0, 10).map((b) => ({ size: b.cells.length, mixed: b.mixed, places: b.places })) : [];
        }
      }
      series.push({
        step: t, cells: c.cells, bodies: c.bodies, largest: c.largest, meanBody: c.bodies ? c.cells / c.bodies : 0, singles: c.singles, releases: c.releases, divisions: c.divisions, splits: c.splits,
        releasesHeld: c.releasesHeld, residual: c.residual, bigBodies: bodies.filter((b) => b.cells.length >= BIG).length, mixedBodyShare: multi ? mixed / multi : 0, livePlans: at.size, liveNewPlans: liveNew,
        newPlanCellShare: newCells / c.cells, topNewPlan: top, plansMadeSoFar: world.plans.length - 1 - founderPlans.size,
      });
    }
  }
  cp(1); // bring the canon memo up to date
  const tag = `${arm}-s${seed}`;
  const scale = 6;
  const side = world.size * scale;
  const frame = new Uint8ClampedArray(side * side * 4);
  paintSoftRoam(world, 'plain', scale, 1, frame);
  writeFileSync(join(HERE, `world-frame-${tag}.png`), png(side, side, frame));

  // ---- the outline sheet at the end: new plans first, then the founder plans.
  const endBodies = bodiesOf(world, cp).filter((b) => b.cells.length >= BIG).sort((x, y) => y.cells.length - x.cells.length || x.label - y.label);
  const byPlan = new Map<number, Body[]>();
  for (const b of endBodies) byPlan.set(b.plan, [...(byPlan.get(b.plan) ?? []), b]);
  const newRowsAll = [...byPlan].filter(([p]) => !founderPlans.has(p)).sort((x, y) => y[1].length - x[1].length || x[0] - y[0]);
  const newRows = newRowsAll.slice(0, 10);
  const rows: [number, Body[]][] = [...newRows, ...[...founderPlans].sort((x, y) => x - y).map((p): [number, Body[]] => [p, byPlan.get(p) ?? []])];
  const rootOf = (p: number): number => { let q = p; while (world.planParent[q] !== 0) q = cp(world.planParent[q]); return q; };
  {
    const TILE = 78;
    const LEFT = 190;
    const cv = new Canvas(LEFT + 10 * TILE + 6, 6 + rows.length * TILE + 6);
    const cap: string[] = [`Outline sheet, arm ${arm}, seed ${seed}, step ${world.step} (planMut ${cfg.planMut}, planDup ${cfg.planDup ?? 'absent'}, budOnly ${cfg.budOnly === true}).`, `Rows: first the new plans (not among the founders) that hold a body of ${BIG}+ cells at the end, most such bodies first (${newRowsAll.length} such plans, ${newRows.length} shown); then the founder plans. Up to 10 bodies a row, largest first. Each tile is one body's lattice places, as stored (no turning), black on white.`, 'Row label: P = new plan, F = founder plan; after > the founder plan it descends from; N = bodies of 6+ cells. A red bar under a tile: the body holds cells of more than one plan (its row is the plan most of its cells hold).', ''];
    rows.forEach(([plan, bs], r) => {
      const y0 = 6 + r * TILE;
      const isNew = !founderPlans.has(plan);
      cv.text(isNew ? `P${plan}>F${rootOf(plan)}` : `F${plan}`, 6, y0 + 18, 3);
      cv.text(`N=${bs.length}`, 6, y0 + 42, 3);
      if (r === newRows.length && r > 0) cv.rect(0, y0 - 1, cv.w, 2, 120, 120, 120);
      cap.push(`row ${r + 1}: plan ${plan} (${isNew ? `new, from founder plan ${rootOf(plan)}` : 'founder plan'}), ${bs.length} bodies of ${BIG}+ cells, sizes shown: ${bs.slice(0, 10).map((b) => b.cells.length + (b.mixed ? '*' : '')).join(' ')}`);
      bs.slice(0, 10).forEach((b, i) => {
        drawPlaces(cv, LEFT + i * TILE, y0, TILE, b.places);
        if (b.mixed) cv.rect(LEFT + i * TILE + 8, y0 + TILE - 5, TILE - 16, 3, 220, 30, 30);
      });
    });
    writeFileSync(join(HERE, `world-outlines-${tag}.png`), png(cv.w, cv.h, cv.px));
    writeFileSync(join(HERE, `world-outlines-${tag}.txt`), cap.join('\n') + '\n');
  }

  // ---- new plans: table, lineages.
  const lineageOf = (p: number): LineStep[] => {
    const chain: LineStep[] = [];
    let q = p;
    while (world.planParent[q] !== 0) {
      const par = cp(world.planParent[q]);
      chain.unshift(lineStep(arm, world.plans[par], world.plans[q], q, par));
      q = par;
    }
    return chain;
  };
  const newPlans = [...stat].sort((x, y) => y[1].peakShare - x[1].peakShare).map(([plan, s]) => ({ plan, founder: rootOf(plan), depth: lineageOf(plan).length, peakShare: s.peakShare, peakStep: s.peakStep, maxBodies: s.maxBodies, maxBig: s.maxBig, firstSeen: s.firstSeen, lastSeen: s.lastSeen, samples: s.samples, firstOver10: s.firstOver10 || null }));
  const noted = newPlans.filter((n) => n.peakShare >= NOTE_SHARE).map((n) => ({ ...n, lineage: lineageOf(n.plan), entries: Array.from(world.plans[n.plan]) }));
  // Every plan ever made, by the sort of its last step (for the supply of each sort).
  const made = { raw: world.plans.length - 1 - founderPlans.size, distinct: 0, bySort: {} as Record<string, number> };
  for (let p = 1; p < world.plans.length; p++) {
    if (cp(p) !== p || founderPlans.has(p)) continue;
    made.distinct++;
    const s = lineStep(arm, world.plans[cp(world.planParent[p])], world.plans[p], p, cp(world.planParent[p])).sort;
    made.bySort[s] = (made.bySort[s] ?? 0) + 1;
  }
  // ---- the peak sheet: each noted plan's bodies at the sample where it held most cells.
  {
    const TILE = 78;
    const LEFT = 190;
    const cv = new Canvas(LEFT + 10 * TILE + 6, 6 + Math.max(1, noted.length) * TILE + 6);
    const cap: string[] = [`Peak sheet, arm ${arm}, seed ${seed}: each new plan that ever held ${100 * NOTE_SHARE} % of cells, drawn at the sample where it held most. Bodies of 2+ cells whose cells mostly hold the plan, largest first, up to 10. Red bar: a body of mixed plans.`, ''];
    noted.forEach((n, r) => {
      const y0 = 6 + r * TILE;
      const s = stat.get(n.plan)!;
      cv.text(`P${n.plan}>F${n.founder}`, 6, y0 + 18, 3);
      cv.text(`S${n.peakStep}`, 6, y0 + 42, 3);
      cap.push(`row ${r + 1}: plan ${n.plan} (from founder plan ${n.founder}) at step ${n.peakStep}, ${(100 * n.peakShare).toFixed(1)} % of cells; sizes shown: ${s.peakBodies.map((b) => b.size + (b.mixed ? '*' : '')).join(' ')}`);
      s.peakBodies.forEach((b, i) => {
        drawPlaces(cv, LEFT + i * TILE, y0, TILE, b.places);
        if (b.mixed) cv.rect(LEFT + i * TILE + 8, y0 + TILE - 5, TILE - 16, 3, 220, 30, 30);
      });
    });
    writeFileSync(join(HERE, `world-peak-${tag}.png`), png(cv.w, cv.h, cv.px));
    writeFileSync(join(HERE, `world-peak-${tag}.txt`), cap.join('\n') + '\n');
  }
  const planEntries: Record<number, number[]> = {};
  for (const p of founderPlans) planEntries[p] = Array.from(world.plans[p]);
  for (const n of noted) { planEntries[n.plan] = n.entries; for (const s of n.lineage) planEntries[s.plan] = Array.from(world.plans[s.plan]); }
  const fam: Record<number, number> = {};
  for (let c = 0; c < world.cap; c++) if (world.alive[c]) fam[world.fam[c]] = (fam[world.fam[c]] ?? 0) + 1;
  const mean = (k: string): number => series.reduce((s, x) => s + x[k], 0) / series.length;
  const out = {
    arm, seed, steps, wallSeconds: Math.round((Date.now() - t0) / 1000), config: cfg, founderPlans: [...founderPlans], plansMade: made,
    residualMaxAbs, residualChecks, sampling: { from: FROM, every: EVERY, samples: series.length },
    means: { cells: mean('cells'), bodies: mean('bodies'), largest: mean('largest'), meanBody: mean('meanBody'), bigBodies: mean('bigBodies'), livePlans: mean('livePlans'), liveNewPlans: mean('liveNewPlans'), newPlanCellShare: mean('newPlanCellShare'), mixedBodyShare: mean('mixedBodyShare'), largestMax: Math.max(...series.map((s) => s.largest)) },
    final: series[series.length - 1], familiesAtEnd: fam,
    newPlansSeenAtSamples: newPlans.length, newPlansEver5Bodies: newPlans.filter((n) => n.maxBodies >= 5).length, newPlansEver5BigBodies: newPlans.filter((n) => n.maxBig >= 5).length,
    newPlansOver10pct: newPlans.filter((n) => n.firstOver10), newPlans, notedPlans: noted, planEntries,
    endSheetRows: rows.map(([plan, bs]) => ({ plan, founder: founderPlans.has(plan), bodies: bs.length, sizes: bs.slice(0, 10).map((b) => b.cells.length) })), series,
  };
  writeFileSync(join(HERE, `world-run-${tag}.json`), JSON.stringify(out));
  console.log(`${tag}: ${steps} steps in ${out.wallSeconds}s, residual max ${residualMaxAbs}, cells ${out.final.cells}, plans made ${made.raw} (${made.distinct} distinct), noted ${noted.length}`);
  grow(arm, seed);
}

function report(): void {
  const runs: any[] = [];
  for (const arm of ['A', 'B', 'C']) for (const seed of [1, 2]) {
    const f = join(HERE, `world-run-${arm}-s${seed}.json`);
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    const g = join(HERE, `world-grown-${arm}-s${seed}.json`);
    r.grown = existsSync(g) ? JSON.parse(readFileSync(g, 'utf8')) : [];
    runs.push(r);
  }
  writeFileSync(join(HERE, 'world-results.json'), JSON.stringify({ note: 'Duplicate and diverge probe 2026-12-25, world runs; see WORLD-RESULTS.md. Shares are 0..1. Samples every 500 steps from 6000 plus the final state. planMut 0.05 in every arm (the page uses 0.01).', runs }, null, 1));
  const pc = (x: number) => (100 * x).toFixed(1) + ' %';
  const L: string[] = [];
  L.push('| arm | seed | plans made (addPlan calls) / distinct | by sort of error | new plans seen at a sample | ever 5+ bodies (any size) / 5+ bodies of 6+ cells | ever 2 % of cells | over 10 % of cells | cells on new plans: mean / end |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) L.push(`| ${r.arm} | ${r.seed} | ${r.plansMade.raw} / ${r.plansMade.distinct} | ${Object.entries(r.plansMade.bySort).map(([k, v]) => `${v} ${k}`).join('; ')} | ${r.newPlansSeenAtSamples} | ${r.newPlansEver5Bodies} / ${r.newPlansEver5BigBodies} | ${r.notedPlans.length} | ${r.newPlansOver10pct.length ? r.newPlansOver10pct.map((n: any) => `plan ${n.plan} from step ${n.firstOver10}`).join('; ') : 'none'} | ${pc(r.means.newPlanCellShare)} / ${pc(r.final.newPlanCellShare)} |`);
  L.push('', 'Top new plans by peak share of cells (up to 5 per run):', '', '| arm | seed | plan | founder plan it descends from | steps from it | peak share | at step | most bodies at a sample (any / 6+ cells) | seen from - to | grown alone: founder cells -> plan cells | same grown outline as its founder plan |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) for (const n of r.newPlans.slice(0, 5)) {
    const g = r.grown.find((x: any) => x.plan === n.plan);
    L.push(`| ${r.arm} | ${r.seed} | ${n.plan} | ${n.founder} | ${n.depth} | ${pc(n.peakShare)} | ${n.peakStep} | ${n.maxBodies} / ${n.maxBig} | ${n.firstSeen} - ${n.lastSeen} | ${g ? `${g.chain[0].cells} -> ${g.chain[g.chain.length - 1].neverStops ? 'never stops' : g.chain[g.chain.length - 1].cells}` : 'not grown (under 2 %)'} | ${g ? (g.chain[g.chain.length - 1].sameOutlineAsFounder ? 'yes' : 'no') : ''} |`);
  }
  L.push('', 'Lineages of the new plans that ever held 2 % of cells:', '');
  for (const r of runs) for (const n of r.notedPlans) {
    const g = r.grown.find((x: any) => x.plan === n.plan);
    L.push(`- ${r.arm} seed ${r.seed}, plan ${n.plan} (peak ${pc(n.peakShare)} at ${n.peakStep}), from founder plan ${n.founder}:`);
    n.lineage.forEach((s: LineStep, i: number) => L.push(`  - plan ${s.parent} -> ${s.plan}: ${s.sort}. ${s.what}.${g ? ` Grown alone: ${g.chain[i].cells} -> ${g.chain[i + 1].neverStops ? 'never stops (cell limit reached)' : g.chain[i + 1].cells} cells${g.chain[i].outline === g.chain[i + 1].outline ? ', same outline' : ', outline changed'}.` : ''}`));
  }
  L.push('', '| arm | seed | cells: mean / end | bodies: mean / end | bodies of 6+ cells: mean | largest: mean / max / end | mean body: mean / end | divisions | releases | partings (splits) | releases held | live plans: mean / end | residual, max abs | wall s |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const s = r.means;
    const f = r.final;
    L.push(`| ${r.arm} | ${r.seed} | ${s.cells.toFixed(1)} / ${f.cells} | ${s.bodies.toFixed(1)} / ${f.bodies} | ${s.bigBodies.toFixed(1)} | ${s.largest.toFixed(1)} / ${s.largestMax} / ${f.largest} | ${s.meanBody.toFixed(2)} / ${f.meanBody.toFixed(2)} | ${f.divisions} | ${f.releases} | ${f.splits} | ${f.releasesHeld} | ${s.livePlans.toFixed(1)} / ${f.livePlans} | ${r.residualMaxAbs} (${r.residualChecks} checks) | ${r.wallSeconds} |`);
  }
  L.push('', 'Thirds of the run (mean cells / mean bodies / mean largest / releases in the third / partings in the third), from the samples:', '', '| arm | seed | steps 6,000-16,000 | 16,500-26,000 | 26,500-36,000 |', '| --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const cut = (a: number, b: number) => {
      const v = r.series.filter((x: any) => x.step >= a && x.step <= b);
      if (!v.length) return 'n/a';
      const m = (k: string) => v.reduce((q: number, x: any) => q + x[k], 0) / v.length;
      return `${m('cells').toFixed(0)} / ${m('bodies').toFixed(0)} / ${m('largest').toFixed(1)} / ${v[v.length - 1].releases - v[0].releases} / ${v[v.length - 1].splits - v[0].splits}`;
    };
    L.push(`| ${r.arm} | ${r.seed} | ${cut(6000, 16000)} | ${cut(16500, 26000)} | ${cut(26500, 36000)} |`);
  }
  writeFileSync(join(HERE, 'world-tables.md'), L.join('\n') + '\n');
  console.log(L.join('\n'));
}

const [cmd, a, b, c] = process.argv.slice(2);
if (cmd === 'run') run(a, Number(b), c ? Number(c) : 36000);
else if (cmd === 'grow') grow(a, Number(b));
else if (cmd === 'report') report();
else if (cmd === 'selfcheck') {
  // Grow the three founder plans alone: the bodies start says 25, 21 and 23 cells.
  const o = options('A', 1);
  const w = foundSoftRoam(o);
  for (let p = 1; p < w.plans.length; p++) { const g = growAlone(softRoamConfig(o), w.plans[p]); console.log(`founder plan ${p}: ${g.cells} cells, last change ${g.lastChange}, steps ${g.steps}, released ${g.released}, residual ${g.residual}\n${ascii(g.places, g.founderPlace)}`); }
} else console.log('usage: dup-world.ts run <A|B|C> <seed> [steps] | grow <A|B|C> <seed> | report | selfcheck');
