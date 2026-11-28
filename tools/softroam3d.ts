/**
 * Soft Roam 3D, Phase A gate (docs/softroam-2026-11-25/PLAN-3D-WEBGPU.md section 4): run the CPU reference twin and
 * judge whether the water column stays inhabited off the floor.
 *
 *   deno run -A --no-lock tools/softroam3d.ts gate --seed 1 --steps 12000 [--every 1000]
 *       [--founders neutral|floor] [--buoyancy on|off] [--thrust on|off] [--key value ...]
 *   deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--every 1000]
 *
 * `gate` is ONE RUN on one seed. It evaluates the world at step 0 and every 100 steps (and at the last step), whatever
 * `--every` is; `--every` only sets how often a census line is printed. The per-run predicate, all of it required:
 * - live cells > 0 at every evaluation;
 * - residual exactly 0 at every evaluation (and no unconverged body labelling);
 * - the share of live cells with y > 2 tiles is at least 0.30 at the last step, and its mean over the evaluations in the
 *   second half of the run (step > steps / 2) is at least 0.30.
 * Its last line is one JSON object with the numbers and `run: { pass, reasons }`, the result of that one run only, and
 * `fullYear` (true when the run is at least the Phase A year of 12,000 steps). A single run never judges the Phase A
 * bar, whatever its length; the JSON says so in `note`. Exit 1 when the run ran to the end and failed, 2 on bad arguments.
 *
 * `phase-a` judges the Phase A bar: across a full year (at least 12,000 steps) on at least four distinct seeds, every
 * run passes the per-run predicate above, on the default config (no overrides). Choosing seeds no tuning has seen is the
 * caller's part (seeds 1 and 2 were used while building the twin). It refuses fewer than four distinct seeds, a repeated
 * seed or fewer than 12,000 steps before running anything (exit 2). The runs go one after the other on the CPU twin: on
 * an Apple M1 Max a default-aquarium year takes about two and a half minutes (the bench measured 82 CPU steps/s at the
 * 3,800 live cells the aquarium levels off near; the early, sparse steps run faster), so four seeds take about ten. Census lines are printed with their seed;
 * the last line is one JSON object: `phaseA: { pass, reasons }`, the per-seed results, and `minShareBySeed`.
 * The minimum off-floor share over each run's evaluations is REPORTED (per seed, and in each result as `minShare`) but
 * is NOT part of the bar: the plan's bar is persistence over the year, judged by the final share and the second-half
 * mean. It is printed so a dip mid-year is visible, not hidden. Exit 1 when the bar fails.
 *
 * Measurements beside the bar (no rule reads them):
 * - At every census line, the shares of live cells in bodies of 2+ and of 3+ cells (`in2`, `in3`), and the live cells
 *   whose plan is release-only (`relOnly`, count and share). A plan is release-only for a cell when, following it from
 *   mode 0 (where every released daughter and every new body root starts) and from the cell's current mode, no keep act
 *   (act 0-3) is ever met: at mode m the walk stops at a rest (act 8, or 9-15, which the kernel also treats as rest) and
 *   after a release (act 4-7) goes on to the entry's own next mode. Such a cell can only ever let daughters go, so its
 *   lineage stays single cells (the planted speck plan is one, and plan copy errors can rebuild one). Caveat: die's step
 *   back can return a mother whose kept daughter died to the mode that made that daughter; the walk does not follow it,
 *   but a cell that kept a daughter is not a single-cell lineage. The result JSON carries every census line (`lines`).
 *
 * Controls (for a matched comparison; each absent is the default path):
 * - `--founders floor`: founders start half a tile above the floor whatever their lift (default: at their neutral height).
 * - `--buoyancy off`: `lift: 0`, so no restoring force. The neutral height is still computed and the swim cost (thrust
 *   away from it) still charged. There is no gravity term, so a cell without buoyancy does not sink of itself.
 * - `--thrust off`: `thrust: false`, so no cell ever thrusts (no drive, chase or sealed push) and no move or swim cost is
 *   charged; contacts no longer project anything, as no body pushes.
 * Extra `--key value` pairs override keys of the default config (numbers, or true/false).
 */

import { defaultRoam3dConfig, foundRoam3d, PLAN_REST, type Roam3dConfig, type Roam3dWorld } from '../packages/softroam3d-ref/src/index.ts';

declare const Deno: { args: string[]; exit(code: number): never } | undefined;
declare const process: { argv: string[]; exit(code: number): never } | undefined;

function argv(): string[] {
  if (typeof Deno !== 'undefined') return Deno.args;
  if (typeof process !== 'undefined') return process.argv.slice(2);
  return [];
}

function exit(code: number): void {
  if (typeof Deno !== 'undefined') Deno.exit(code);
  if (typeof process !== 'undefined') process.exit(code);
}

/** Steps between gate evaluations: fixed, so the verdict does not depend on how often lines are printed. */
export const GATE_CADENCE = 100;
/** The share of live cells that must be off the floor. */
export const GATE_SHARE = 0.3;
/** The Phase A year, and the fewest distinct seeds the Phase A bar is judged on. */
export const PHASE_A_STEPS = 12000;
export const PHASE_A_SEEDS = 4;

export interface GateOptions {
  seed: number;
  steps: number;
  /** Print a census line every this many steps (default 1000). Does not change the verdict. */
  every?: number;
  overrides?: Partial<Roam3dConfig>;
  /** Founder heights (default 'neutral'). */
  place?: 'neutral' | 'floor';
  log?: (line: string) => void;
}

export interface GateResult {
  seed: number;
  steps: number;
  place: 'neutral' | 'floor';
  overrides: Partial<Roam3dConfig>;
  /** Evaluations made (step 0, every GATE_CADENCE steps, the last step). */
  evaluations: number;
  cells: number;
  bodies: number;
  /** Cells of the largest body, mean cells per body, and the shares of live cells in bodies of 2+ and 3+ cells (last step). */
  largestBody: number;
  meanBodySize: number;
  shareInBodies2: number;
  shareInBodies3: number;
  /** Off-floor share (y > 2 tiles) at step 0, at the last step, its minimum, and its mean over the second half's evaluations. */
  step0Share: number;
  finalShare: number;
  minShare: number;
  secondHalfMeanShare: number;
  /** The first nonzero residual met at an evaluation, else 0. */
  residual: number;
  /** Least live cells at any evaluation. */
  minCells: number;
  ccUnconverged: number;
  /** Live cells whose plan is release-only (see the header), at the last step, and their share of the live cells. */
  releaseOnly: number;
  releaseOnlyShare: number;
  /** Every census line, as numbers. */
  lines: GateLine[];
  stepsPerSecond: number;
  /** Whether the run lasted the Phase A year (PHASE_A_STEPS). */
  fullYear: boolean;
  /** The per-run predicate of this one run; never the Phase A bar (see `phase-a`). */
  run: { pass: boolean; reasons: string[] };
  note: string;
}

export interface GateLine {
  step: number;
  cells: number;
  bodies: number;
  offFloorShare: number;
  shareInBodies2: number;
  shareInBodies3: number;
  releaseOnly: number;
  releaseOnlyShare: number;
}

/**
 * Whether cell `s`'s plan is release-only: walking it from mode 0 and from the cell's current mode, no keep act (0-3)
 * is met before a rest (act 8 or more); a release (4-7) goes on to the entry's next mode. See the header.
 */
export function isReleaseOnly(w: Roam3dWorld, s: number): boolean {
  const c = w.cells;
  const plan = [c.plan0[s], c.plan1[s], c.plan2[s], c.plan3[s], c.plan4[s], c.plan5[s], c.plan6[s], c.plan7[s]];
  const entry = (m: number): number => ((m & 1) === 0 ? plan[m >> 1] & 0xffff : (plan[m >> 1] >>> 16) & 0xffff);
  for (const start of [0, c.mode[s] & 15]) {
    const seen = new Set<number>();
    for (let m = start; !seen.has(m);) {
      seen.add(m);
      const e = entry(m);
      const act = e & 15;
      if (act < 4) return false;
      if (act >= PLAN_REST) break;
      m = (e >>> 8) & 15;
    }
  }
  return true;
}

function releaseOnlyCount(w: Roam3dWorld): number {
  let n = 0;
  for (const s of w.liveSlots()) if (isReleaseOnly(w, s)) n++;
  return n;
}

/** The Phase A bar over per-seed gate results (pure): see the header. */
export function phaseAVerdict(results: readonly GateResult[]): { pass: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const seeds = results.map((r) => r.seed);
  const distinct = new Set(seeds);
  if (distinct.size !== seeds.length) reasons.push(`a seed is repeated (${seeds.join(', ')})`);
  if (distinct.size < PHASE_A_SEEDS) reasons.push(`${distinct.size} distinct seeds, fewer than ${PHASE_A_SEEDS}`);
  for (const r of results) {
    if (r.steps < PHASE_A_STEPS) reasons.push(`seed ${r.seed}: ${r.steps} steps, shorter than the year (${PHASE_A_STEPS})`);
    if (Object.keys(r.overrides).length > 0 || r.place !== 'neutral') reasons.push(`seed ${r.seed}: not the default config`);
    if (!r.run.pass) reasons.push(`seed ${r.seed}: ${r.run.reasons.join('; ')}`);
  }
  return { pass: reasons.length === 0, reasons };
}

/** Body sizes of the live cells: (bodies, largest, cells in bodies of 2+, of 3+). */
function bodySizes(w: Roam3dWorld): { bodies: number; largest: number; in2: number; in3: number } {
  const c = w.cells;
  const size = new Map<number, number>();
  for (const s of w.liveSlots()) size.set(c.root[s], (size.get(c.root[s]) ?? 0) + 1);
  let largest = 0, in2 = 0, in3 = 0;
  for (const n of size.values()) {
    if (n > largest) largest = n;
    if (n >= 2) in2 += n;
    if (n >= 3) in3 += n;
  }
  return { bodies: size.size, largest, in2, in3 };
}

/** Run the gate. */
export function runGate(o: GateOptions): GateResult {
  const every = o.every ?? 1000;
  const overrides = o.overrides ?? {};
  const place = o.place ?? 'neutral';
  const log = o.log ?? (() => {});
  const w = foundRoam3d({ ...defaultRoam3dConfig(), ...overrides, seed: o.seed }, { place });
  const reasons: string[] = [];
  let evaluations = 0;
  let minShare = 1;
  let minCells = Infinity;
  let halfSum = 0;
  let halfN = 0;
  let residual = 0;
  let step0Share = 0;
  let extinctAt = -1;
  const evaluate = (i: number): void => {
    const c = w.census();
    evaluations++;
    if (i === 0) step0Share = c.offFloorShare;
    if (c.cells < minCells) minCells = c.cells;
    if (c.cells === 0 && extinctAt < 0) extinctAt = i;
    if (c.residual !== 0 && residual === 0) { residual = c.residual; reasons.push(`residual ${c.residual} at step ${i}`); }
    if (c.offFloorShare < minShare) minShare = c.offFloorShare;
    if (2 * i > o.steps) { halfSum += c.offFloorShare; halfN++; }
  };
  const lines: GateLine[] = [];
  const line = (): void => {
    const c = w.census();
    const b = bodySizes(w);
    const rel = releaseOnlyCount(w);
    const per = (x: number): number => (c.cells ? x / c.cells : 0);
    lines.push({ step: c.step, cells: c.cells, bodies: c.bodies, offFloorShare: c.offFloorShare, shareInBodies2: per(b.in2), shareInBodies3: per(b.in3), releaseOnly: rel, releaseOnlyShare: per(rel) });
    log(`step ${c.step} cells ${c.cells} bodies ${c.bodies} largest ${c.largest} in2 ${per(b.in2).toFixed(3)} ` +
      `in3 ${per(b.in3).toFixed(3)} relOnly ${rel} (${per(rel).toFixed(3)}) offFloor ${c.offFloorShare.toFixed(3)} meanY ${c.meanY.toFixed(1)} ` +
      `water ${c.waterFood} floor ${c.floorFood} held ${c.held} reservoir ${c.reservoir} residual ${c.residual} ` +
      `lift ${c.lift.toFixed(0)} chase ${c.chase.toFixed(0)} drive ${c.drive.toFixed(0)} turn ${c.turn.toFixed(0)} ` +
      `divisions ${c.divisions} releases ${c.releases} deaths ${c.deaths} cc ${c.ccRounds}/${c.ccUnconverged}`);
  };
  evaluate(0);
  const t0 = performance.now();
  for (let i = 1; i <= o.steps; i++) {
    w.stepOnce();
    if (i % GATE_CADENCE === 0 || i === o.steps) evaluate(i);
    if (i % every === 0 || i === o.steps) line();
  }
  const secs = (performance.now() - t0) / 1000;
  const c = w.census();
  const b = bodySizes(w);
  const secondHalfMeanShare = halfN > 0 ? halfSum / halfN : c.offFloorShare;
  if (extinctAt >= 0) reasons.push(`extinct: no live cells at step ${extinctAt}`);
  if (c.ccUnconverged !== 0) reasons.push(`${c.ccUnconverged} unconverged body labellings`);
  if (!(c.offFloorShare >= GATE_SHARE)) reasons.push(`final off-floor share ${c.offFloorShare.toFixed(3)} < ${GATE_SHARE}`);
  if (!(secondHalfMeanShare >= GATE_SHARE)) reasons.push(`second-half mean off-floor share ${secondHalfMeanShare.toFixed(3)} < ${GATE_SHARE}`);
  const rel = releaseOnlyCount(w);
  const fullYear = o.steps >= PHASE_A_STEPS;
  return {
    seed: o.seed, steps: o.steps, place, overrides, evaluations,
    cells: c.cells, bodies: c.bodies, largestBody: b.largest, meanBodySize: c.bodies ? c.cells / c.bodies : 0,
    shareInBodies2: c.cells ? b.in2 / c.cells : 0, shareInBodies3: c.cells ? b.in3 / c.cells : 0,
    step0Share, finalShare: c.offFloorShare, minShare: evaluations ? minShare : c.offFloorShare, secondHalfMeanShare,
    residual, minCells: Number.isFinite(minCells) ? minCells : c.cells, ccUnconverged: c.ccUnconverged,
    releaseOnly: rel, releaseOnlyShare: c.cells ? rel / c.cells : 0, lines,
    stepsPerSecond: o.steps / secs,
    fullYear,
    run: { pass: reasons.length === 0, reasons },
    note: fullYear
      ? 'one run on one seed: this is the per-run predicate, not the Phase A bar (that needs phase-a, at least four seeds)'
      : `one run of ${o.steps} steps, shorter than the Phase A year (${PHASE_A_STEPS}): the per-run predicate only, it says nothing about the Phase A bar`,
  };
}

const USAGE = 'usage: deno run -A --no-lock tools/softroam3d.ts gate --seed N --steps 12000 [--every 1000] ' +
  '[--founders neutral|floor] [--buoyancy on|off] [--thrust on|off] [--key value ...]\n' +
  '       deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--every 1000]';

/** A whole number (>= min) from a flag's value. */
function wholeArg(k: string, v: string, min: number): number {
  const n = Number(v);
  if (v.trim() === '' || !Number.isSafeInteger(n) || n < min) throw new Error(`--${k} takes a whole number >= ${min}, not ${v}`);
  return n;
}

function phaseA(args: string[]): void {
  let seeds: number[] = [];
  let steps = PHASE_A_STEPS, every = 1000;
  try {
    for (let i = 1; i < args.length; i += 2) {
      const k = args[i].replace(/^--/, '');
      const v = args[i + 1];
      if (v === undefined) throw new Error(`missing value for ${k}`);
      if (k === 'seeds') seeds = v.split(',').map((x) => wholeArg('seeds', x, 0));
      else if (k === 'steps') steps = wholeArg(k, v, 1);
      else if (k === 'every') every = wholeArg(k, v, 1);
      else throw new Error(`phase-a takes --seeds, --steps and --every only (the bar is on the default config), not --${k}`);
    }
    if (new Set(seeds).size !== seeds.length) throw new Error(`--seeds repeats a seed (${seeds.join(',')})`);
    if (seeds.length < PHASE_A_SEEDS) throw new Error(`--seeds needs at least ${PHASE_A_SEEDS} distinct seeds, got ${seeds.length}`);
    if (steps < PHASE_A_STEPS) throw new Error(`--steps must be at least the Phase A year (${PHASE_A_STEPS}), got ${steps}`);
  } catch (e) {
    console.error(String(e));
    console.error(USAGE);
    exit(2);
    return;
  }
  const out = runPhaseA({ seeds, steps, every, log: (l) => console.log(l) });
  console.log(JSON.stringify(out));
  exit(out.phaseA.pass ? 0 : 1);
}

export interface PhaseAResult {
  phaseA: { pass: boolean; reasons: string[] };
  seeds: number[];
  steps: number;
  /** The minimum off-floor share of each run: reported, not part of the bar. */
  minShareBySeed: Record<string, number>;
  minShareNote: string;
  results: GateResult[];
}

/**
 * Run the gate on each seed in turn (default config) and judge the Phase A bar over them with `phaseAVerdict`. The CLI
 * refuses a short year or too few seeds before calling this; called directly, those come back as reasons in `phaseA`.
 */
export function runPhaseA(o: { seeds: readonly number[]; steps: number; every?: number; log?: (line: string) => void }): PhaseAResult {
  const log = o.log ?? (() => {});
  const results: GateResult[] = [];
  for (const seed of o.seeds) {
    const r = runGate({ seed, steps: o.steps, every: o.every, log: (l) => log(`seed ${seed} ${l}`) });
    results.push(r);
    log(`seed ${seed} run: ${r.run.pass ? 'pass' : `FAIL (${r.run.reasons.join('; ')})`}; final share ${r.finalShare.toFixed(3)}, second-half mean ${r.secondHalfMeanShare.toFixed(3)}, min ${r.minShare.toFixed(3)} (reported, not part of the bar)`);
  }
  const minShareBySeed: Record<string, number> = {};
  for (const r of results) minShareBySeed[r.seed] = r.minShare;
  return { phaseA: phaseAVerdict(results), seeds: [...o.seeds], steps: o.steps, minShareBySeed, minShareNote: 'reported, not part of the bar', results };
}

function onOff(k: string, v: string): boolean {
  if (v !== 'on' && v !== 'off') throw new Error(`--${k} takes on or off, not ${v}`);
  return v === 'on';
}

function main(): void {
  const args = argv();
  if (args[0] === 'phase-a') { phaseA(args); return; }
  if (args[0] !== 'gate') { console.log(USAGE); exit(2); return; }
  let seed = 1, steps = 12000, every = 1000;
  let place: 'neutral' | 'floor' = 'neutral';
  const overrides: Record<string, number | boolean> = {};
  try {
    for (let i = 1; i < args.length; i += 2) {
      const k = args[i].replace(/^--/, '');
      const v = args[i + 1];
      if (v === undefined) throw new Error(`missing value for ${k}`);
      if (k === 'founders') {
        if (v !== 'neutral' && v !== 'floor') throw new Error(`--founders takes neutral or floor, not ${v}`);
        place = v;
      } else if (k === 'buoyancy') { if (!onOff(k, v)) overrides.lift = 0; }
      else if (k === 'thrust') { if (!onOff(k, v)) overrides.thrust = false; }
      else if (k === 'seed' || k === 'steps' || k === 'every') {
        const n = wholeArg(k, v, k === 'seed' ? 0 : 1);
        if (k === 'seed') seed = n; else if (k === 'steps') steps = n; else every = n;
      } else {
        const n = v === 'true' ? true : v === 'false' ? false : Number(v);
        if (typeof n === 'number' && !Number.isFinite(n)) throw new Error(`--${k} takes a number or true/false, not ${v}`);
        overrides[k] = n;
      }
    }
  } catch (e) {
    console.error(String(e));
    console.error(USAGE);
    exit(2);
    return;
  }
  const r = runGate({ seed, steps, every, overrides: overrides as Partial<Roam3dConfig>, place, log: (l) => console.log(l) });
  console.log(JSON.stringify(r));
  exit(r.run.pass ? 0 : 1);
}

if ((import.meta as { main?: boolean }).main) main();
