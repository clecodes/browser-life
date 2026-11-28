/**
 * Soft Roam 3D, Phase A gate (docs/softroam-2026-11-25/PLAN-3D-WEBGPU.md section 4): run the CPU reference twin and
 * judge whether the water column stays inhabited off the floor.
 *
 *   deno run -A --no-lock tools/softroam3d.ts gate --seed 1 --steps 12000 [--every 1000]
 *       [--founders neutral|floor] [--buoyancy on|off] [--thrust on|off] [--key value ...]
 *   deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--every 1000] [--allow-seen]
 *
 * `gate` is ONE RUN on one seed. It evaluates the world at step 0 and every 100 steps (and at the last step), whatever
 * `--every` is; `--every` only sets how often a census line is printed. The per-run predicate, all of it required:
 * - live cells > 0 at every evaluation;
 * - residual exactly 0 at every evaluation (and no unconverged body labelling);
 * - the share of live cells with y > 2 tiles is at least 0.30 at the last step, and its mean over the evaluations in the
 *   second half of the run (step > steps / 2) is at least 0.30.
 * Its last line is one JSON object with the numbers and `run: { pass, reasons }`, the result of that one run only,
 * `stepsRun` (the steps it really ran) and `fullYear` (true when it ran at least the Phase A year of 12,000 steps). A
 * single run never judges the Phase A bar, whatever its length; the JSON says so in `note`. Exit 1 when the run ran to
 * the end and failed, 2 on bad arguments: an unknown config key (`--thruts false` is refused, not run with thrust on) or
 * a value the kernel refuses is caught before anything is founded.
 *
 * `phase-a` judges the Phase A bar on at least four distinct seeds, each a full year (at least 12,000 steps run) on the
 * default config (no overrides). It prints two verdicts in its JSON, and both in the human-readable line just before it:
 * - `phaseA`, the PRE-STATED bar: every run passes the per-run predicate above (final share and second-half mean). It
 *   was fixed on 2026-11-28, before any unseen seed was run, and is kept as stated for that reason. It is one reading of
 *   the plan's sentence "at least 30% of live cells must persist off the floor across a full seasonal year", not the
 *   only one: a run can dip well under 0.30 mid-year and still pass it.
 * - `phaseAStrict`, a stricter reading printed beside it: everything `phaseA` requires, and on every seed the off-floor
 *   share is at least 0.30 at EVERY evaluation from step 1,000 on (`minShareAfterTransient`). The first 1,000 steps are
 *   left out as the founding transient: founders start one-cell and spaced, and the first bodies are still forming.
 * The exit code follows `phaseA` (0 pass, 1 fail, 2 bad arguments). Seeds 1 and 2 were used while building and tuning
 * the defaults, so `phase-a` refuses them (exit 2) unless `--allow-seen` is given; then the JSON says `heldOut: false`
 * and the human line says the run is not a held-out test. Choosing seeds no tuning has seen is otherwise the caller's
 * part. It refuses fewer than four distinct seeds, a repeated seed or fewer than 12,000 steps before running anything
 * (exit 2). The runs go one after the other on the CPU twin: on an Apple M1 Max a default-aquarium year takes about two
 * and a half minutes (the bench measured 82 CPU steps/s at the 3,800 live cells the aquarium levels off near; the
 * early, sparse steps run faster), so four seeds take about ten. Census lines are printed with their seed; the last line
 * is one JSON object: `phaseA`, `phaseAStrict`, `heldOut`, the per-seed results, and `minShareBySeed`. The minimum
 * off-floor share over each run's evaluations from step 0 (`minShare`) is reported, not judged by either verdict.
 *
 * Measurements beside the bar (no rule reads them):
 * - At every census line, the shares of live cells in bodies of 2+ and of 3+ cells (`in2`, `in3`), and the live cells
 *   whose plan is release-only (`relOnly`, count and share). A plan is release-only for a cell when, following it from
 *   mode 0 (where every released daughter and every new body root starts) and from the cell's current mode, no keep act
 *   (act 0-3) is ever met: at mode m the walk stops at a rest (act 8, or 9-15, which the kernel also treats as rest) and
 *   after a release (act 4-7) goes on to the entry's own next mode. It counts cells from whose CURRENT plan no keep act is reached by
 *   walking forward from mode 0 or the current mode; it says nothing about a lineage's future, nor that the cell cannot keep. A released daughter gets a copy of the plan that can differ in
 *   one place (a plan copy error), which can bring a keep act back, so the descendants of a release-only cell can grow
 *   bodies. (The planted speck plan is release-only, and plan copy errors can make others.) Caveat: die's step back can
 *   return a mother whose kept daughter died to the mode that made that daughter, which the walk does not follow, so a
 *   cell counted here can have kept a daughter before. The result JSON carries every census line (`lines`).
 *
 * Controls (for a matched comparison; each absent is the default path):
 * - `--founders floor`: founders start half a tile above the floor whatever their lift (default: at their neutral height).
 * - `--buoyancy off`: `lift: 0`, so no restoring force. The neutral height is still computed and the swim cost (thrust
 *   away from it) still charged. There is no gravity term, so a cell without buoyancy does not sink of itself.
 * - `--thrust off`: `thrust: false`, so no cell ever thrusts (no drive, chase or sealed push) and no move or swim cost is
 *   charged; contacts no longer project anything, as no body pushes.
 * Extra `--key value` pairs override keys of the default config (numbers, or true/false for `kinds` and `thrust`); a
 * key the config does not have is refused. A later operand overrides an earlier one: `--thrust off --thrust on` runs with
 * thrust, and `--buoyancy on` after `--buoyancy off` gives back the lift before it (an earlier `--lift`, else the
 * default); `--lift` after `--buoyancy off` sets that lift.
 */

import {
  defaultRoam3dConfig, foundRoam3d, PLAN_REST, R3_CONFIG_KEYS, validateRoam3dConfig, type Roam3dConfig, type Roam3dWorld,
} from '../packages/softroam3d-ref/src/index.ts';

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
/** Steps left out of the strict verdict as the founding transient. */
export const TRANSIENT_STEPS = 1000;
/** The seeds used while building and tuning the defaults: not a held-out test. */
export const DEV_SEEDS: readonly number[] = [1, 2];
const DEV_REFUSAL = 'seeds 1 and 2 were used to tune the defaults: pass --allow-seen to run them anyway (not a held-out test)';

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
  /** Least off-floor share at the evaluations from step TRANSIENT_STEPS on (what `phaseAStrict` judges); null when the run never got there. */
  minShareAfterTransient: number | null;
  /** The first nonzero residual met at an evaluation, else 0. */
  residual: number;
  /** Least live cells at any evaluation. */
  minCells: number;
  ccUnconverged: number;
  /**
   * Live cells whose current plan reaches no keep act walking forward from mode 0 or the current mode (release-only, see the header), at the last step, and their
   * share of the live cells. Not a statement about any lineage's future: a daughter's plan copy can bring a keep act back.
   */
  releaseOnly: number;
  releaseOnlyShare: number;
  /** Every census line, as numbers. */
  lines: GateLine[];
  stepsPerSecond: number;
  /** Steps the run really executed (the verdicts judge this, not the request). */
  stepsRun: number;
  /** Whether the run executed the Phase A year (PHASE_A_STEPS). */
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
  /** Release-only cells (no keep act reached walking the current plan forward; see the header) and their share. */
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

/** A whole number in [min, max]. */
const isWhole = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;

/**
 * The pre-stated Phase A bar over per-seed gate results (pure; see the header): at least four distinct seeds, each a
 * full year actually run on the default config, each passing the per-run predicate. It fails closed: a result missing a
 * field it reads does not pass.
 */
export function phaseAVerdict(results: readonly GateResult[]): { pass: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const seeds = results.map((r) => r.seed);
  const distinct = new Set(seeds);
  if (distinct.size !== seeds.length) reasons.push(`a seed is repeated (${seeds.join(', ')})`);
  if (distinct.size < PHASE_A_SEEDS) reasons.push(`${distinct.size} distinct seeds, fewer than ${PHASE_A_SEEDS}`);
  for (const r of results) {
    if (!isWhole(r.seed, 0, 0xffffffff)) reasons.push(`seed ${r.seed} is not a whole number in [0, 2^32)`);
    if (!(r.steps >= PHASE_A_STEPS) || !(r.stepsRun >= PHASE_A_STEPS)) {
      reasons.push(`seed ${r.seed}: ${r.stepsRun} steps run, shorter than the year (${PHASE_A_STEPS})`);
    }
    if (typeof r.overrides !== 'object' || r.overrides === null || Object.keys(r.overrides).length > 0 || r.place !== 'neutral') {
      reasons.push(`seed ${r.seed}: not the default config`);
    }
    if (r.run?.pass !== true) reasons.push(`seed ${r.seed}: ${(r.run?.reasons ?? ['no per-run result']).join('; ')}`);
  }
  return { pass: reasons.length === 0, reasons };
}

/** How many evaluations a run of `steps` steps has: step 0, every GATE_CADENCE steps, and the last step. */
export function expectedEvaluations(steps: number): number {
  if (!Number.isSafeInteger(steps) || steps < 0) return -1;
  return Math.floor(steps / GATE_CADENCE) + 1 + (steps % GATE_CADENCE === 0 ? 0 : 1);
}

/**
 * The strict reading (see the header): everything `phaseAVerdict` requires, and on every seed an off-floor share of at
 * least GATE_SHARE at every evaluation from step TRANSIENT_STEPS on. Fails closed on a missing minimum.
 */
export function phaseAStrictVerdict(results: readonly GateResult[]): { pass: boolean; reasons: string[] } {
  const reasons = [...phaseAVerdict(results).reasons];
  for (const r of results) {
    const m = r.minShareAfterTransient;
    const want = expectedEvaluations(r.stepsRun);
    if (r.evaluations !== want) reasons.push(`seed ${r.seed}: ${r.evaluations} evaluations where a run of ${r.stepsRun} steps has ${want}`);
    if (typeof m !== 'number') reasons.push(`seed ${r.seed}: no evaluation from step ${TRANSIENT_STEPS} on`);
    else if (!(m >= GATE_SHARE)) reasons.push(`seed ${r.seed}: off-floor share ${m.toFixed(3)} at an evaluation from step ${TRANSIENT_STEPS} on (< ${GATE_SHARE})`);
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

/** Run the gate. Throws RangeError on a seed, step count or cadence that is not a whole number in range. */
export function runGate(o: GateOptions): GateResult {
  if (!isWhole(o.seed, 0, 0xffffffff)) throw new RangeError(`runGate: seed must be a whole number in [0, 2^32), not ${String(o.seed)}`);
  if (!isWhole(o.steps, 1, 0xffffffff)) throw new RangeError(`runGate: steps must be a whole number >= 1, not ${String(o.steps)}`);
  if (o.every !== undefined && !isWhole(o.every, 1, 0xffffffff)) throw new RangeError(`runGate: every must be a whole number >= 1, not ${String(o.every)}`);
  const every = o.every ?? 1000;
  // A copy: the result must keep the overrides the world was founded with, whatever the caller does to its object later.
  const overrides: Partial<Roam3dConfig> = { ...(o.overrides ?? {}) };
  const place = o.place ?? 'neutral';
  const log = o.log ?? (() => {});
  const w = foundRoam3d({ ...defaultRoam3dConfig(), ...overrides, seed: o.seed }, { place });
  const reasons: string[] = [];
  let evaluations = 0;
  let minShare = 1;
  let minCells = Infinity;
  let halfSum = 0;
  let halfN = 0;
  let minLate = Infinity;
  let stepsRun = 0;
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
    if (i >= TRANSIENT_STEPS && c.offFloorShare < minLate) minLate = c.offFloorShare;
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
    stepsRun++;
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
  const fullYear = stepsRun >= PHASE_A_STEPS;
  return {
    seed: o.seed, steps: o.steps, place, overrides, evaluations,
    cells: c.cells, bodies: c.bodies, largestBody: b.largest, meanBodySize: c.bodies ? c.cells / c.bodies : 0,
    shareInBodies2: c.cells ? b.in2 / c.cells : 0, shareInBodies3: c.cells ? b.in3 / c.cells : 0,
    step0Share, finalShare: c.offFloorShare, minShare: evaluations ? minShare : c.offFloorShare, secondHalfMeanShare,
    minShareAfterTransient: Number.isFinite(minLate) ? minLate : null,
    residual, minCells: Number.isFinite(minCells) ? minCells : c.cells, ccUnconverged: c.ccUnconverged,
    releaseOnly: rel, releaseOnlyShare: c.cells ? rel / c.cells : 0, lines,
    stepsPerSecond: stepsRun / secs,
    stepsRun,
    fullYear,
    run: { pass: reasons.length === 0, reasons },
    note: fullYear
      ? 'one run on one seed: this is the per-run predicate, not the Phase A bar (that needs phase-a, at least four seeds)'
      : `one run of ${o.steps} steps, shorter than the Phase A year (${PHASE_A_STEPS}): the per-run predicate only, it says nothing about the Phase A bar`,
  };
}

const USAGE = 'usage: deno run -A --no-lock tools/softroam3d.ts gate --seed N --steps 12000 [--every 1000] ' +
  '[--founders neutral|floor] [--buoyancy on|off] [--thrust on|off] [--key value ...]\n' +
  '       deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--every 1000] [--allow-seen]';

/** A whole number in [min, max] from a flag's value. */
function wholeArg(k: string, v: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  const n = Number(v);
  if (v.trim() === '' || !Number.isSafeInteger(n) || n < min || n > max) throw new Error(`--${k} takes a whole number from ${min} to ${max}, not ${v}`);
  return n;
}

/** The options of `phase-a` from its arguments (args[0] is the command). Throws on anything it refuses. */
export function parsePhaseAArgs(args: readonly string[]): { seeds: number[]; steps: number; every: number; allowSeen: boolean } {
  let seeds: number[] = [];
  let steps = PHASE_A_STEPS, every = 1000, allowSeen = false;
  for (let i = 1; i < args.length; i++) {
    const k = args[i].replace(/^--/, '');
    if (k === 'allow-seen') { allowSeen = true; continue; }
    const v = args[++i];
    if (v === undefined) throw new Error(`missing value for ${k}`);
    if (k === 'seeds') seeds = v.split(',').map((x) => wholeArg('seeds', x, 0, 0xffffffff));
    else if (k === 'steps') steps = wholeArg(k, v, 1, 0xffffffff);
    else if (k === 'every') every = wholeArg(k, v, 1, 0xffffffff);
    else throw new Error(`phase-a takes --seeds, --steps, --every and --allow-seen only (the bar is on the default config), not --${k}`);
  }
  if (new Set(seeds).size !== seeds.length) throw new Error(`--seeds repeats a seed (${seeds.join(',')})`);
  if (seeds.length < PHASE_A_SEEDS) throw new Error(`--seeds needs at least ${PHASE_A_SEEDS} distinct seeds, got ${seeds.length}`);
  if (steps < PHASE_A_STEPS) throw new Error(`--steps must be at least the Phase A year (${PHASE_A_STEPS}), got ${steps}`);
  if (!allowSeen && seeds.some((x) => DEV_SEEDS.includes(x))) throw new Error(DEV_REFUSAL);
  return { seeds, steps, every, allowSeen };
}

function phaseA(args: string[]): void {
  let o: ReturnType<typeof parsePhaseAArgs>;
  try {
    o = parsePhaseAArgs(args);
  } catch (e) {
    console.error(String(e));
    console.error(USAGE);
    exit(2);
    return;
  }
  const out = runPhaseA({ ...o, log: (l) => console.log(l) });
  console.log(phaseAHumanLine(out));
  console.log(JSON.stringify(out));
  exit(out.phaseA.pass ? 0 : 1);
}

/** The human-readable line `phase-a` prints just before its JSON line: both verdicts, and whether the seeds were held out. */
export function phaseAHumanLine(out: Pick<PhaseAResult, 'phaseA' | 'phaseAStrict' | 'heldOut' | 'seeds'>): string {
  const word = (v: { pass: boolean }): string => (v.pass ? 'PASS' : 'FAIL');
  const seen = out.seeds.filter((x) => DEV_SEEDS.includes(x));
  return `Phase A, pre-stated bar (final share and second-half mean >= ${GATE_SHARE}): ${word(out.phaseA)}; ` +
    `strict (share >= ${GATE_SHARE} at every evaluation from step ${TRANSIENT_STEPS} on): ${word(out.phaseAStrict)}; ` +
    (out.heldOut ? `held-out seeds ${out.seeds.join(', ')}` : `NOT a held-out test (seed${seen.length > 1 ? 's' : ''} ${seen.join(' and ')} used to tune the defaults)`) +
    '; the exit code follows the pre-stated bar';
}

export interface PhaseAResult {
  /** The pre-stated bar (see the header); the exit code follows it. */
  phaseA: { pass: boolean; reasons: string[] };
  /** The strict reading, printed beside it (see the header). */
  phaseAStrict: { pass: boolean; reasons: string[] };
  /** False when a development seed (1 or 2) was run: then this is not a held-out test. */
  heldOut: boolean;
  seeds: number[];
  steps: number;
  /** The minimum off-floor share of each run from step 0: reported, not judged. */
  minShareBySeed: Record<string, number>;
  minShareNote: string;
  results: GateResult[];
}

/**
 * Run the gate on each seed in turn (default config) and judge both verdicts over them. Throws RangeError, before running
 * anything, unless seeds are at least four distinct whole numbers in [0, 2^32) and steps and every whole numbers >= 1;
 * and refuses the development seeds without `allowSeen`. A run shorter than the year is not refused here: it comes back
 * as a reason in both verdicts.
 */
export function runPhaseA(opts: { seeds: readonly number[]; steps: number; every?: number; allowSeen?: boolean; log?: (line: string) => void }): PhaseAResult {
  // A copy taken before anything is checked: the seeds judged are the seeds run, whatever a caller's log callback does.
  const o = { ...opts, seeds: Array.isArray(opts.seeds) ? [...opts.seeds] : opts.seeds };
  if (!Array.isArray(o.seeds) || !o.seeds.every((x) => isWhole(x, 0, 0xffffffff))) throw new RangeError(`runPhaseA: seeds must be whole numbers in [0, 2^32), not ${String(o.seeds)}`);
  if (new Set(o.seeds).size !== o.seeds.length || o.seeds.length < PHASE_A_SEEDS) throw new RangeError(`runPhaseA: needs at least ${PHASE_A_SEEDS} distinct seeds, not ${o.seeds.join(',')}`);
  if (!isWhole(o.steps, 1, 0xffffffff)) throw new RangeError(`runPhaseA: steps must be a whole number >= 1, not ${String(o.steps)}`);
  if (o.every !== undefined && !isWhole(o.every, 1, 0xffffffff)) throw new RangeError(`runPhaseA: every must be a whole number >= 1, not ${String(o.every)}`);
  const heldOut = !o.seeds.some((x) => DEV_SEEDS.includes(x));
  if (!heldOut && o.allowSeen !== true) throw new Error(`runPhaseA: ${DEV_REFUSAL}`);
  const log = o.log ?? (() => {});
  const results: GateResult[] = [];
  for (const seed of o.seeds) {
    const r = runGate({ seed, steps: o.steps, every: o.every, log: (l) => log(`seed ${seed} ${l}`) });
    results.push(r);
    const late = r.minShareAfterTransient === null ? 'none' : r.minShareAfterTransient.toFixed(3);
    log(`seed ${seed} run: ${r.run.pass ? 'pass' : `FAIL (${r.run.reasons.join('; ')})`}; final share ${r.finalShare.toFixed(3)}, second-half mean ${r.secondHalfMeanShare.toFixed(3)}, min from step ${TRANSIENT_STEPS} ${late} (strict verdict), min from step 0 ${r.minShare.toFixed(3)} (reported)`);
  }
  const minShareBySeed: Record<string, number> = {};
  for (const r of results) minShareBySeed[r.seed] = r.minShare;
  return {
    phaseA: phaseAVerdict(results), phaseAStrict: phaseAStrictVerdict(results), heldOut, seeds: [...o.seeds], steps: o.steps,
    minShareBySeed, minShareNote: `reported, not judged (phaseAStrict judges each result's minShareAfterTransient, from step ${TRANSIENT_STEPS} on)`, results,
  };
}

function onOff(k: string, v: string): boolean {
  if (v !== 'on' && v !== 'off') throw new Error(`--${k} takes on or off, not ${v}`);
  return v === 'on';
}

const BOOLEAN_KEYS: readonly string[] = ['kinds', 'thrust'];

/**
 * The options of `gate` from its arguments (args[0] is the command). Throws on anything it refuses, before founding: an
 * unknown key, a value of the wrong type, or a config the kernel refuses (validateRoam3dConfig).
 */
export function parseGateArgs(args: readonly string[]): { seed: number; steps: number; every: number; place: 'neutral' | 'floor'; overrides: Partial<Roam3dConfig> } {
  let seed = 1, steps = 12000, every = 1000;
  let place: 'neutral' | 'floor' = 'neutral';
  const overrides: Record<string, number | boolean> = {};
  // A later operand overrides an earlier one. `--buoyancy off` holds lift at 0 and remembers the lift before it, so a
  // later `--buoyancy on` gives that back (an earlier `--lift`, else the default); a later `--lift` replaces the hold.
  let liftHeld = false;
  let liftBefore: number | boolean | undefined;
  for (let i = 1; i < args.length; i += 2) {
    const k = args[i].replace(/^--/, '');
    const v = args[i + 1];
    if (v === undefined) throw new Error(`missing value for ${k}`);
    if (k === 'founders') {
      if (v !== 'neutral' && v !== 'floor') throw new Error(`--founders takes neutral or floor, not ${v}`);
      place = v;
    } else if (k === 'buoyancy') {
      if (!onOff(k, v)) {
        if (!liftHeld) { liftBefore = overrides.lift; liftHeld = true; }
        overrides.lift = 0;
      } else if (liftHeld) {
        if (liftBefore === undefined) delete overrides.lift; else overrides.lift = liftBefore;
        liftHeld = false;
      }
    } else if (k === 'thrust') {
      // The control's on/off, and the config key's own true/false (the header allows both for thrust). On is the
      // default, so it removes an earlier off rather than adding a key.
      if (v !== 'on' && v !== 'off' && v !== 'true' && v !== 'false') throw new Error(`--thrust takes on, off, true or false, not ${v}`);
      if (v === 'off' || v === 'false') overrides.thrust = false; else delete overrides.thrust;
    }
    else if (k === 'seed' || k === 'steps' || k === 'every') {
      const n = wholeArg(k, v, k === 'seed' ? 0 : 1, 0xffffffff);
      if (k === 'seed') seed = n; else if (k === 'steps') steps = n; else every = n;
    } else if (!(R3_CONFIG_KEYS as readonly string[]).includes(k)) {
      throw new Error(`unknown config key ${k} (--${k})`);
    } else if (BOOLEAN_KEYS.includes(k)) {
      if (v !== 'true' && v !== 'false') throw new Error(`--${k} takes true or false, not ${v}`);
      overrides[k] = v === 'true';
    } else {
      const n = Number(v);
      if (v.trim() === '' || !Number.isFinite(n)) throw new Error(`--${k} takes a number, not ${v}`);
      overrides[k] = n;
      if (k === 'lift') liftHeld = false;
    }
  }
  validateRoam3dConfig({ ...defaultRoam3dConfig(), ...overrides, seed });
  return { seed, steps, every, place, overrides: overrides as Partial<Roam3dConfig> };
}

function main(): void {
  const args = argv();
  if (args[0] === 'phase-a') { phaseA(args); return; }
  if (args[0] !== 'gate') { console.log(USAGE); exit(2); return; }
  let o: ReturnType<typeof parseGateArgs>;
  try {
    o = parseGateArgs(args);
  } catch (e) {
    console.error(String(e));
    console.error(USAGE);
    exit(2);
    return;
  }
  const r = runGate({ ...o, log: (l) => console.log(l) });
  console.log(JSON.stringify(r));
  exit(r.run.pass ? 0 : 1);
}

if ((import.meta as { main?: boolean }).main) main();
