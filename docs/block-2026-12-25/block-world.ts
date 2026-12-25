/**
 * Blocked tile probe (2026-12-25), 2D Soft Roam, seen seeds, the world runs. Exploratory; no kernel code here.
 * Copied and adapted from docs/dup-2026-12-25/dup-world.ts (runs, sampling, PNG encoder, frames, outline, peak and grown-alone sheets).
 *
 *   node docs/block-2026-12-25/block-world.ts run <A|B> <seed> [steps=36000]   one run: world-run-*.json, world-steps-*.json, world-frame-*.png, world-outlines-*, world-peak-*, world-grown-*, and in arm B world-wraps-*
 *   node docs/block-2026-12-25/block-world.ts grow <A|B> <seed>                redo the grown outlines from world-run-*.json
 *   node docs/block-2026-12-25/block-world.ts report                           merge into world-results.json and world-tables.md
 *   node docs/block-2026-12-25/block-world.ts selfcheck                        the counting hooks leave the digest alone; founder plans grown alone
 *
 * Arms (both the `bodies` start, planMut 0.05): A = planBlock 'carried' (the table is copied and changed, never read); B = planBlock 'on'.
 * Blocked cells are counted exactly, every step, by wrapping the kernel's private `spotOf` and `blockedAt` on the world object at run time
 * (the wrappers call the originals and only read; `selfcheck` shows the digests are the same with and without them).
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
const SENSE = 717; // the kernel's SENSE (not exported): a spot is blocked by a cell nearer than this
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
const WRAP_WAIT = 600; // a blocked switch is followed for this many steps
const VIEW_R = 6; // the wrap pictures show cells within this many tiles of the blocked cell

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
  B: ['## ', '# #', '## ', '# #', '## '], A: [' # ', '# #', '###', '# #', '# #'],
  '=': ['   ', '###', '   ', '###', '   '], ' ': ['   ', '   ', '   ', '   ', '   '],
};

// ------------------------------------------------------------------ reading the world

interface Body { label: number; cells: number[]; plan: number; mixed: boolean; places: [number, number][] }

/** Plans with the same 16 entries and the same 16 blocked modes are one plan (in both arms, so arm A's silent tables are told apart too): the lowest plan number with those entries stands for all (addPlan does not merge equal plans). */
function canon(world: SoftRoamWorld, memo: number[], byKey: Map<string, number>): (pid: number) => number {
  return (pid) => {
    for (let p = memo.length; p < world.plans.length; p++) {
      const key = Array.from(world.plans[p]).join(',') + '|' + Array.from(world.planBlocked[p]).join(',');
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

/** One step of a lineage: what changed between a plan and the plan it was copied from: one field of one entry, or one blocked mode. */
function lineStep(parent: ArrayLike<number>, child: ArrayLike<number>, pb: ArrayLike<number>, cb: ArrayLike<number>, plan: number, parentId: number): LineStep {
  const changed: number[] = [];
  const blk: number[] = [];
  for (let m = 0; m < 16; m++) { if (parent[m] !== child[m]) changed.push(m); if (pb[m] !== cb[m]) blk.push(m); }
  if (changed.length + blk.length !== 1) return { plan, parent: parentId, mode: -1, from: 0, to: 0, sort: 'unknown', what: `${changed.length} entries and ${blk.length} blocked modes differ` };
  if (blk.length === 1) {
    const m = blk[0];
    return { plan, parent: parentId, mode: m, from: pb[m], to: cb[m], sort: 'blocked-mode error', what: `mode ${m}: blocked mode ${pb[m]}->${cb[m]}${pb[m] === m ? ' (was the old wait)' : ''}; mode ${m} is (${entryWords(child[m])}), mode ${cb[m]} is (${entryWords(child[cb[m]])})` };
  }
  const m = changed[0];
  const pa = parts(parent[m]);
  const pc = parts(child[m]);
  const diff: string[] = [];
  for (let f = 0; f < 5; f++) if (pa[f] !== pc[f]) diff.push(`${FIELDS[f]} ${pa[f]}->${pc[f]}`);
  return { plan, parent: parentId, mode: m, from: parent[m], to: child[m], sort: 'field error', what: `mode ${m}: ${diff.join(', ')}` };
}
const nBlk = (b: ArrayLike<number>): number => { let n = 0; for (let m = 0; m < 16; m++) if (b[m] !== m) n++; return n; };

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
function growAlone(base: SoftRoamConfig, entries: ArrayLike<number>, startMode = 0, blocked?: ArrayLike<number>): Grown {
  const cfg: SoftRoamConfig = { ...base, size: 64, matter: 1_000_000, maxCells: 1024, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveCost: 0, life: undefined, compost: undefined, turnMax: 0, winterCost: undefined };
  const w = new SoftRoamWorld(cfg);
  const plan = w.addPlan(entries, 0, blocked); // base carries planBlock, so in arm B the still world reads the plan's blocked modes too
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
    if (!g) memo.set(p, (g = growAlone(base, run.planEntries[p], 0, run.planBlocked[p])));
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
      const alts = g.releasedModes.filter((m) => m !== 0).map((m) => ({ mode: m, g: growAlone(base, run.planEntries[p], m, run.planBlocked[p]) }));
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
  if (arm === 'A') return { start: 'bodies', seed, planMut: PLAN_MUT, overrides: { planBlock: 'carried' } };
  if (arm === 'B') return { start: 'bodies', seed, planMut: PLAN_MUT, overrides: { planBlock: 'on' } };
  throw new Error(`arm ${arm}?`);
}

interface PlanAt { cells: number; bodies: number; big: number }

// ------------------------------------------------------------------ counting blocked cells, and following a blocked switch

/** Cells near one cell, in tiles from it: its own body, the others, the spot that was blocked, the new cell. Real positions. */
interface Snap { step: number; own: [number, number][]; others: [number, number][]; spot: [number, number]; near: [number, number][]; newCell?: [number, number] }
interface Pend { step: number; cid: number; c: number; plan: number; m: number; bm: number; d0: number; place: [number, number]; blocker: string; bodyBefore: number; before: Snap }
interface Wrap { step: number; plan: number; m: number; bm: number; blocker: string; bodyBefore: number; bodyAfter: number; atStep: number; direct: boolean; spotThen: string; kind: string; place: [number, number]; newPlace: [number, number]; before: Snap; after: Snap }

function watch(world: SoftRoamWorld, arm: string, cp: (pid: number) => number) {
  const W = world as any;
  const span = world.span;
  const dl = (a: number, b: number): number => { let d = a - b; if (d > span / 2) d -= span; else if (d < -span / 2) d += span; return d; };
  const k = {
    tried: 0, blocked: 0, episodes: 0, byOther: 0, byOwnOnly: 0, byNewbornOnly: 0, changedMode: 0, changedEpisodes: 0, changedToRest: 0, firstChangeStep: 0,
    followed: 0, chained: 0, keptElsewhere: 0, keptElsewhereDirect: 0, keptElsewhereSpotStillBlocked: 0, keptElsewhereDirectOtherBody: 0, keptSamePlace: 0, released: 0, died: 0, noDivision: 0,
  };
  const blockedByPlan = new Map<number, number>();
  const changedByPlan = new Map<number, number>();
  const lastBlocked = new Map<number, number>();
  const pending = new Map<number, Pend>();
  const wraps: Wrap[] = [];
  const releases: Wrap[] = [];
  const idle: Wrap[] = [];
  const outcomes: { p: Pend; kind: string; to: number }[] = [];
  let lastC = -1;
  let lastD = 0;
  let free: { c: number; div: number; rel: number } | null = null;
  const origSpot = W.spotOf;
  const origBlocked = W.blockedAt;

  const snap = (c: number, sx: number, sy: number, to = -1): Snap => {
    const own: [number, number][] = [];
    const others: [number, number][] = [];
    const near: [number, number][] = [];
    const cx = world.x[c];
    const cy = world.y[c];
    const l = world.body[c];
    let newCell: [number, number] | undefined;
    for (let b = 0; b < world.cap; b++) {
      if (!world.alive[b]) continue;
      const dx = dl(world.x[b], cx) / SOFT_U;
      const dy = dl(world.y[b], cy) / SOFT_U;
      if (Math.abs(dx) > VIEW_R + 0.5 || Math.abs(dy) > VIEW_R + 0.5) continue;
      if (b === to) { newCell = [dx, dy]; continue; }
      (world.body[b] === l ? own : others).push([dx, dy]);
      const ex = dl(world.x[b], sx);
      const ey = dl(world.y[b], sy);
      if (ex * ex + ey * ey < SENSE * SENSE) near.push([dx, dy]);
    }
    return { step: world.step, own, others, spot: [dl(sx, cx) / SOFT_U, dl(sy, cy) / SOFT_U], near, newCell };
  };

  const resolveFree = (): void => {
    if (!free) return;
    const f = free;
    free = null;
    if (world.divisions === f.div) return; // a held release: nothing was made
    const p = pending.get(world.cid[f.c]);
    if (!p || p.c !== f.c) return;
    const births = world.events.births;
    outcomes.push({ p, kind: world.releases > f.rel ? 'release' : 'kept', to: births[births.length - 1] });
    pending.delete(p.cid);
  };

  W.spotOf = function (c: number, d: number) { lastC = c; lastD = d; return origSpot.call(this, c, d); };
  W.blockedAt = function (px: number, py: number, lv: number) {
    resolveFree();
    const r: boolean = origBlocked.call(this, px, py, lv);
    const c = lastC;
    k.tried++;
    if (!r) { free = { c, div: world.divisions, rel: world.releases }; return r; }
    k.blocked++;
    const t = world.step + 1; // the step being made
    const cid = world.cid[c];
    const fresh = lastBlocked.get(cid) !== t - 1;
    lastBlocked.set(cid, t);
    if (fresh) k.episodes++;
    // What is in the way: live cells nearer the spot than SENSE (the kernel's own test), by body; none means a daughter made earlier this step.
    let own = false;
    let other = false;
    const ts: Int32Array = W.around(px >>> 10, py >>> 10);
    for (let ti = 0; ti < 9; ti++) for (let b = W.head[ts[ti]]; b >= 0; b = W.nextInTile[b]) {
      if (!world.alive[b] || (W.depthN > 0 && world.level[b] !== lv)) continue;
      const dx = dl(px, world.x[b]);
      const dy = dl(py, world.y[b]);
      if (dx * dx + dy * dy >= SENSE * SENSE) continue;
      if (world.body[b] === world.body[c]) own = true; else other = true;
    }
    const blocker = other ? 'another body' : own ? 'its own body' : 'a daughter made this step';
    if (other) k.byOther++; else if (own) k.byOwnOnly++; else k.byNewbornOnly++;
    const pid = world.pid[c];
    const plan = cp(pid);
    blockedByPlan.set(plan, (blockedByPlan.get(plan) ?? 0) + 1);
    const m = world.mode[c];
    const bm = world.planBlocked[pid][m];
    if (bm !== m) {
      // Arm B: the kernel moves the cell to mode bm now. Arm A: the same table entry, never read (counted as the silent twin).
      k.changedMode++;
      if (fresh) k.changedEpisodes++;
      if (!k.firstChangeStep) k.firstChangeStep = t;
      if ((world.plans[pid][bm] & 15) === 8) k.changedToRest++;
      changedByPlan.set(plan, (changedByPlan.get(plan) ?? 0) + 1);
      if (arm === 'B') {
        if (pending.has(cid)) k.chained++;
        else {
          k.followed++;
          pending.set(cid, { step: t, cid, c, plan, m, bm, d0: lastD, place: [world.gx[c] + DX[lastD], world.gy[c] + DY[lastD]], blocker, bodyBefore: world.bodySize[world.body[c]], before: snap(c, px, py) });
        }
      }
    }
    return r;
  };

  /** Call after every step. */
  const after = (): void => {
    resolveFree();
    const t = world.step;
    for (const o of outcomes) {
      const p = o.p;
      const c = p.c;
      // Where the blocked spot is now, by the kernel's own rule for the cell and the direction it was blocked in.
      origSpot.call(world, c, p.d0);
      const sx: number = W.spot[2];
      const sy: number = W.spot[3];
      const sn = snap(c, sx, sy, o.to);
      const newPlace: [number, number] = [world.gx[o.to], world.gy[o.to]];
      let held = false;
      for (let b = 0; b < world.cap; b++) if (world.alive[b] && world.body[b] === world.body[c] && world.gx[b] === p.place[0] && world.gy[b] === p.place[1]) held = true;
      const same = o.kind === 'kept' && newPlace[0] === p.place[0] && newPlace[1] === p.place[1];
      const spotThen = held ? 'held by the body' : sn.near.length ? 'still blocked' : 'free';
      const direct = world.made[o.to] === p.bm;
      const w: Wrap = { step: p.step, plan: p.plan, m: p.m, bm: p.bm, blocker: p.blocker, bodyBefore: p.bodyBefore, bodyAfter: world.bodySize[world.body[c]], atStep: t, direct, spotThen, kind: o.kind, place: p.place, newPlace, before: p.before, after: sn };
      if (o.kind === 'release') { k.released++; if (releases.length < 60) releases.push(w); }
      else if (same) k.keptSamePlace++;
      else {
        k.keptElsewhere++;
        if (direct) k.keptElsewhereDirect++;
        if (spotThen === 'still blocked') k.keptElsewhereSpotStillBlocked++;
        if (direct && p.blocker === 'another body') k.keptElsewhereDirectOtherBody++;
        if (wraps.length < 4000) wraps.push(w);
      }
    }
    outcomes.length = 0;
    if (t % 50 === 0) for (const [cid, p] of pending) {
      if (!world.alive[p.c] || world.cid[p.c] !== cid) { k.died++; pending.delete(cid); }
      else if (t - p.step > WRAP_WAIT) {
        // Nothing made in the wait: keep the cell's surroundings now, for the "nearest thing" picture.
        k.noDivision++;
        pending.delete(cid);
        origSpot.call(world, p.c, p.d0);
        if (idle.length < 60) idle.push({ step: p.step, plan: p.plan, m: p.m, bm: p.bm, blocker: p.blocker, bodyBefore: p.bodyBefore, bodyAfter: world.bodySize[world.body[p.c]], atStep: t, direct: false, spotThen: `the cell is in mode ${world.mode[p.c]}`, kind: 'nothing', place: p.place, newPlace: p.place, before: p.before, after: snap(p.c, W.spot[2], W.spot[3]) });
      }
    }
  };
  return { k, blockedByPlan, changedByPlan, wraps, releases, idle, after, pendingLeft: () => pending.size };
}

/** One before-and-after pair per tile: the blocked cell's body black, other bodies light grey, the blocked cell blue, the blocked spot a red frame, what blocked it orange, the new cell green. */
function drawWraps(tag: string, title: string, picks: Wrap[], note: string): void {
  const S = 15; // pixels a tile
  const PAN = (2 * VIEW_R + 1) * S;
  const TW = 2 * PAN + 30;
  const TH = PAN + 34;
  const COLS = 3;
  const rowsN = Math.max(1, Math.ceil(picks.length / COLS));
  const cv = new Canvas(8 + COLS * TW, 8 + rowsN * TH);
  const cap: string[] = [title, note, `Each tile is one moment, two panels: left, the step the cell was found blocked and changed mode; right, the step it next made a kept daughter. ${2 * VIEW_R + 1} tiles across, centred on the blocked cell, real positions (not lattice places), up is up on the world frame.`, 'Black: cells of the blocked cell\'s body. Light grey: cells of other bodies. Blue: the blocked cell. Red frame: the spot its daughter was to go (the same lattice direction, as the kernel places it at that step). Orange: the cells nearer that spot than the blocking distance. Green: the new cell (right panel).', 'Label: T<step blocked> P<plan>, then +<steps until the new cell>.', ''];
  const dot = (x0: number, y0: number, p: [number, number], r: number, col: [number, number, number]): void => {
    const cx = x0 + Math.round((p[0] + VIEW_R + 0.5) * S);
    const cy = y0 + Math.round((p[1] + VIEW_R + 0.5) * S);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1 && cx + i >= x0 && cx + i < x0 + PAN && cy + j >= y0 && cy + j < y0 + PAN) cv.rect(cx + i, cy + j, 1, 1, col[0], col[1], col[2]);
  };
  const frame = (x0: number, y0: number, p: [number, number]): void => {
    const cx = x0 + Math.round((p[0] + VIEW_R + 0.5) * S);
    const cy = y0 + Math.round((p[1] + VIEW_R + 0.5) * S);
    const r = 7;
    cv.rect(cx - r, cy - r, 2 * r + 1, 2, 225, 30, 30); cv.rect(cx - r, cy + r - 1, 2 * r + 1, 2, 225, 30, 30);
    cv.rect(cx - r, cy - r, 2, 2 * r + 1, 225, 30, 30); cv.rect(cx + r - 1, cy - r, 2, 2 * r + 1, 225, 30, 30);
  };
  const panel = (x0: number, y0: number, sn: Snap): void => {
    cv.rect(x0, y0, PAN, PAN, 246, 246, 246);
    for (const p of sn.others) dot(x0, y0, p, 5, [176, 176, 176]);
    for (const p of sn.own) dot(x0, y0, p, 5, [0, 0, 0]);
    for (const p of sn.near) dot(x0, y0, p, 5, [240, 140, 20]);
    dot(x0, y0, [0, 0], 5, [40, 90, 220]);
    if (sn.newCell) dot(x0, y0, sn.newCell, 5, [30, 170, 60]);
    frame(x0, y0, sn.spot);
  };
  picks.forEach((w, i) => {
    const x0 = 8 + (i % COLS) * TW;
    const y0 = 8 + Math.floor(i / COLS) * TH;
    panel(x0, y0, w.before);
    panel(x0 + PAN + 8, y0, w.after);
    cv.text(`T${w.step} P${w.plan} +${w.atStep - w.step}`, x0 + 2, y0 + PAN + 6, 3);
    cap.push(`tile ${i + 1}: step ${w.step}, plan ${w.plan}, a cell in mode ${w.m} blocked by ${w.blocker} went to mode ${w.bm}; body of ${w.bodyBefore} cells. ${w.kind === 'nothing' ? `It made no daughter up to step ${w.atStep} (${w.atStep - w.step} steps later), when ${w.spotThen}, the spot it was blocked at is ${w.after.near.length ? 'still blocked' : 'not blocked'} and its body has ${w.bodyAfter} cells.` : `${w.kind === 'release' ? 'It released a daughter (a new body)' : `It made a kept daughter at lattice place (${w.newPlace}) instead of (${w.place})`} at step ${w.atStep} (${w.atStep - w.step} steps later${w.direct ? ', by the mode it was sent to' : ', after passing through other modes'}); the blocked spot was then ${w.spotThen}; body of ${w.bodyAfter} cells.`} In view: left ${w.before.own.length} own and ${w.before.others.length} other cells, right ${w.after.own.length + (w.kind === 'kept' ? 1 : 0)} own and ${w.after.others.length + (w.kind === 'release' ? 1 : 0)} other cells.`);
  });
  if (!picks.length) cv.text('0', 8, 8, 3);
  writeFileSync(join(HERE, `world-wraps-${tag}.png`), png(cv.w, cv.h, cv.px));
  writeFileSync(join(HERE, `world-wraps-${tag}.txt`), cap.join('\n') + '\n');
}

/** Pick and draw the wrap pairs of one arm B run. */
function wrapSheet(tag: string, seed: number, wt: ReturnType<typeof watch>, what = `Wrap pairs, arm B, seed ${seed}`): any {
  const pick = (list: Wrap[]): Wrap[] => [...list].sort((x, y) => y.bodyAfter - x.bodyAfter || x.step - y.step).slice(0, 12).sort((x, y) => x.step - y.step);
  const strict = wt.wraps.filter((w) => w.direct && w.blocker === 'another body');
  const loose = wt.wraps.filter((w) => w.direct);
  let picks: Wrap[];
  let rule: string;
  if (strict.length) { picks = pick(strict); rule = `Shown: of the ${strict.length} moments where the blocker was another body and the new cell was made by the very mode the cell was sent to, the ${picks.length} with the largest body afterwards, in time order.`; }
  else if (loose.length) { picks = pick(loose); rule = `NO moment had another body as the blocker. Shown instead: of the ${loose.length} moments where a cell blocked by its own body (or by a daughter made that step) changed mode and that mode made a kept daughter elsewhere, the ${picks.length} with the largest body afterwards.`; }
  else if (wt.wraps.length) { picks = pick(wt.wraps); rule = `NO moment where the mode a cell was sent to made the new cell. Shown instead (the nearest thing): ${picks.length} of the ${wt.wraps.length} moments where the cell made a kept daughter elsewhere later, after passing through other modes.`; }
  else if (!wt.releases.length) { picks = wt.idle.slice(0, 12); rule = `NO moment where a blocked cell changed mode and then made a daughter of any sort within ${WRAP_WAIT} steps. Shown instead (the nearest thing): ${picks.length} of the ${wt.idle.length} moments where it changed mode and then made nothing; the right panel is the same cell about ${WRAP_WAIT} steps later (no green cell: nothing was made).`; }
  else { picks = wt.releases.slice(0, 12); rule = `NO moment where a blocked cell changed mode and then made a kept daughter anywhere else. Shown instead (the nearest thing): ${picks.length} moments where it then released a daughter (a new body).`; }
  drawWraps(tag, `${what}: ${wt.k.changedMode} times a blocked cell changed mode; ${wt.k.followed} followed; ${wt.k.keptElsewhere} then made a kept daughter at another lattice place (${wt.k.keptElsewhereDirect} by the mode it was sent to, ${wt.k.keptElsewhereDirectOtherBody} of those blocked by another body).`, picks, rule);
  return { rule, picks: picks.map((w) => ({ ...w, before: undefined, after: undefined })), all: wt.wraps.map((w) => ({ step: w.step, plan: w.plan, m: w.m, bm: w.bm, blocker: w.blocker, atStep: w.atStep, direct: w.direct, spotThen: w.spotThen, bodyBefore: w.bodyBefore, bodyAfter: w.bodyAfter })).slice(0, 500) };
}

function run(arm: string, seed: number, steps: number): void {
  const t0 = Date.now();
  const o = options(arm, seed);
  const world = foundSoftRoam(o);
  const cfg = softRoamConfig(o);
  if (world.cfg.planMut !== PLAN_MUT || world.cfg.planBlock !== (arm === 'A' ? 'carried' : 'on') || world.cfg.planDup || world.cfg.budOnly) throw new Error('arm config is not what was asked');
  const memo: number[] = [];
  const cp = canon(world, memo, new Map());
  const founderPlans = new Set<number>();
  for (let p = 1; p < world.plans.length; p++) founderPlans.add(cp(p));
  const wt = watch(world, arm, cp);
  const series: any[] = [];
  const digests: number[] = [];
  const cellsAt: number[] = [];
  let residualMaxAbs = 0;
  let residualChecks = 0;
  const stat = new Map<number, { peakShare: number; peakStep: number; maxBodies: number; maxBig: number; firstSeen: number; lastSeen: number; firstOver10: number; samples: number; shareSum: number; peakBodies: { size: number; mixed: boolean; places: [number, number][] }[] }>();
  while (world.step < steps) {
    world.stepOnce();
    wt.after();
    const t = world.step;
    digests.push(world.digest());
    cellsAt.push((world as any).liveN);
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
      let blkCells = 0;
      let liveNew = 0;
      let liveBlk = 0;
      let top: { plan: number; share: number } | null = null;
      for (const [p, v] of at) {
        if (founderPlans.has(p)) continue;
        liveNew++;
        newCells += v.cells;
        if (nBlk(world.planBlocked[p]) > 0) (liveBlk++, (blkCells += v.cells));
        const share = v.cells / c.cells;
        if (!top || share > top.share) top = { plan: p, share };
        let s = stat.get(p);
        if (!s) stat.set(p, (s = { peakShare: 0, peakStep: 0, maxBodies: 0, maxBig: 0, firstSeen: t, lastSeen: t, firstOver10: 0, samples: 0, shareSum: 0, peakBodies: [] }));
        s.lastSeen = t;
        s.samples++;
        s.shareSum += share;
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
        newPlanCellShare: newCells / c.cells, blkPlanCellShare: blkCells / c.cells, liveBlkPlans: liveBlk, topNewPlan: top, plansMadeSoFar: world.plans.length - 1 - founderPlans.size,
        blockedSoFar: wt.k.blocked, triedSoFar: wt.k.tried, changedModeSoFar: wt.k.changedMode,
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
  writeFileSync(join(HERE, `world-steps-${tag}.json`), JSON.stringify({ note: 'per step 1..N: the world digest and the live cell count', digest: digests, cells: cellsAt }));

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
    const cap: string[] = [`Outline sheet, arm ${arm}, seed ${seed}, step ${world.step} (planMut ${cfg.planMut}, planBlock ${cfg.planBlock}).`, `Rows: first the new plans (not among the founders) that hold a body of ${BIG}+ cells at the end, most such bodies first (${newRowsAll.length} such plans, ${newRows.length} shown); then the founder plans. Up to 10 bodies a row, largest first. Each tile is one body's lattice places, as stored (no turning), black on white.`, 'Row label: P = new plan, F = founder plan; after > the founder plan it descends from; N = bodies of 6+ cells; B<n> = the plan has n blocked modes that are not the old wait (read in arm B, silent in arm A). A red bar under a tile: the body holds cells of more than one plan (its row is the plan most of its cells hold).', ''];
    rows.forEach(([plan, bs], r) => {
      const y0 = 6 + r * TILE;
      const isNew = !founderPlans.has(plan);
      const nb = nBlk(world.planBlocked[plan]);
      cv.text(isNew ? `P${plan}>F${rootOf(plan)}` : `F${plan}`, 6, y0 + 18, 3);
      cv.text(`N=${bs.length}${nb ? ` B${nb}` : ''}`, 6, y0 + 42, 3);
      if (r === newRows.length && r > 0) cv.rect(0, y0 - 1, cv.w, 2, 120, 120, 120);
      cap.push(`row ${r + 1}: plan ${plan} (${isNew ? `new, from founder plan ${rootOf(plan)}, ${nb} changed blocked modes` : 'founder plan'}), ${bs.length} bodies of ${BIG}+ cells, sizes shown: ${bs.slice(0, 10).map((b) => b.cells.length + (b.mixed ? '*' : '')).join(' ')}`);
      bs.slice(0, 10).forEach((b, i) => {
        drawPlaces(cv, LEFT + i * TILE, y0, TILE, b.places);
        if (b.mixed) cv.rect(LEFT + i * TILE + 8, y0 + TILE - 5, TILE - 16, 3, 220, 30, 30);
      });
    });
    writeFileSync(join(HERE, `world-outlines-${tag}.png`), png(cv.w, cv.h, cv.px));
    writeFileSync(join(HERE, `world-outlines-${tag}.txt`), cap.join('\n') + '\n');
  }

  // ---- new plans: table, lineages.
  const stepOf = (q: number): LineStep => { const par = cp(world.planParent[q]); return lineStep(world.plans[par], world.plans[q], world.planBlocked[par], world.planBlocked[q], q, par); };
  const lineageOf = (p: number): LineStep[] => {
    const chain: LineStep[] = [];
    let q = p;
    while (world.planParent[q] !== 0) {
      const st = stepOf(q);
      chain.unshift(st);
      q = st.parent;
    }
    return chain;
  };
  const newPlans = [...stat].sort((x, y) => y[1].peakShare - x[1].peakShare).map(([plan, s]) => ({ plan, founder: rootOf(plan), depth: lineageOf(plan).length, blockedChanged: nBlk(world.planBlocked[plan]), lastError: stepOf(plan).sort, peakShare: s.peakShare, peakStep: s.peakStep, meanShare: s.shareSum / series.length, maxBodies: s.maxBodies, maxBig: s.maxBig, firstSeen: s.firstSeen, lastSeen: s.lastSeen, samples: s.samples, firstOver10: s.firstOver10 || null, blockedCount: wt.blockedByPlan.get(plan) ?? 0, changedModeCount: wt.changedByPlan.get(plan) ?? 0 }));
  const noted = newPlans.filter((n) => n.peakShare >= NOTE_SHARE).map((n) => ({ ...n, lineage: lineageOf(n.plan), entries: Array.from(world.plans[n.plan]), blocked: Array.from(world.planBlocked[n.plan]) }));
  // Every plan ever made, by the sort of its last step, and how many carry a changed blocked mode anywhere in their table.
  const made = { raw: world.plans.length - 1 - founderPlans.size, distinct: 0, withBlockedChange: 0, bySort: {} as Record<string, number> };
  const allNew: any[] = [];
  for (let p = 1; p < world.plans.length; p++) {
    if (cp(p) !== p || founderPlans.has(p)) continue;
    made.distinct++;
    const st = stepOf(p);
    made.bySort[st.sort] = (made.bySort[st.sort] ?? 0) + 1;
    if (nBlk(world.planBlocked[p]) > 0) made.withBlockedChange++;
    allNew.push({ plan: p, parent: st.parent, sort: st.sort, what: st.what, blockedChanged: nBlk(world.planBlocked[p]), blockedCount: wt.blockedByPlan.get(p) ?? 0, changedModeCount: wt.changedByPlan.get(p) ?? 0, peakShare: stat.get(p)?.peakShare ?? 0 });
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
      cv.text(`S${n.peakStep}${n.blockedChanged ? ` B${n.blockedChanged}` : ''}`, 6, y0 + 42, 3);
      cap.push(`row ${r + 1}: plan ${n.plan} (from founder plan ${n.founder}, ${n.blockedChanged} changed blocked modes) at step ${n.peakStep}, ${(100 * n.peakShare).toFixed(1)} % of cells; sizes shown: ${s.peakBodies.map((b) => b.size + (b.mixed ? '*' : '')).join(' ')}`);
      s.peakBodies.forEach((b, i) => {
        drawPlaces(cv, LEFT + i * TILE, y0, TILE, b.places);
        if (b.mixed) cv.rect(LEFT + i * TILE + 8, y0 + TILE - 5, TILE - 16, 3, 220, 30, 30);
      });
    });
    writeFileSync(join(HERE, `world-peak-${tag}.png`), png(cv.w, cv.h, cv.px));
    writeFileSync(join(HERE, `world-peak-${tag}.txt`), cap.join('\n') + '\n');
  }
  // ---- the wrap pairs (arm B): a blocked cell changed mode, then made a kept daughter somewhere else.
  const wrapPicks: any = arm === 'B' ? wrapSheet(tag, seed, wt) : null;
  const planEntries: Record<number, number[]> = {};
  const planBlocked: Record<number, number[]> = {};
  const keep = (p: number): void => { planEntries[p] = Array.from(world.plans[p]); planBlocked[p] = Array.from(world.planBlocked[p]); };
  for (const p of founderPlans) keep(p);
  for (const n of noted) { keep(n.plan); for (const s of n.lineage) keep(s.plan); }
  const fam: Record<number, number> = {};
  for (let c = 0; c < world.cap; c++) if (world.alive[c]) fam[world.fam[c]] = (fam[world.fam[c]] ?? 0) + 1;
  const mean = (k: string): number => series.reduce((s, x) => s + x[k], 0) / series.length;
  const out = {
    arm, seed, steps, wallSeconds: Math.round((Date.now() - t0) / 1000), config: cfg, founderPlans: [...founderPlans], plansMade: made,
    residualMaxAbs, residualChecks, sampling: { from: FROM, every: EVERY, samples: series.length },
    blocking: { ...wt.k, pendingAtEnd: wt.pendingLeft(), divisions: world.divisions, note: 'tried = ready cells that reached the blocked test (lattice place not held by the body, a slot free), counted every step; blocked = of those, found blocked; a cell that waits is counted again each step, episodes counts runs of consecutive blocked steps of one cell. changedMode = blocked with a plan whose blocked mode for that mode is not the mode itself (arm B: the cell changed mode; arm A: the silent twin, nothing happened).' },
    means: { cells: mean('cells'), bodies: mean('bodies'), largest: mean('largest'), meanBody: mean('meanBody'), bigBodies: mean('bigBodies'), livePlans: mean('livePlans'), liveNewPlans: mean('liveNewPlans'), newPlanCellShare: mean('newPlanCellShare'), blkPlanCellShare: mean('blkPlanCellShare'), blkPlanCellShareMax: Math.max(...series.map((s) => s.blkPlanCellShare)), mixedBodyShare: mean('mixedBodyShare'), largestMax: Math.max(...series.map((s) => s.largest)) },
    final: series[series.length - 1], familiesAtEnd: fam,
    newPlansSeenAtSamples: newPlans.length, newPlansEver5Bodies: newPlans.filter((n) => n.maxBodies >= 5).length, newPlansEver5BigBodies: newPlans.filter((n) => n.maxBig >= 5).length,
    newPlansOver10pct: newPlans.filter((n) => n.firstOver10), newPlans, notedPlans: noted, allNewPlans: allNew, planEntries, planBlocked, wraps: wrapPicks,
    endSheetRows: rows.map(([plan, bs]) => ({ plan, founder: founderPlans.has(plan), bodies: bs.length, sizes: bs.slice(0, 10).map((b) => b.cells.length) })), series,
  };
  writeFileSync(join(HERE, `world-run-${tag}.json`), JSON.stringify(out));
  console.log(`${tag}: ${steps} steps in ${out.wallSeconds}s, residual max ${residualMaxAbs}, cells ${out.final.cells}, plans made ${made.raw} (${made.distinct} distinct, ${made.withBlockedChange} with a changed blocked mode), noted ${noted.length}, blocked ${wt.k.blocked} of ${wt.k.tried} tries, changed mode ${wt.k.changedMode}, kept elsewhere ${wt.k.keptElsewhere}`);
  grow(arm, seed);
}

function report(): void {
  const runs: any[] = [];
  const stepsOf: Record<string, any> = {};
  for (const arm of ['A', 'B']) for (const seed of [1, 2]) {
    const f = join(HERE, `world-run-${arm}-s${seed}.json`);
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    const g = join(HERE, `world-grown-${arm}-s${seed}.json`);
    r.grown = existsSync(g) ? JSON.parse(readFileSync(g, 'utf8')) : [];
    runs.push(r);
    const st = join(HERE, `world-steps-${arm}-s${seed}.json`);
    if (existsSync(st)) stepsOf[`${arm}-${seed}`] = JSON.parse(readFileSync(st, 'utf8'));
  }
  // How long the two arms are the same world: the first step whose digest (or live cell count) differs.
  const same: any[] = [];
  for (const seed of [1, 2]) {
    const a = stepsOf[`A-${seed}`];
    const b = stepsOf[`B-${seed}`];
    if (!a || !b) continue;
    const n = Math.min(a.digest.length, b.digest.length);
    let d = -1;
    let c = -1;
    for (let i = 0; i < n; i++) { if (d < 0 && a.digest[i] !== b.digest[i]) d = i + 1; if (c < 0 && a.cells[i] !== b.cells[i]) c = i + 1; }
    const rb = runs.find((r) => r.arm === 'B' && r.seed === seed);
    same.push({ seed, stepsCompared: n, firstDigestDiff: d, firstCellCountDiff: c, firstModeChangeInB: rb?.blocking.firstChangeStep ?? null });
  }
  writeFileSync(join(HERE, 'world-results.json'), JSON.stringify({ note: "Blocked tile probe 2026-12-25, world runs; see WORLD-RESULTS.md. Arm A planBlock 'carried', arm B planBlock 'on'. Shares are 0..1. Samples every 500 steps from 6000 plus the final state. planMut 0.05 in both arms (the page uses 0.01).", identical: same, runs }, null, 1));
  const pc = (x: number) => (100 * x).toFixed(1) + ' %';
  const L: string[] = [];
  L.push('How long the two arms stay the same world (same seed, digest and live cell count compared after every step):', '', '| seed | first step the digests differ | first step the cell counts differ | first step a blocked cell changed mode in B |', '| --- | --- | --- | --- |');
  for (const s of same) L.push(`| ${s.seed} | ${s.firstDigestDiff < 0 ? `never in ${s.stepsCompared}` : s.firstDigestDiff} | ${s.firstCellCountDiff < 0 ? `never in ${s.stepsCompared}` : s.firstCellCountDiff} | ${s.firstModeChangeInB || 'never'} |`);
  L.push('', 'Blocking (counted at every step, all 36,000). "Tries": ready cells that reached the blocked test. A waiting cell is counted again each step; "episodes" counts unbroken waits.', '', '| arm | seed | divisions | tries | found blocked | share of tries | episodes | blocked by another body | by own body only | only by a daughter made that step | blocked where the plan\'s blocked mode is not the mode itself (B: changed mode; A: silent) | of those, sent to a resting mode |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) { const k = r.blocking; L.push(`| ${r.arm} | ${r.seed} | ${k.divisions} | ${k.tried} | ${k.blocked} | ${pc(k.blocked / k.tried)} | ${k.episodes} | ${k.byOther} | ${k.byOwnOnly} | ${k.byNewbornOnly} | ${k.changedMode} (${k.changedEpisodes} at the start of a wait) | ${k.changedToRest} |`); }
  L.push('', 'Arm B: what a cell did after a blocked change of mode (each followed up to 600 steps; a second change while followed is "again"):', '', '| seed | changed mode | followed | changed again while followed | then a kept daughter at another lattice place | of those, made by the mode it was sent to | of those direct ones, blocked by another body | spot still blocked when the new cell came (all kept-elsewhere) | kept daughter at the blocked place after all | released a daughter | died first | nothing in 600 steps | still followed at the end |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) if (r.arm === 'B') { const k = r.blocking; L.push(`| ${r.seed} | ${k.changedMode} | ${k.followed} | ${k.chained} | ${k.keptElsewhere} | ${k.keptElsewhereDirect} | ${k.keptElsewhereDirectOtherBody} | ${k.keptElsewhereSpotStillBlocked} | ${k.keptSamePlace} | ${k.released} | ${k.died} | ${k.noDivision} | ${k.pendingAtEnd} |`); }
  L.push('', 'New plans (a plan is its 16 entries and its 16 blocked modes, in both arms):', '', '| arm | seed | plans made (addPlan calls) / distinct | by sort of last error | distinct plans carrying a changed blocked mode | new plans seen at a sample | ever 5+ bodies (any size) / 5+ bodies of 6+ cells | ever 2 % of cells | over 10 % of cells | cells on new plans: mean / end | cells on plans with a changed blocked mode: mean / max / end |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) L.push(`| ${r.arm} | ${r.seed} | ${r.plansMade.raw} / ${r.plansMade.distinct} | ${Object.entries(r.plansMade.bySort).map(([k, v]) => `${v} ${k}`).join('; ')} | ${r.plansMade.withBlockedChange} | ${r.newPlansSeenAtSamples} | ${r.newPlansEver5Bodies} / ${r.newPlansEver5BigBodies} | ${r.notedPlans.length} | ${r.newPlansOver10pct.length ? r.newPlansOver10pct.map((n: any) => `plan ${n.plan} from step ${n.firstOver10}`).join('; ') : 'none'} | ${pc(r.means.newPlanCellShare)} / ${pc(r.final.newPlanCellShare)} | ${pc(r.means.blkPlanCellShare)} / ${pc(r.means.blkPlanCellShareMax)} / ${pc(r.final.blkPlanCellShare)} |`);
  L.push('', 'Top new plans by peak share of cells (up to 6 per run):', '', '| arm | seed | plan | founder plan | steps from it | last error | changed blocked modes | peak share | at step | mean share over the samples | most bodies at a sample (any / 6+ cells) | seen from - to | times its cells were found blocked | of those with a changed blocked mode | grown alone: founder cells -> plan cells | same grown outline as its founder plan |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) for (const n of r.newPlans.slice(0, 6)) {
    const g = r.grown.find((x: any) => x.plan === n.plan);
    L.push(`| ${r.arm} | ${r.seed} | ${n.plan} | ${n.founder} | ${n.depth} | ${n.lastError} | ${n.blockedChanged} | ${pc(n.peakShare)} | ${n.peakStep} | ${pc(n.meanShare)} | ${n.maxBodies} / ${n.maxBig} | ${n.firstSeen} - ${n.lastSeen} | ${n.blockedCount} | ${n.changedModeCount} | ${g ? `${g.chain[0].cells} -> ${g.chain[g.chain.length - 1].neverStops ? 'never stops' : g.chain[g.chain.length - 1].cells}` : 'not grown (under 2 %)'} | ${g ? (g.chain[g.chain.length - 1].sameOutlineAsFounder ? 'yes' : 'no') : ''} |`);
  }
  L.push('', 'Every new plan that carries a changed blocked mode and was seen at a sample (the plans measure 3 is about):', '', '| arm | seed | plan | founder plan | last error | changed blocked modes | peak share | at step | mean share | seen from - to | times found blocked | with a changed blocked mode (B: mode changes) |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) for (const n of r.newPlans) if (n.blockedChanged) L.push(`| ${r.arm} | ${r.seed} | ${n.plan} | ${n.founder} | ${n.lastError} | ${n.blockedChanged} | ${pc(n.peakShare)} | ${n.peakStep} | ${pc(n.meanShare)} | ${n.firstSeen} - ${n.lastSeen} | ${n.blockedCount} | ${n.changedModeCount} |`);
  L.push('', 'The same, summed per run:', '', '| arm | seed | such plans seen at a sample | best peak share | ever 2 % | sum of their mean shares | field-error-only new plans seen | their best peak | sum of their mean shares |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const bl = r.newPlans.filter((n: any) => n.blockedChanged);
    const fe = r.newPlans.filter((n: any) => !n.blockedChanged);
    const mx = (v: any[]) => (v.length ? pc(Math.max(...v.map((n) => n.peakShare))) : 'n/a');
    const sm = (v: any[]) => pc(v.reduce((q, n) => q + n.meanShare, 0));
    L.push(`| ${r.arm} | ${r.seed} | ${bl.length} | ${mx(bl)} | ${bl.filter((n: any) => n.peakShare >= NOTE_SHARE).length} | ${sm(bl)} | ${fe.length} | ${mx(fe)} | ${sm(fe)} |`);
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
  // 1. The counting hooks only read: the same world with and without them has the same digest after every step.
  for (const arm of ['A', 'B']) {
    const w1 = foundSoftRoam(options(arm, 1));
    const w2 = foundSoftRoam(options(arm, 1));
    const wt = watch(w2, arm, canon(w2, [], new Map()));
    let bad = 0;
    for (let i = 0; i < 3000; i++) { w1.stepOnce(); w2.stepOnce(); wt.after(); if (w1.digest() !== w2.digest()) bad++; }
    console.log(`arm ${arm}: 3000 steps with and without the hooks, steps whose digests differ: ${bad}; tries ${wt.k.tried}, blocked ${wt.k.blocked}, divisions ${w2.divisions}`);
  }
  // 2. Grow the three founder plans alone: the bodies start says 25, 21 and 23 cells.
  const o = options('B', 1);
  const w = foundSoftRoam(o);
  for (let p = 1; p < w.plans.length; p++) { const g = growAlone(softRoamConfig(o), w.plans[p], 0, w.planBlocked[p]); console.log(`founder plan ${p}: ${g.cells} cells, last change ${g.lastChange}, steps ${g.steps}, released ${g.released}, residual ${g.residual}\n${ascii(g.places, g.founderPlace)}`); }
} else if (cmd === 'wraptest') {
  // A test of the wrap-pair drawing only, NOT a result: the three founder plans are given a random blocked mode for every mode, then 4,000 steps of arm B.
  const w = foundSoftRoam(options('B', 1));
  for (let p = 1; p < w.plans.length; p++) for (let m = 0; m < 16; m++) w.planBlocked[p][m] = (m * 7 + p * 3 + 5) & 15;
  const wt = watch(w, 'B', canon(w, [], new Map()));
  for (let i = 0; i < 4000; i++) { w.stepOnce(); wt.after(); }
  console.log(JSON.stringify(wt.k), 'residual', w.census().residual);
  wrapSheet('TEST', 1, wt, 'DRAWING TEST, NOT A RESULT (blocked modes of the three founder plans set by hand to (7 x mode + 3 x plan + 5) mod 16, arm B, seed 1, 4,000 steps)');
} else console.log('usage: block-world.ts run <A|B> <seed> [steps] | grow <A|B> <seed> | report | selfcheck');
