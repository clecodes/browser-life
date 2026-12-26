/**
 * The score of the eukaryote goal (docs/eukaryote-2026-12-25/PROMPT.md). Frozen after the baseline: its SHA-256 is in runs/softroam/eukaryote/log.jsonl.
 *   node --experimental-strip-types experiments/softroam/eukaryote-score.ts run --seed 1 --arm main --steps 120000 --tag base [--ov '{…}']
 *   node --experimental-strip-types experiments/softroam/eukaryote-score.ts report --steps 120000 --tag base --seeds 1,2
 * `run` plays one arm of one seed from identical founders and writes runs/softroam/eukaryote/score/<tag>-<arm>-s<seed>-<steps>.json. `report` reads those and prints
 * the levels. A level counts when the main arm has it and its control arm, on the same seed, does not; an arm not run counts as not shown.
 * The window is the last third of the run, read every 500 steps; shares are means over the window, of outer cells.
 *
 * Read from the brief, and fixed here where it left room: "points moved" is half the sum of the differences over the four jobs; "differs from the
 * founders" is at least 2 points moved; the main job is the largest (the first, on a tie); an outer cell counts for level 3 when one of its
 * inherited guests differs from it by 6. Level 4 copies up to 60 cells holding an inherited guest into three side dishes (whole; host only; guests only, set free) among
 * the same 300 free cells of that world, mutation off, 1,000 steps, and compares outer cells descended from what was copied, per copied cell. Its
 * control does the same with the first 60 cells found to hold a level 1 guest within 3 points of its host.
 */
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { foundSoftRoam, ROAM_PLANS, softRoamConfig } from '../../apps/lab/src/softroam/view.ts';
import { roamHash, ROAM_GENES, SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

const DIR = 'runs/softroam/eukaryote/score';
const ARMS: Record<string, Record<string, unknown>> = {
  main: {},
  digest: { digestHold: true }, // level 1: digestion stays at 15
  swap: { guestSwap: true }, // level 2: guests change places with random free cells at each division
  whole: { jobMix: 0, jobCost: 0 }, // level 3: no interference and no cost for a job point
  one: { room: 1 }, // level 5: one guest at most
  closed: { tradeOff: true }, // level 6: nothing crosses
};
const NEED = 0.05;
type Copy = { genes: number[]; jobs: number[]; swallow: number[]; guests: { genes: number[]; jobs: number[]; swallow: number[] }[] };
type Result = {
  seed: number; arm: string; steps: number; ov: unknown; ms: number; residual: number; minCells: number; meanCells: number; meanOuter: number; meanGuests: number; turnovers: number;
  l1: number; l2: number; l3: number; l5: number; compoundMatter: number; freeMatter: number;
  bornInside: number; swallowedLately: number; leftAndLived: number; swallowed: number; freed: number;
  jobs: Record<string, { mean: number[]; swallow: number[]; lost: number[]; lostAt: (number | null)[] }>;
  winners: { cases: number; leakLess: number; leakMore: number };
  dish: Dish | null; dishBefore: Dish | null; rows: number[][];
};
type Dish = { cells: number; whole: number; host: number; guests: number };

const args: Record<string, string> = {};
const [mode, ...rest] = process.argv.slice(2);
for (let i = 0; i < rest.length; i += 2) args[rest[i].replace(/^--/, '')] = rest[i + 1];
const steps = Number(args.steps ?? 120000);
const tag = args.tag ?? 'base';
const file = (arm: string, seed: number): string => `${DIR}/${tag}-${arm}-s${seed}-${steps}.json`;

const four = (a: ArrayLike<number>, c: number): number[] => [a[c * 4], a[c * 4 + 1], a[c * 4 + 2], a[c * 4 + 3]];
const moved = (a: number[], b: number[]): number => a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0) / 2;
const FOUNDER = [4, 4, 4, 4];
const main = (j: number[]): number => j.indexOf(Math.max(...j));

function copyOf(w: SoftRoamWorld, h: number, inside: number[]): Copy {
  const one = (c: number) => ({ genes: [...w.genes.subarray(c * ROAM_GENES, c * ROAM_GENES + ROAM_GENES)], jobs: four(w.jobs, c), swallow: four(w.swallow, c) });
  return { ...one(h), guests: inside.map(one) };
}

/** Outer descendants per copied cell, for whole cells, their hosts alone and their guests set free, each among the same free cells. */
function sideDish(cfg: SoftRoamWorld['cfg'], cells: Copy[], crowd: Copy[]): Dish | null {
  if (cells.length < 10) return null;
  const play = (what: 'whole' | 'host' | 'guests'): number => {
    const w = new SoftRoamWorld({ ...cfg, mut: 0, jobMut: 0, startPatches: 4 });
    const plan = w.addPlan(ROAM_PLANS.speck);
    let t = 0;
    const put = (c: Omit<Copy, 'guests'>, fam: number): number => {
      for (let k = 0; k < 200; k++, t++) {
        const s = w.found(roamHash(cfg.seed, 0, t, 41) % (w.size * SOFT_U), roamHash(cfg.seed, 0, t, 42) % (w.size * SOFT_U), c.genes, fam, 45, plan);
        if (s >= 0) { t++; w.setCell(s, c.jobs, c.swallow); return s; }
      }
      return -1;
    };
    let n = 0;
    for (let i = 0; i < 60; i++) {
      const c = cells[i % cells.length];
      if (what === 'guests') { for (const g of c.guests) if (put(g, 2) >= 0) n++; continue; }
      const h = put(c, 2);
      if (h < 0) continue;
      n++;
      if (what === 'whole') for (const g of c.guests) { const s = w.foundInside(h, g.genes, 3, 45, plan); if (s >= 0) w.setCell(s, g.jobs, g.swallow); }
    }
    for (let i = 0; i < 300 && crowd.length > 0; i++) put(crowd[i % crowd.length], 1);
    for (let i = 0; i < 1000; i++) w.stepOnce();
    let left = 0;
    for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.inHost[c] < 0 && w.fam[c] === 2) left++;
    return n === 0 ? 0 : left / n;
  };
  return { cells: cells.length, whole: play('whole'), host: play('host'), guests: play('guests') };
}

function run(): void {
  const seed = Number(args.seed ?? 1);
  const arm = args.arm ?? 'main';
  if (!(arm in ARMS)) throw new Error(`Unknown arm: ${arm}`);
  if (![1, 2, 3, 4].includes(seed)) throw new Error('Seeds 1 to 4 only');
  const ov = JSON.parse(args.ov ?? '{}');
  const cfg = softRoamConfig({ seed, start: 'cells', overrides: { ...ov, ...ARMS[arm] } });
  const w = foundSoftRoam({ seed, start: 'cells', overrides: { ...ov, ...ARMS[arm] } });
  const t0 = performance.now();
  const from = Math.floor((2 * steps) / 3);
  const r = { l1: 0, l2: 0, l3: 0, l5: 0, compound: 0, free: 0, born: 0, late: 0, left: 0, guests: 0, outer: 0, cells: 0, n: 0 };
  let minCells = Infinity;
  let residual = 0;
  let deathsFrom = 0;
  const kinds = ['outer with guests', 'guests', 'free'];
  const sum = kinds.map(() => ({ n: 0, jobs: [0, 0, 0, 0], sw: [0, 0, 0, 0], low: [0, 0, 0, 0] }));
  const lostAt: (number | null)[][] = kinds.map(() => [null, null, null, null]);
  const winners = { cases: 0, leakLess: 0, leakMore: 0 };
  let before: Map<number, Map<number, { n: number; leak: number }>> = new Map();
  const early: Copy[] = [];
  const rows: number[][] = [];
  const late: Copy[] = [];
  const crowd: Copy[] = [];
  for (let i = 1; i <= steps; i++) {
    w.stepOnce();
    if (i % 50 !== 0) continue;
    // Who wins inside: a host with two lines or more, looked at again 50 steps later.
    const inside = new Map<number, number[]>();
    for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.inHost[c] >= 0) { const h = w.inHost[c]; const l = inside.get(h); if (l) l.push(c); else inside.set(h, [c]); }
    if (i > from) {
      const now = new Map<number, Map<number, { n: number; leak: number }>>();
      for (const [h, list] of inside) {
        const lines = new Map<number, { n: number; leak: number }>();
        for (const g of list) { const e = lines.get(w.line[g]) ?? { n: 0, leak: 0 }; e.n++; e.leak += w.swallow[g * 4 + 2]; lines.set(w.line[g], e); }
        const old = before.get(w.cid[h]);
        if (old && old.size > 1) {
          const total = [...old.values()].reduce((a, e) => a + e.n, 0);
          let up = 0, upN = 0, down = 0, downN = 0;
          for (const [id, e] of old) {
            const d = (lines.get(id)?.n ?? 0) / Math.max(1, list.length) - e.n / total;
            if (d > 0) { up += e.leak / e.n; upN++; } else if (d < 0) { down += e.leak / e.n; downN++; }
          }
          if (upN > 0 && downN > 0 && up / upN !== down / downN) { winners.cases++; if (up / upN < down / downN) winners.leakLess++; else winners.leakMore++; }
        }
        now.set(w.cid[h], lines);
      }
      before = now;
    }
    if (i % 500 !== 0) continue;
    const c0 = w.census();
    residual = Math.max(residual, Math.abs(c0.residual));
    const got = { l1: 0, l2: 0, l3: 0, l5: 0, outer: 0, guests: 0, born: 0, late: 0, left: 0, compound: 0, free: 0, all: 0 };
    const here = kinds.map(() => ({ n: 0, low: [0, 0, 0, 0] }));
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      const guest = w.inHost[c] >= 0;
      got.all += w.store[c];
      const k = guest ? 1 : w.guestN[c] > 0 ? 0 : 2;
      const j = four(w.jobs, c);
      here[k].n++;
      for (let q = 0; q < 4; q++) if (j[q] <= 1) here[k].low[q]++;
      if (i > from) { sum[k].n++; for (let q = 0; q < 4; q++) { sum[k].jobs[q] += j[q]; sum[k].sw[q] += w.swallow[c * 4 + q]; if (j[q] <= 1) sum[k].low[q]++; } }
      if (guest) { got.guests++; if (w.bornIn[c]) got.born++; else if (w.step - w.inSince[c] < 1000) got.late++; continue; }
      got.outer++;
      if (w.freeSince[c] > 0 && w.step - w.freeSince[c] >= 200) got.left++;
      const list = inside.get(c) ?? [];
      if (list.length === 0) { if (w.bodySize[w.body[c]] === 1) got.free += w.store[c]; if (i > steps - 1500 && crowd.length < 300) crowd.push(copyOf(w, c, [])); continue; }
      got.compound += w.store[c];
      for (const g of list) got.compound += w.store[g];
      const l1 = list.filter((g) => w.bornIn[g] || w.step - w.inSince[g] >= 1000);
      if (l1.length > 0) got.l1++;
      if (l1.length > 0 && early.length < 60 && l1.every((g) => moved(four(w.jobs, g), j) <= 3)) early.push(copyOf(w, c, list));
      const kept = list.filter((g) => w.passed[g] >= 5);
      if (kept.length === 0) continue;
      got.l2++;
      if (i > steps - 1500 && late.length < 60) late.push(copyOf(w, c, list));
      if (moved(j, FOUNDER) >= 2 && kept.some((g) => { const gj = four(w.jobs, g); return moved(gj, j) >= 6 && moved(gj, FOUNDER) >= 2; })) got.l3++;
      const mains = new Map<number, number>();
      for (const g of kept) mains.set(w.line[g], main(four(w.jobs, g)));
      if (new Set(mains.values()).size > 1) got.l5++;
    }
    for (let k = 0; k < 3; k++) for (let q = 0; q < 4; q++) if (here[k].n >= 20 && lostAt[k][q] === null && here[k].low[q] * 2 >= here[k].n) lostAt[k][q] = i;
    const share = (n: number): number => (got.outer ? n / got.outer : 0);
    if (i % 5000 === 0) rows.push([i, got.outer, got.guests, ...[got.l1, got.l2, got.l3, got.l5].map((n) => Math.round(1000 * share(n)) / 10)]);
    if (i % 20000 === 0) console.log(`  ${tag} ${arm} s${seed} step ${i}: outer ${got.outer} guests ${got.guests} | l1 ${(100 * share(got.l1)).toFixed(1)}% l2 ${(100 * share(got.l2)).toFixed(1)}% l3 ${(100 * share(got.l3)).toFixed(1)}% l5 ${(100 * share(got.l5)).toFixed(1)}%  ${((performance.now() - t0) / 1000).toFixed(0)}s`);
    if (i === from || deathsFrom === 0) deathsFrom = c0.cellDeaths;
    if (i <= from) continue;
    minCells = Math.min(minCells, c0.cells);
    r.n++; r.l1 += share(got.l1); r.l2 += share(got.l2); r.l3 += share(got.l3); r.l5 += share(got.l5);
    r.compound += got.compound / cfg.matter; r.free += got.free / cfg.matter;
    r.outer += got.outer; r.guests += got.guests; r.cells += c0.cells; r.born += got.born; r.late += got.late; r.left += got.left;
  }
  const f = (x: number): number => Math.round(x * 1e4) / 1e4;
  const n = Math.max(1, r.n);
  const out: Result = {
    seed, arm, steps, ov, ms: Math.round(performance.now() - t0), residual, minCells, meanCells: f(r.cells / n), meanOuter: f(r.outer / n), meanGuests: f(r.guests / n),
    turnovers: f(w.census().cellDeaths / Math.max(1, r.cells / n)),
    l1: f(r.l1 / n), l2: f(r.l2 / n), l3: f(r.l3 / n), l5: f(r.l5 / n), compoundMatter: f(r.compound / n), freeMatter: f(r.free / n),
    bornInside: f(r.born / Math.max(1, r.guests)), swallowedLately: f(r.late / Math.max(1, r.guests)), leftAndLived: f(r.left / n), swallowed: w.swallowedN, freed: w.freedN,
    jobs: Object.fromEntries(kinds.map((k, q) => [k, { mean: sum[q].jobs.map((v) => f(v / Math.max(1, sum[q].n))), swallow: sum[q].sw.map((v) => f(v / Math.max(1, sum[q].n))), lost: sum[q].low.map((v) => f(v / Math.max(1, sum[q].n))), lostAt: lostAt[q] }])),
    winners, dish: arm === 'main' ? sideDish(cfg, late, crowd) : null, dishBefore: arm === 'main' ? sideDish(cfg, early, crowd) : null, rows,
  };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(file(arm, seed), JSON.stringify(out));
  console.log(`${tag} ${arm} s${seed} done ${(out.ms / 1000).toFixed(0)}s: residual ${residual} cells ${out.meanCells} turnovers ${out.turnovers}`);
}

const get = (arm: string, seed: number): Result | null => (existsSync(file(arm, seed)) ? JSON.parse(readFileSync(file(arm, seed), 'utf8')) : null);
const need = (d: Dish | null): number | null => (d === null || d.whole === 0 ? null : Math.max(d.host, d.guests) / d.whole);

/** The level of one seed, its progress to the next, and what each arm said. */
function level(seed: number): { score: number; level: number; arms: Record<string, string>; lines: string[] } | null {
  const m = get('main', seed);
  if (!m) return null;
  const arms: Record<string, string> = {};
  const lines: string[] = [];
  const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;
  const share = (n: number, name: string, value: number, arm: string, key: 'l1' | 'l2' | 'l3' | 'l5'): { ok: boolean; near: number } => {
    const c = get(arm, seed);
    const failed = c !== null && c[key] < NEED;
    if (c !== null) arms[arm] = failed ? 'failed' : 'held';
    lines.push(`  ${n} ${name}: ${pct(value)} of outer cells (5% needed) | control ${arm}: ${c === null ? 'not run' : `${pct(c[key])}, ${failed ? 'fails as it should' : 'HOLDS TOO'}`}`);
    return { ok: value >= NEED && failed, near: value / NEED };
  };
  const steady = m.minCells >= 200 && m.residual === 0;
  lines.push(`  0 prokaryotes: at least ${m.minCells} cells, residual ${m.residual}`);
  const l1 = share(1, 'guests survive', m.l1, 'digest', 'l1');
  const l2 = share(2, 'guests are inherited', m.l2, 'swap', 'l2');
  const l3 = share(3, 'work is divided', m.l3, 'whole', 'l3');
  const now = need(m.dish), was = need(m.dishBefore);
  if (was !== null) arms.before = was >= 0.5 ? 'failed' : 'held';
  const d = (x: Dish | null): string => (x === null ? 'too few cells to copy' : `whole ${x.whole.toFixed(2)} host alone ${x.host.toFixed(2)} guests alone ${x.guests.toFixed(2)} descendants per copy (${x.cells} cells)`);
  lines.push(`  4 they need each other: ${d(m.dish)} | control, before the split: ${d(m.dishBefore)}${was === null ? '' : was >= 0.5 ? ', fails as it should' : ', HOLDS TOO'}`);
  const l4 = { ok: now !== null && now < 0.5 && was !== null && was >= 0.5, near: now === null ? 0 : now === 0 ? 1 : 0.5 / now };
  const l5 = share(5, 'two kinds of organelle', m.l5, 'one', 'l5');
  const c6 = get('closed', seed);
  const both = (x: Result): number => Math.min(x.compoundMatter, x.freeMatter);
  if (c6 !== null) arms.closed = both(c6) < 0.1 ? 'failed' : 'held';
  lines.push(`  6 both ways of life last: compound ${pct(m.compoundMatter)}, free ${pct(m.freeMatter)} of matter (10% each to step 240,000 needed) | control closed: ${c6 === null ? 'not run' : pct(both(c6))}`);
  const l6 = { ok: steps >= 240000 && both(m) >= 0.1 && c6 !== null && both(c6) < 0.1, near: both(m) / 0.1 };
  let at = -1;
  let next = 0;
  for (const [k, l] of [{ ok: steady, near: m.minCells / 200 }, l1, l2, l3, l4, l5, l6].entries()) { if (!l.ok) { next = l.near; break; } at = k; }
  const progress = at === 6 ? 0 : Math.max(0, Math.min(0.99, next));
  return { score: Math.max(0, at) + (at < 0 ? 0 : progress), level: Math.max(0, at), arms, lines };
}

function report(): void {
  const scores: Record<string, number> = {};
  const levels: number[] = [];
  const controls: Record<string, string[]> = {};
  let turnovers = Infinity;
  for (const seed of (args.seeds ?? '1,2').split(',').map(Number)) {
    const l = level(seed);
    const m = get('main', seed);
    if (!l || !m) { console.log(`seed ${seed}: not run`); continue; }
    scores[seed] = Math.floor(l.score * 100) / 100;
    levels.push(l.level);
    turnovers = Math.min(turnovers, m.turnovers);
    for (const [k, v] of Object.entries(l.arms)) (controls[k] ??= []).push(v);
    console.log(`seed ${seed}: level ${l.level} score ${scores[seed].toFixed(2)} | ${steps} steps, ${m.turnovers.toFixed(0)} turnovers, ${m.meanOuter.toFixed(0)} outer cells, ${m.meanGuests.toFixed(0)} guests`);
    for (const line of l.lines) console.log(line);
    console.log(`  guests born inside ${(100 * m.bornInside).toFixed(0)}%, swallowed in the last 1,000 steps ${(100 * m.swallowedLately).toFixed(0)}%; free cells that left a host 200 steps ago or more: ${m.leftAndLived.toFixed(0)}; swallowed ${m.swallowed}, freed ${m.freed}`);
    for (const [k, j] of Object.entries(m.jobs)) console.log(`  ${k}: feed/light/recover/swim ${j.mean.map((v) => v.toFixed(1)).join('/')} gulp/digest/leak/share ${j.swallow.map((v) => v.toFixed(1)).join('/')} | at 0 or 1 point ${j.lost.map((v) => `${(100 * v).toFixed(0)}%`).join('/')}, in half of them from step ${j.lostAt.map((v) => v ?? '-').join('/')}`);
    console.log(`  who wins inside: ${m.winners.cases} cases, the gaining line leaks less in ${m.winners.leakLess}, more in ${m.winners.leakMore}`);
  }
  if (levels.length === 0) return;
  const arms = Object.fromEntries(Object.entries(controls).map(([k, v]) => [k, v.every((x) => x === 'failed') ? 'failed' : 'held']));
  console.log(JSON.stringify({ tag, steps, level: Math.min(...levels), score: scores, controls: arms, turnovers: Math.round(turnovers) }));
}

if (mode === 'run') run(); else if (mode === 'report') report(); else throw new Error('run or report');
