/**
 * Whole-body heredity probe (2026-12-25), 2D Soft Roam, seen seeds. Exploratory; no kernel code here.
 *
 *   node docs/bud-2026-12-25/bud-probe.ts run <A|B|C> <seed> [steps=36000]   one run: run-<arm>-s<seed>.json, world-*.png, outlines-*.png, outlines-*.txt
 *   node docs/bud-2026-12-25/bud-probe.ts report                             merge the run files into results.json and RESULTS-tables.md (the tables pasted at the end of RESULTS.md)
 *
 * Arms: A = the `bodies` start as it is; B = A plus `budOnly: true`; C = B plus releaseMin 16.
 * Node 22.18+ (runs TypeScript directly). Everything is deterministic in the seed.
 */
import { deflateSync, crc32 } from 'node:zlib';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { foundSoftRoam, paintSoftRoam, softRoamConfig, type SoftRoamOptions } from '../../apps/lab/src/softroam/view.ts';
import type { SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const FROM = 6000;
const EVERY = 500;
const BIG = 6; // a body counts for outlines from this many cells
const MIN_BODIES = 5; // a plan counts for the outline measure from this many such bodies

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
  '8': ['###', '# #', '###', '# #', '###'], '9': ['###', '# #', '###', '  #', '###'], P: ['###', '# #', '###', '#  ', '#  '], N: ['# #', '###', '###', '###', '# #'],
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

interface PlanOutline { plan: number; bodies: number; outlines: number; outlinesRot: number; topShare: number; topShareRot: number; fitShare: number }

function sample(world: SoftRoamWorld, cp: (pid: number) => number, founderPlans: Set<number>) {
  const bodies = bodiesOf(world, cp);
  const c = world.census();
  let multi = 0;
  let multiCells = 0;
  let mixed = 0;
  let mixedCells = 0;
  const planCells = new Map<number, number>();
  for (const b of bodies) {
    if (b.cells.length >= 2) {
      multi++;
      multiCells += b.cells.length;
      if (b.mixed) (mixed++, (mixedCells += b.cells.length));
    }
    for (const cell of b.cells) planCells.set(cp(world.pid[cell]), (planCells.get(cp(world.pid[cell])) ?? 0) + 1);
  }
  const ranked = [...planCells].sort((a, b) => b[1] - a[1]);
  const byPlan = new Map<number, Body[]>();
  for (const b of bodies) if (b.cells.length >= BIG) byPlan.set(b.plan, [...(byPlan.get(b.plan) ?? []), b]);
  const perPlan: PlanOutline[] = [];
  for (const [plan, bs] of byPlan) {
    if (bs.length < MIN_BODIES) continue;
    const k = new Map<string, number>();
    const kr = new Map<string, number>();
    for (const b of bs) {
      const a = outlineKey(b.places);
      const r = outlineKeyRot(b.places);
      k.set(a, (k.get(a) ?? 0) + 1);
      kr.set(r, (kr.get(r) ?? 0) + 1);
    }
    const biggest = bs.reduce((m, b) => (b.cells.length > m.cells.length ? b : m), bs[0]);
    const fit = bs.filter((b) => fitsInside(b.places, biggest.places)).length;
    perPlan.push({ plan, bodies: bs.length, outlines: k.size, outlinesRot: kr.size, topShare: Math.max(...k.values()) / bs.length, topShareRot: Math.max(...kr.values()) / bs.length, fitShare: fit / bs.length });
  }
  const wsum = perPlan.reduce((s, p) => s + p.bodies, 0);
  const wmean = (f: (p: PlanOutline) => number): number | null => (wsum === 0 ? null : perPlan.reduce((s, p) => s + f(p) * p.bodies, 0) / wsum);
  const newPlans = ranked.filter(([p]) => !founderPlans.has(p));
  return {
    step: world.step, cells: c.cells, bodies: c.bodies, largest: c.largest, meanBody: c.bodies ? c.cells / c.bodies : 0, singles: c.singles,
    releases: c.releases, divisions: c.divisions, splits: c.splits, releasesHeld: c.releasesHeld, residual: c.residual,
    multiBodies: multi, mixedBodies: mixed, mixedBodyShare: multi ? mixed / multi : 0, mixedCellShare: multiCells ? mixedCells / multiCells : 0,
    livePlans: planCells.size, top5CellShare: c.cells ? ranked.slice(0, 5).reduce((s, r) => s + r[1], 0) / c.cells : 0,
    top5: ranked.slice(0, 5).map(([plan, n]) => ({ plan, cells: n, founder: founderPlans.has(plan) })),
    newPlanCellShare: c.cells ? newPlans.reduce((s, r) => s + r[1], 0) / c.cells : 0,
    topNewPlan: newPlans.length ? { plan: newPlans[0][0], share: newPlans[0][1] / c.cells } : null,
    bigBodies: [...byPlan.values()].reduce((s, b) => s + b.length, 0), plansMeasured: perPlan.length, bodiesMeasured: wsum,
    outlinesPerPlan: wmean((p) => p.outlines), outlinesPerPlanRot: wmean((p) => p.outlinesRot), topOutlineShare: wmean((p) => p.topShare), topOutlineShareRot: wmean((p) => p.topShareRot),
    fitShare: wmean((p) => p.fitShare), perPlan,
  };
}

const FIELDS = ['act', 'child', 'next', 'kind', 'tough'];
function planDiff(world: SoftRoamWorld, p: number): string {
  const q = world.planParent[p];
  if (q === 0) return 'founder plan';
  const out: string[] = [];
  for (let m = 0; m < 16; m++) {
    const a = world.plans[q][m];
    const b = world.plans[p][m];
    if (a === b) continue;
    const parts = (e: number) => [e & 15, (e >>> 4) & 15, (e >>> 8) & 15, (e >>> 12) & 3, e >>> 14];
    const pa = parts(a);
    const pb = parts(b);
    for (let f = 0; f < 5; f++) if (pa[f] !== pb[f]) out.push(`mode ${m} ${FIELDS[f]} ${pa[f]}->${pb[f]}`);
  }
  return `from plan ${q}: ${out.join('; ') || 'same entries'}`;
}

function outlineSheet(world: SoftRoamWorld, cp: (pid: number) => number, founderPlans: Set<number>, title: string): { png: Buffer; caption: string } {
  const bodies = bodiesOf(world, cp).filter((b) => b.cells.length >= BIG);
  const byPlan = new Map<number, Body[]>();
  for (const b of bodies) byPlan.set(b.plan, [...(byPlan.get(b.plan) ?? []), b]);
  const rows = [...byPlan].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]).slice(0, 8);
  const TILE = 78;
  const LEFT = 150;
  const TOP = 6;
  const cv = new Canvas(LEFT + 10 * TILE + 6, TOP + Math.max(1, rows.length) * TILE + 6);
  const cap: string[] = [title, `Rows: the ${rows.length} plans with most bodies of ${BIG}+ cells at step ${world.step}; up to 10 bodies each, in body-label order (not chosen). Each tile is one body's lattice places, as stored (no turning), black on white.`, 'A red bar under a tile: that body holds cells of more than one plan (its row is the plan most of its cells hold).', ''];
  rows.forEach(([plan, bs], r) => {
    const y0 = TOP + r * TILE;
    cv.text(`P${plan}`, 6, y0 + 18, 3);
    cv.text(`N=${bs.length}`, 6, y0 + 42, 3);
    cap.push(`row ${r + 1}: plan ${plan} (${founderPlans.has(plan) ? 'founder plan' : 'new'}; ${planDiff(world, plan)}), ${bs.length} bodies of ${BIG}+ cells, sizes shown: ${bs.slice(0, 10).map((b) => b.cells.length + (b.mixed ? '*' : '')).join(' ')}`);
    bs.slice(0, 10).forEach((b, i) => {
      const x0 = LEFT + i * TILE;
      let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
      for (const [x, y] of b.places) (mx = Math.min(mx, x)), (my = Math.min(my, y)), (Mx = Math.max(Mx, x)), (My = Math.max(My, y));
      const ext = Math.max(Mx - mx + 1, My - my + 1);
      const s = Math.max(2, Math.min(7, Math.floor((TILE - 12) / ext)));
      const ox = x0 + ((TILE - (Mx - mx + 1) * s) >> 1);
      const oy = y0 + ((TILE - 6 - (My - my + 1) * s) >> 1);
      cv.rect(x0 + 1, y0 + 1, TILE - 2, 1, 225, 225, 225);
      cv.rect(x0 + 1, y0 + 1, 1, TILE - 2, 225, 225, 225);
      for (const [x, y] of b.places) cv.rect(ox + (x - mx) * s, oy + (y - my) * s, s - 1, s - 1, 0, 0, 0);
      if (b.mixed) cv.rect(x0 + 8, y0 + TILE - 5, TILE - 16, 3, 220, 30, 30);
    });
  });
  return { png: png(cv.w, cv.h, cv.px), caption: cap.join('\n') + '\n' };
}

// ------------------------------------------------------------------ run

function options(arm: string, seed: number): SoftRoamOptions {
  if (arm === 'A') return { start: 'bodies', seed };
  if (arm === 'B') return { start: 'bodies', seed, overrides: { budOnly: true } };
  if (arm === 'C') return { start: 'bodies', seed, releaseMin: 16, overrides: { budOnly: true } };
  throw new Error(`arm ${arm}?`);
}

function run(arm: string, seed: number, steps: number): void {
  const t0 = Date.now();
  const o = options(arm, seed);
  const world = foundSoftRoam(o);
  const memo: number[] = [];
  const cp = canon(world, memo, new Map());
  const founderPlans = new Set<number>();
  for (let p = 1; p < world.plans.length; p++) founderPlans.add(cp(p));
  const samples: ReturnType<typeof sample>[] = [];
  let residualMaxAbs = 0;
  let residualChecks = 0;
  const firstOver: Record<number, number> = {};
  const peak: Record<number, { share: number; step: number }> = {};
  while (world.step < steps) {
    world.stepOnce();
    const t = world.step;
    if (t % 100 === 0 || t === steps) {
      residualMaxAbs = Math.max(residualMaxAbs, Math.abs(world.census().residual));
      residualChecks++;
    }
    if ((t >= FROM && t % EVERY === 0) || t === steps) {
      if (samples.length && samples[samples.length - 1].step === t) continue;
      const s = sample(world, cp, founderPlans);
      samples.push(s);
      // Every new plan's share of cells at this sample (not only the biggest).
      const cnt = new Map<number, number>();
      for (let c = 0; c < world.cap; c++) if (world.alive[c]) cnt.set(cp(world.pid[c]), (cnt.get(cp(world.pid[c])) ?? 0) + 1);
      for (const [p, n] of cnt) {
        if (founderPlans.has(p)) continue;
        const share = n / s.cells;
        if (share > 0.1 && firstOver[p] === undefined) firstOver[p] = t;
        if (!peak[p] || share > peak[p].share) peak[p] = { share, step: t };
      }
    }
  }
  const tag = `${arm}-s${seed}`;
  const scale = 6;
  const side = world.size * scale;
  const frame = new Uint8ClampedArray(side * side * 4);
  paintSoftRoam(world, 'plain', scale, 1, frame);
  writeFileSync(join(HERE, `world-${tag}.png`), png(side, side, frame));
  const cfg = softRoamConfig(o);
  const sheet = outlineSheet(world, cp, founderPlans, `Outline sheet, arm ${arm}, seed ${seed}, step ${world.step} (budOnly ${cfg.budOnly === true}, releaseMin ${cfg.releaseMin}, planMut ${cfg.planMut})`);
  writeFileSync(join(HERE, `outlines-${tag}.png`), sheet.png);
  writeFileSync(join(HERE, `outlines-${tag}.txt`), sheet.caption);
  const takeovers = Object.entries(firstOver).map(([p, step]) => ({ plan: +p, firstOver10pctStep: step, peakShare: peak[+p].share, peakStep: peak[+p].step, what: planDiff(world, +p) }));
  const topNew = Object.entries(peak).sort((a, b) => b[1].share - a[1].share).slice(0, 3).map(([p, v]) => ({ plan: +p, ...v, what: planDiff(world, +p) }));
  const mean = (f: (s: (typeof samples)[number]) => number | null): number | null => {
    const v = samples.map(f).filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const summary = {
    mixedBodyShare: mean((s) => s.mixedBodyShare), mixedCellShare: mean((s) => s.mixedCellShare), mixedBodyShareMax: Math.max(...samples.map((s) => s.mixedBodyShare)),
    outlinesPerPlan: mean((s) => s.outlinesPerPlan), outlinesPerPlanRot: mean((s) => s.outlinesPerPlanRot), topOutlineShare: mean((s) => s.topOutlineShare), topOutlineShareRot: mean((s) => s.topOutlineShareRot),
    fitShare: mean((s) => s.fitShare), plansMeasured: mean((s) => s.plansMeasured), bodiesMeasured: mean((s) => s.bodiesMeasured),
    livePlans: mean((s) => s.livePlans), top5CellShare: mean((s) => s.top5CellShare), newPlanCellShare: mean((s) => s.newPlanCellShare),
    cells: mean((s) => s.cells), bodies: mean((s) => s.bodies), largest: mean((s) => s.largest), largestMax: Math.max(...samples.map((s) => s.largest)), meanBody: mean((s) => s.meanBody),
  };
  const fam: Record<number, number> = {};
  for (let c = 0; c < world.cap; c++) if (world.alive[c]) fam[world.fam[c]] = (fam[world.fam[c]] ?? 0) + 1;
  const out = {
    arm, seed, steps, wallSeconds: Math.round((Date.now() - t0) / 1000), config: cfg, founderPlans: [...founderPlans], plansEverMade: world.plans.length - 1,
    residualMaxAbs, residualChecks, sampling: { from: FROM, every: EVERY, samples: samples.length }, summaryMeanOverSamples: summary, final: samples[samples.length - 1],
    familiesAtEnd: fam, takeovers, topNewPlans: topNew, series: samples.map(({ perPlan: _p, ...rest }) => rest),
  };
  writeFileSync(join(HERE, `run-${tag}.json`), JSON.stringify(out));
  console.log(`${tag}: ${steps} steps in ${out.wallSeconds}s, residual max ${residualMaxAbs}, cells ${out.final.cells}, mixed bodies ${(100 * (summary.mixedBodyShare ?? 0)).toFixed(1)}%`);
}

function report(): void {
  const runs: any[] = [];
  for (const arm of ['A', 'B', 'C']) for (const seed of [1, 2]) {
    const f = join(HERE, `run-${arm}-s${seed}.json`);
    if (existsSync(f)) runs.push(JSON.parse(readFileSync(f, 'utf8')));
  }
  writeFileSync(join(HERE, 'results.json'), JSON.stringify({ note: 'Whole-body heredity probe 2026-12-25; see RESULTS.md. Shares are 0..1. summaryMeanOverSamples = mean over the samples every 500 steps from 6000 plus the final state.', runs }, null, 1));
  const pc = (x: number | null) => (x === null ? 'n/a' : (100 * x).toFixed(1) + ' %');
  const n1 = (x: number | null) => (x === null ? 'n/a' : x.toFixed(1));
  const L: string[] = [];
  L.push('| arm | seed | mixed bodies (2+ cells): mean / max / end | cells in mixed bodies: mean / end | plans measured, bodies (mean) | outlines per plan: as is / turned | bodies in commonest outline: as is / turned | fit inside the plan\'s biggest body |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const s = r.summaryMeanOverSamples;
    L.push(`| ${r.arm} | ${r.seed} | ${pc(s.mixedBodyShare)} / ${pc(s.mixedBodyShareMax)} / ${pc(r.final.mixedBodyShare)} | ${pc(s.mixedCellShare)} / ${pc(r.final.mixedCellShare)} | ${n1(s.plansMeasured)}, ${n1(s.bodiesMeasured)} | ${n1(s.outlinesPerPlan)} / ${n1(s.outlinesPerPlanRot)} | ${pc(s.topOutlineShare)} / ${pc(s.topOutlineShareRot)} | ${pc(s.fitShare)} |`);
  }
  L.push('', '| arm | seed | live plans: mean / end | top 5 plans, cells: mean / end | cells on new plans: mean / end | new plan over 10 % of cells | biggest new plan (peak share, step) |', '| --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const s = r.summaryMeanOverSamples;
    const tk = r.takeovers.length ? r.takeovers.map((t: any) => `plan ${t.plan} from step ${t.firstOver10pctStep}, peak ${pc(t.peakShare)} at ${t.peakStep} (${t.what})`).join('; ') : 'none';
    const tn = r.topNewPlans[0] ? `plan ${r.topNewPlans[0].plan}: ${pc(r.topNewPlans[0].share)} at ${r.topNewPlans[0].step}` : 'none';
    L.push(`| ${r.arm} | ${r.seed} | ${n1(s.livePlans)} / ${r.final.livePlans} | ${pc(s.top5CellShare)} / ${pc(r.final.top5CellShare)} | ${pc(s.newPlanCellShare)} / ${pc(r.final.newPlanCellShare)} | ${tk} | ${tn} |`);
  }
  L.push('', '| arm | seed | cells: mean / end | bodies: mean / end | largest: mean / max / end | mean body: mean / end | divisions | releases (new one-cell bodies) | partings (splits) | releases held | residual, max abs | wall s |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const s = r.summaryMeanOverSamples;
    const f = r.final;
    L.push(`| ${r.arm} | ${r.seed} | ${n1(s.cells)} / ${f.cells} | ${n1(s.bodies)} / ${f.bodies} | ${n1(s.largest)} / ${s.largestMax} / ${f.largest} | ${s.meanBody.toFixed(2)} / ${f.meanBody.toFixed(2)} | ${f.divisions} | ${f.releases} | ${f.splits} | ${f.releasesHeld} | ${r.residualMaxAbs} (${r.residualChecks} checks) | ${r.wallSeconds} |`);
  }
  L.push('', 'Thirds of the run (cells / bodies / largest / releases in the third / partings in the third), from the samples:', '', '| arm | seed | steps 6,000-16,000 | 16,500-26,000 | 26,500-36,000 |', '| --- | --- | --- | --- | --- |');
  for (const r of runs) {
    const cut = (a: number, b: number) => {
      const v = r.series.filter((x: any) => x.step >= a && x.step <= b);
      if (!v.length) return 'n/a';
      const m = (k: string) => v.reduce((q: number, x: any) => q + x[k], 0) / v.length;
      return `${m('cells').toFixed(0)} / ${m('bodies').toFixed(0)} / ${m('largest').toFixed(1)} / ${v[v.length - 1].releases - v[0].releases} / ${v[v.length - 1].splits - v[0].splits}`;
    };
    L.push(`| ${r.arm} | ${r.seed} | ${cut(6000, 16000)} | ${cut(16500, 26000)} | ${cut(26500, 36000)} |`);
  }
  writeFileSync(join(HERE, 'RESULTS-tables.md'), L.join('\n') + '\n');
  console.log(L.join('\n'));
}

const [cmd, a, b, c] = process.argv.slice(2);
if (cmd === 'run') run(a, Number(b), c ? Number(c) : 36000);
else if (cmd === 'report') report();
else console.log('usage: bud-probe.ts run <A|B|C> <seed> [steps] | report');
