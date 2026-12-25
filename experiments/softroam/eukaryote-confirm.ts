/**
 * THE CONFIRMATION COPY of eukaryote-score.ts, which is frozen and takes only seeds 1 to 4. This one also takes seeds 5 to 12 (docs/eukaryote-2026-12-25/CONFIRM.md).
 * Nothing else differs: `diff eukaryote-score.ts eukaryote-confirm.ts` shows comments, the two seed guards, the list of pairs and the file's own name. The
 * level 4 dishes still stand on the ground of seeds 1 to 4. The printed scorer hash and the code hash are the frozen file's: check this file's own hash on another machine by hand.
 *
 * The score of the eukaryote climb (docs/eukaryote-2026-12-25/PROMPT.md, "The score"). FROZEN after the baseline: its SHA-256 is in
 * runs/softroam/eukaryote/log.jsonl. The physics it scores is not here: it is the `inner` start (INNER_WORLD in apps/lab/src/softroam/inner.ts)
 * and the kernel, which the climb changes. Every number the score reads is counted here, so that a change of physics cannot change the ruler.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-confirm.ts --seeds 5,6 [--steps 120000] [--jobs 9] [--ssh work-mac:2] [--ov '{...}'] [--arms auto|all|none] [--out DIR]
 *
 * Each seed's world runs from identical founders for --steps steps; the last 10,000 are read, every 250 steps, and a level's value is the mean
 * share of outer cells (cells inside nothing) over those samples. A level holds on a seed when the world has it and the arm that should lack it
 * lacks it, by the same threshold, on the same seed, and every level below holds too. Arms: `auto` runs those of levels 1 to one above the
 * highest the world alone has. Fewer than 120,000 steps prints SCREEN and is no score. --ov (extra settings over INNER_WORLD) also prints
 * SCREEN: a score is of the committed start. Only seeds 1 to 12.
 *
 *   0  200 cells or more at every reading, residual 0 whenever read (every 50 steps, in every arm too)
 *   1  5% of outer cells hold a guest that has been inside 1,000 steps or was born inside                          arm digest: `digest` never mutates from 15
 *   2  5% hold a guest whose line went unbroken through 5 host divisions                                           arm swap: at each host division its guests change places with free cells drawn at random
 *   3  5% hold such a guest whose split is 6 points or more from the host's, both moved from the founders'          arm mix0: I = 0, a point is worth the same anywhere
 *   4  cells of level 3 taken apart leave under half the descendants whole ones do (below)                         arm: the same test on the run's own level 1 cells from before the split
 *   5  5% hold two such lines (level 2) whose main jobs differ (a tie for most points is no main job) and whose
 *      splits are 6 points or more apart, so that one copy error does not make a second kind                       arm room1: room for one guest
 *   6  from step 30,000 to 60,000 cells of level 1 with their guests, and outer cells holding nobody, each have
 *      10% or more of all the matter in the dish at every reading                                                  arm notrade: nothing crosses between host and guest
 *
 * The level 4 dish: up to 40 cells (each once, drawn at random) are copied (genes, splits, numbers, stores) into dishes of the same physics,
 * mutation and swallowing off: whole in one, and in its twin taken apart, the emptied host and its guests set down free. Both dishes also get copies of the
 * same 40 free cells of the same world: without them a dish of light catchers would have nobody to eat the food,
 * and all its matter would end up there. They are not counted. The twins start with the same cells and the same matter, on the same ground. After 5,000 steps (life is far shorter) the living cells born in the
 * dish are counted, inside and out, over three pairs. The control's cells are the first level 1 cells with no divided guest, from readings before 5% of outer
 * cells first held a divided guest; when there were none, or fewer than ten were left by its whole ones, the control says nothing and level 4 does not count.
 *
 * score = level + progress to the next: the world's value / the threshold (for level 4, 0.5 / ratio), from 0 to 0.99; a world that has the next
 * level's value but whose arm has it too stays at .99 with that control printed HELD. The lower seed's score counts.
 */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { foundSoftRoam, softRoamConfig } from '../../apps/lab/src/softroam/view.ts';
import { ROAM_PLANS } from '../../apps/lab/src/roam/view.ts';
import { ROAM_GENES, roamHash, type SoftRoamConfig, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

export const FULL = 120_000;
const WINDOW = 10_000;
const EVERY = 250;
export const SHARE = 0.05;
const KEPT = 1000;
const PASSES = 5;
const GAP = 6;
const FOUNDER = [4, 4, 4, 4, 1, 15, 0, 0];
const ARMS: Record<string, Partial<SoftRoamConfig>> = { world: {}, digest: { armDigest: true }, swap: { armSwap: true }, mix0: { jobMix: 0 }, room1: { room: 1 }, notrade: { armNoTrade: true } };
const ARM_OF = ['', 'digest', 'swap', 'mix0', '', 'room1', 'notrade'];

// ---------------------------------------------------------------- what is counted

const gap = (w: SoftRoamWorld, a: number, b: number): number => { let d = 0; for (let k = 0; k < 4; k++) d += Math.abs(w.job[a * 4 + k] - w.job[b * 4 + k]); return d / 2; };
const fromFounder = (w: SoftRoamWorld, a: number): number => { let d = 0; for (let k = 0; k < 4; k++) d += Math.abs(w.job[a * 4 + k] - FOUNDER[k]); return d / 2; };
/** The job with most points, -1 on a tie. */
const mainJob = (w: SoftRoamWorld, a: number): number => { let m = 0; for (let k = 1; k < 4; k++) if (w.job[a * 4 + k] > w.job[a * 4 + m]) m = k; for (let k = 0; k < 4; k++) if (k !== m && w.job[a * 4 + k] === w.job[a * 4 + m]) return -1; return m; };

/** What one outer cell has: a kept guest (level 1), an inherited one (2), an inherited one with a divided split (3), two inherited of different main jobs (5); `even`: a kept guest and no guest 6 points or more from the host, whatever the founders'. */
export function readCell(w: SoftRoamWorld, c: number): { kept: boolean; inherited: boolean; divided: boolean; two: boolean; even: boolean } {
  const o = { kept: false, inherited: false, divided: false, two: false, even: false };
  let split = false;
  const lines: number[] = [];
  for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) {
    const far = gap(w, c, g) >= GAP && fromFounder(w, c) > 0 && fromFounder(w, g) > 0;
    if (gap(w, c, g) >= GAP) split = true;
    if (w.inBorn[g] || w.step - w.inSince[g] >= KEPT) o.kept = true;
    if (w.passes[g] < PASSES) continue;
    o.inherited = true;
    if (far) o.divided = true;
    const m = mainJob(w, g);
    if (m < 0) continue;
    for (const l of lines) if (mainJob(w, l) !== m && gap(w, l, g) >= GAP) o.two = true;
    lines.push(g);
  }
  o.even = o.kept && !split;
  return o;
}

export interface Reading { step: number; cells: number; outer: number; hosts: number; kept: number; inherited: number; divided: number; two: number; matterCompound: number; matterFree: number; matterAll: number }
export function read(w: SoftRoamWorld): Reading {
  const r: Reading = { step: w.step, cells: 0, outer: 0, hosts: 0, kept: 0, inherited: 0, divided: 0, two: 0, matterCompound: 0, matterFree: 0, matterAll: w.total };
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    r.cells++;
    if (w.hostOf[c] >= 0) continue;
    r.outer++;
    if (w.guestN[c] === 0) { r.matterFree += w.store[c]; continue; }
    r.hosts++;
    const o = readCell(w, c);
    if (o.kept) { r.kept++; r.matterCompound += w.store[c]; for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) r.matterCompound += w.store[g]; }
    if (o.inherited) r.inherited++;
    if (o.divided) r.divided++;
    if (o.two) r.two++;
  }
  return r;
}

// ---------------------------------------------------------------- the level 4 dish

interface Part { genes: number[]; jobs: number[]; traits: number[]; store: number }
interface Whole { host: Part; guests: Part[] }
const part = (w: SoftRoamWorld, c: number): Part => ({ genes: [...w.genes.subarray(c * ROAM_GENES, (c + 1) * ROAM_GENES)], jobs: [...w.job.subarray(c * 4, c * 4 + 4)], traits: [...w.trait.subarray(c * 4, c * 4 + 4)], store: Math.max(w.store[c], w.cfg.minStore) });
function copyCell(w: SoftRoamWorld, c: number): Whole {
  const guests: Part[] = [];
  for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) guests.push(part(w, g));
  return { host: part(w, c), guests };
}
/** The outer cells of a kind, in an order drawn for this reading. */
const those = (w: SoftRoamWorld, want: 'divided' | 'even' | 'alone'): number[] => {
  const out: number[] = [];
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0 && (want === 'alone' ? w.guestN[c] === 0 : w.guestN[c] > 0 && readCell(w, c)[want])) out.push(c);
  const key = (c: number): number => roamHash(w.cfg.seed, w.step, w.cid[c], 1077);
  return out.sort((a, b) => key(a) - key(b) || w.cid[a] - w.cid[b]);
};

const PAIRS = 3;
const DISH_STEPS = 5000;
const VIABLE = 10;
const COMPANY = 40;
/** Slack for the rounding of a mean of shares: far under one cell in one reading. */
const EPS = 1e-12;
/** `whole` and `apart`: living cells born in the dish; the host lines and guest lines of each. `used`: how many of the cells given fitted in the dishes. */
export interface Apart { cells: number; used: number; whole: number; apart: number; lines: { wholeHosts: number; wholeGuests: number; apartHosts: number; apartGuests: number }; ratio: number | null; residual: number }
/** One dish, set down and not yet run, on one of the other three seeds; null when its cells do not fit in half of its reserve and slots, or on its ground. */
function setDown(at: number, d: number, lot: readonly Whole[], others: readonly Part[], whole: boolean, ov: Partial<SoftRoamConfig>): SoftRoamWorld | null {
  const w = new SoftRoamWorld(softRoamConfig({ seed: at, start: 'inner', overrides: { ...ov, mut: 0, planMut: 0, jobMut: 0, traitMut: 0, gulpRate: 0 } }));
  const plan = w.addPlan(ROAM_PLANS.speck);
  const parts = [...others, ...lot.flatMap((c) => [c.host, ...c.guests])];
  if (parts.length > w.cap / 2 || parts.reduce((x, p) => x + p.store, 0) > w.reservoir / 2) return null;
  let tries = 0;
  const put = (p: Part, fam: number): number => {
    while (tries < 100_000) {
      tries++;
      const c = w.found(roamHash(at, 77 + d, tries, 1) % w.span, roamHash(at, 77 + d, tries, 2) % w.span, p.genes, fam, p.store, plan);
      if (c >= 0) { w.setCell(c, p.jobs, p.traits); return c; }
    }
    return -1;
  };
  // The company, then every host, then the guests: all but the guests stand on the same places in both twins.
  for (const p of others) if (put(p, 300) < 0) return null;
  const hosts = lot.map((cell) => put(cell.host, 100));
  if (hosts.includes(-1)) return null;
  for (const [i, cell] of lot.entries()) for (const g of cell.guests) {
    if ((whole ? w.foundInside(hosts[i], g.genes, 200, g.store, plan, g.jobs, g.traits) : put(g, 200)) < 0) return null;
  }
  return w;
}

/** With fewer than COMPANY others, or no lot that fits, there is no dish (`used` 0, no ratio). */
export function takeApart(seed: number, cells: readonly Whole[], others: readonly Part[], ov: Partial<SoftRoamConfig>, pairs = PAIRS, steps = DISH_STEPS): Apart {
  const out: Apart = { cells: cells.length, used: 0, whole: 0, apart: 0, lines: { wholeHosts: 0, wholeGuests: 0, apartHosts: 0, apartGuests: 0 }, ratio: null, residual: 0 };
  if (others.length < COMPANY) return out;
  for (let size = cells.length; size > 0; size = size >> 1) {
    // The same cells in every dish: half as many when they do not all fit in one of them.
    const lot = cells.slice(0, size);
    const dishes: { w: SoftRoamWorld; whole: boolean }[] = [];
    for (let d = 0; d < pairs; d++) for (const whole of [true, false]) { const w = setDown(((seed + d) % 4) + 1, d, lot, others, whole, ov); if (w !== null) dishes.push({ w, whole }); }
    if (dishes.length < 2 * pairs) continue;
    out.used = size;
    for (const { w, whole } of dishes) {
      for (let s = 0; s < steps; s++) { w.stepOnce(); if (w.step % 50 === 0) out.residual = Math.max(out.residual, Math.abs(w.census().residual)); }
      let hosts = 0;
      let guests = 0;
      for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.bornStep[c] > 0) { if (w.fam[c] === 100) hosts++; else if (w.fam[c] === 200) guests++; }
      if (whole) { out.whole += hosts + guests; out.lines.wholeHosts += hosts; out.lines.wholeGuests += guests; }
      else { out.apart += hosts + guests; out.lines.apartHosts += hosts; out.lines.apartGuests += guests; }
    }
    break;
  }
  if (out.whole > 0) out.ratio = out.apart / out.whole;
  return out;
}

// ---------------------------------------------------------------- one run

export interface Run { arm: string; seed: number; steps: number; founders: { n: number; alike: boolean }; settings: Partial<SoftRoamConfig>; placedInside: number; residual: number; digest: number; cells: number; kept: number; inherited: number; divided: number; two: number; compoundMin: number; freeMin: number; swallowed: number; innerBirths: number; digestMean: number; trade: number; apart: Apart | null; apartEarly: (Apart & { step: number }) | null; course: Reading[] }

export function runOne(seed: number, arm: string, steps: number, ov: Partial<SoftRoamConfig>): Run {
  if (!(Number.isInteger(seed) && seed >= 1 && seed <= 12)) throw new Error('only seeds 1 to 12');
  if (!(arm in ARMS)) throw new Error(`no arm ${arm}`);
  if (!(Number.isInteger(steps) && steps >= EVERY)) throw new Error('too few steps');
  for (const k of ['seed', 'armDigest', 'armSwap', 'armNoTrade']) if (k in ov) throw new Error(`--ov may not set ${k}`);
  const settings = { ...ov, ...ARMS[arm] };
  const w = foundSoftRoam({ seed, start: 'inner', overrides: settings });
  if (w.cfg.planMut !== 0) throw new Error('the level 4 dish copies no plans: planMut must be 0');
  let n = 0;
  let alike = w.cfg.seed === seed;
  const first = w.alive.indexOf(1);
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    n++;
    for (let k = 0; k < 4; k++) if (w.job[c * 4 + k] !== FOUNDER[k] || w.trait[c * 4 + k] !== FOUNDER[4 + k]) alike = false;
    for (let k = 0; k < ROAM_GENES; k++) if (w.genes[c * ROAM_GENES + k] !== w.genes[first * ROAM_GENES + k]) alike = false;
    if (w.hostOf[c] >= 0 || w.pid[c] !== w.pid[first] || w.store[c] !== w.store[first]) alike = false;
  }
  if (n === 0 || !alike) throw new Error('the founders are not alike');
  const window: Reading[] = [];
  const course: Reading[] = [];
  const early: Whole[] = [];
  let earlyStep = 0;
  let earlyOpen = arm === 'world';
  const late: Whole[] = [];
  const earlyOthers: Part[] = [];
  const lateOthers: Part[] = [];
  const taken = new Set<number>();
  const company = new Set<number>();
  let residual = 0;
  let compoundMin = Infinity;
  let freeMin = Infinity;
  while (w.step < steps) {
    w.stepOnce();
    if (w.step % 50 === 0) residual = Math.max(residual, Math.abs(w.census().residual));
    if (w.step % EVERY !== 0) continue;
    const r = read(w);
    if (w.step > steps - WINDOW) window.push(r);
    if (w.step % 5000 === 0) course.push(r);
    if (w.step >= 30_000 && w.step <= 60_000) {
      compoundMin = Math.min(compoundMin, r.matterCompound / r.matterAll);
      freeMin = Math.min(freeMin, r.matterFree / r.matterAll);
    }
    // The run's first level 1 cells, from before the split: 40, from readings before 5% of outer cells first held an inherited divided guest.
    if (earlyOpen && (early.length >= 40 || r.divided >= SHARE * r.outer)) earlyOpen = false;
    if (earlyOpen) {
      for (const c of those(w, 'even')) if (early.length < 40 && !taken.has(w.cid[c])) { taken.add(w.cid[c]); early.push(copyCell(w, c)); earlyStep = w.step; }
      // The company is of the first reading that had such a cell.
      if (early.length > 0 && earlyOthers.length === 0) for (const c of those(w, 'alone').slice(0, COMPANY)) earlyOthers.push(part(w, c));
    }
    // Ten cells from each of four readings across the window.
    if (arm === 'world' && w.step > steps - WINDOW && (steps - w.step) % 2500 === 0) {
      for (const c of those(w, 'alone').filter((x) => !company.has(w.cid[x])).slice(0, w.step === steps ? COMPANY - lateOthers.length : 10)) { company.add(w.cid[c]); lateOthers.push(part(w, c)); }
      for (const c of those(w, 'divided').filter((x) => !taken.has(w.cid[x])).slice(0, 10)) { taken.add(w.cid[c]); late.push(copyCell(w, c)); }
    }
  }
  const mean = (k: 'kept' | 'inherited' | 'divided' | 'two'): number => window.reduce((s, r) => s + (r.outer > 0 ? r[k] / r.outer : 0), 0) / window.length;
  let digestSum = 0;
  let cells = 0;
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) { cells++; digestSum += w.trait[c * 4 + 1]; }
  return {
    arm, seed, steps, founders: { n, alike }, settings, placedInside: w.placedInside, residual, digest: w.digest(),
    cells: Math.min(...window.map((r) => r.cells)), kept: mean('kept'), inherited: mean('inherited'), divided: mean('divided'), two: mean('two'),
    compoundMin: steps >= 60_000 ? compoundMin : 0, freeMin: steps >= 60_000 ? freeMin : 0, swallowed: w.swallowed, innerBirths: w.innerBirths,
    digestMean: digestSum / (cells || 1), trade: w.leaked + w.shared + w.digested,
    apart: arm === 'world' ? takeApart(seed, late, lateOthers, ov) : null, apartEarly: arm === 'world' ? { ...takeApart(seed, early, earlyOthers, ov), step: earlyStep } : null, course,
  };
}

// ---------------------------------------------------------------- the levels

export interface Verdict { level: number; score: number; lines: string[]; controls: Record<string, 'failed' | 'held' | 'not run'> }
const APART = 0.5;
/** How far the world is toward each level (1 or more: it has it) and the arm, by the same measure; null where the arm was not run. */
export function measures(world: Run, arms: Record<string, Run | undefined>): { name: string; value: number; arm: string; armValue: number | null }[] {
  const of = (r: Run | undefined, f: (r: Run) => number): number | null => (r === undefined ? null : f(r));
  const toward = (a: Apart | null): number => (a === null || a.ratio === null ? 0 : a.ratio === 0 ? 99 : a.ratio < APART ? Math.max(1, APART / a.ratio) : Math.min(0.999, APART / a.ratio));
  const both = (r: Run): number => Math.min(r.compoundMin, r.freeMin) / 0.1;
  return [
    { name: 'prokaryotes', value: world.cells / 200, arm: '-', armValue: 0 },
    { name: 'guests survive', value: world.kept / SHARE, arm: 'digest', armValue: of(arms.digest, (r) => r.kept / SHARE) },
    { name: 'inherited', value: world.inherited / SHARE, arm: 'swap', armValue: of(arms.swap, (r) => r.inherited / SHARE) },
    { name: 'work divided', value: world.divided / SHARE, arm: 'mix0', armValue: of(arms.mix0, (r) => r.divided / SHARE) },
    { name: 'need each other', value: toward(world.apart), arm: 'early', armValue: world.apartEarly === null || world.apartEarly.ratio === null || world.apartEarly.whole < VIABLE ? null : toward(world.apartEarly) },
    { name: 'two kinds', value: world.two / SHARE, arm: 'room1', armValue: of(arms.room1, (r) => r.two / SHARE) },
    { name: 'both ways last', value: both(world), arm: 'notrade', armValue: of(arms.notrade, both) },
  ];
}
export function judge(world: Run, arms: Record<string, Run | undefined>): Verdict {
  const m = measures(world, arms);
  const clean = [world, ...Object.values(arms)].every((r) => r === undefined || (r.residual === 0 && r.placedInside === 0 && r.founders.alike)) && (world.apart?.residual ?? 0) === 0 && (world.apartEarly?.residual ?? 0) === 0;
  const controls: Verdict['controls'] = {};
  for (const x of m.slice(1)) controls[x.arm] = x.armValue === null ? 'not run' : x.armValue >= 1 - EPS ? 'held' : 'failed';
  const holds = m.map((x) => clean && x.value >= 1 - EPS && x.armValue !== null && x.armValue < 1 - EPS);
  let level = -1;
  while (level + 1 < m.length && holds[level + 1]) level++;
  const next = m[level + 1];
  const progress = !clean ? 0 : next === undefined ? 0 : Math.max(0, Math.min(0.99, next.value));
  const lines = m.map((x, i) => `  level ${i} ${x.name.padEnd(16)} ${x.value.toFixed(2).padStart(6)} of what it needs  ${i === 0 ? 'no arm' : `arm ${x.arm.padEnd(8)} ${x.armValue === null ? 'not run' : `${x.armValue.toFixed(2)} ${x.armValue >= 1 - EPS ? 'HELD' : 'FAILED, as it should'}`}`}   ${holds[i] ? 'holds' : '-'}`);
  return { level, score: Math.max(0, level + progress), lines, controls };
}
/** The highest level the world alone has, without a gap. */
export const rawLevel = (world: Run): number => { const m = measures(world, {}); let l = 0; while (l + 1 < m.length && m[l + 1].value >= 1 - EPS) l++; return l; };

// ---------------------------------------------------------------- the command

/** Every file of code a run's numbers can depend on. */
export const codeHash = (): string => {
  const h = createHash('sha256').update(readFileSync('experiments/softroam/eukaryote-score.ts'));
  for (const d of ['apps/lab/src/roam', 'apps/lab/src/softroam']) for (const f of readdirSync(d).filter((x) => x.endsWith('.ts')).sort()) h.update(f).update(readFileSync(`${d}/${f}`));
  return h.digest('hex');
};

if (import.meta.main) {
  const a: Record<string, string> = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
  for (const k of Object.keys(a)) if (!['seeds', 'steps', 'jobs', 'ssh', 'ov', 'arms', 'out', 'one', 'code'].includes(k)) throw new Error(`unknown option --${k}`);
  const steps = Number(a.steps ?? FULL);
  if (!(Number.isInteger(steps) && steps >= 10_000 && steps % EVERY === 0)) throw new Error('steps is a multiple of 250 from 10,000');
  const ov = JSON.parse(a.ov ?? '{}') as Partial<SoftRoamConfig>;
  if (a.one !== undefined) {
    if (a.code !== undefined && a.code !== codeHash()) throw new Error('this machine has other code');
    const [seed, arm] = a.one.split(':');
    console.log(JSON.stringify(runOne(Number(seed), arm, steps, ov)));
  } else {
    const seeds = (a.seeds ?? '1,2').split(',').map(Number);
    if (seeds.some((s) => !(Number.isInteger(s) && s >= 1 && s <= 12)) || new Set(seeds).size !== seeds.length) throw new Error('only seeds 1 to 12, each once');
    const code = codeHash();
    if (!['auto', 'all', 'none'].includes(a.arms ?? 'auto')) throw new Error('--arms is auto, all or none');
    const pairs = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12]].filter((p) => p.every((s) => seeds.includes(s)));
    const screen = steps < FULL || Object.keys(ov).length > 0 || a.arms === 'none' || pairs.length * 2 !== seeds.length;
    const args = (one: string): string[] => ['run', '-A', '--no-lock', 'experiments/softroam/eukaryote-confirm.ts', '--one', one, '--steps', String(steps), '--ov', JSON.stringify(ov), '--code', code];
    const free: string[] = new Array(Number(a.jobs ?? 9)).fill('');
    if (a.ssh !== undefined) { const [h, n] = a.ssh.split(':'); for (let i = 0; i < Number(n); i++) free.push(h); }
    if (free.length < 1) throw new Error('no workers');
    const waiting: ((h: string) => void)[] = [];
    const run = async (seed: number, arm: string): Promise<Run> => {
      const host = free.shift() ?? await new Promise<string>((ok) => waiting.push(ok));
      const t0 = performance.now();
      try {
        const cmd = args(`${seed}:${arm}`);
        const [bin, rest] = host === '' ? ['deno', cmd] : ['ssh', [host, `cd bl-euk && nice /opt/homebrew/bin/deno ${cmd.map((x) => `'${x}'`).join(' ')}`]];
        const text = await new Promise<string>((ok, no) => {
          const child = execFile(bin, rest, { maxBuffer: 1 << 28 }, (e, out, err) => (e ? no(new Error(`seed ${seed} ${arm}${host && ` on ${host}`}: ${err}`)) : ok(out)));
          child.stdin?.end();
        });
        const r = JSON.parse(text) as Run;
        if (r.seed !== seed || r.arm !== arm || r.steps !== steps) throw new Error(`asked for seed ${seed} ${arm}, got seed ${r.seed} ${r.arm}`);
        console.log(`  ran seed ${seed} ${arm.padEnd(7)} cells ${r.cells.toFixed(0)} kept ${(100 * r.kept).toFixed(1)}% inherited ${(100 * r.inherited).toFixed(1)}% divided ${(100 * r.divided).toFixed(1)}% two kinds ${(100 * r.two).toFixed(1)}% | mean digest ${r.digestMean.toFixed(1)} traded ${r.trade} | founders ${r.founders.n} alike, placed inside ${r.placedInside}, residual ${r.residual}, digest ${r.digest} ${JSON.stringify(ARMS[arm])} ${((performance.now() - t0) / 1000).toFixed(0)} s${host && ` ${host}`}`);
        return r;
      } finally { const w = waiting.shift(); if (w) w(host); else free.push(host); }
    };
    console.log(`${screen ? 'SCREEN (no score)' : 'SCORE'} ${steps} steps, seeds ${seeds.join(', ')}${a.ov ? ` ${a.ov}` : ''}; scorer sha256 ${createHash('sha256').update(readFileSync('experiments/softroam/eukaryote-score.ts')).digest('hex')}`);
    const all = await Promise.all(seeds.map(async (seed) => {
      const want = a.arms ?? 'auto';
      // With --arms all nothing waits for the world's run; otherwise its level says which arms are needed.
      const early = want === 'all' ? Object.keys(ARMS).filter((x) => x !== 'world') : [];
      const first = early.map((x) => run(seed, x));
      const world = await run(seed, 'world');
      const need = want === 'auto' ? ARM_OF.slice(1, rawLevel(world) + 2).filter((x) => x !== '') : [];
      const got = await Promise.all([...first, ...need.map((x) => run(seed, x))]);
      const arms = Object.fromEntries(got.map((r) => [r.arm, r]));
      return { seed, world, arms, verdict: judge(world, arms) };
    }));
    const pct = (x: Apart | null): string => (x === null ? '-' : `${x.cells} cells: (${x.used} used) whole left ${x.whole} (host lines ${x.lines.wholeHosts}, guest lines ${x.lines.wholeGuests}), taken apart ${x.apart} (${x.lines.apartHosts}, ${x.lines.apartGuests}), ratio ${x.ratio === null ? '-' : x.ratio.toFixed(2)}`);
    for (const { seed, world, verdict } of all) {
      console.log(`seed ${seed}: level ${verdict.level}, score ${verdict.score.toFixed(2)}`);
      for (const l of verdict.lines) console.log(l);
      console.log(`  level 4 dish, divided cells: ${pct(world.apart)}; level 1 cells of step ${world.apartEarly?.step}: ${pct(world.apartEarly)}`);
      console.log(`  level 6 least shares from step 30,000 to 60,000: compound ${(100 * world.compoundMin).toFixed(1)}%, free ${(100 * world.freeMin).toFixed(1)}%`);
    }
    for (const pair of pairs.length * 2 === seeds.length ? pairs : [seeds]) {
      const two = all.filter((x) => pair.includes(x.seed));
      console.log(`${screen ? 'SCREEN' : 'SCORE'} seeds ${pair.join(' and ')}: lower level ${Math.min(...two.map((x) => x.verdict.level))}, score ${Math.min(...two.map((x) => x.verdict.score)).toFixed(2)} (${two.map((x) => `s${x.seed}=${x.verdict.score.toFixed(2)}`).join(' ')})`);
    }
    if (a.out !== undefined) {
      mkdirSync(a.out, { recursive: true });
      writeFileSync(`${a.out}/score.json`, JSON.stringify({ steps, screen, ov, code, seeds: all }));
      console.log(`written ${a.out}/score.json`);
    }
  }
}
