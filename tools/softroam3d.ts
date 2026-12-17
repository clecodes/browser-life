/**
 * Soft Roam 3D, Phase A gate (docs/softroam-2026-11-25/PLAN-3D-WEBGPU.md section 4): run the CPU reference twin and
 * judge whether the water column stays inhabited off the floor.
 *
 *   deno run -A --no-lock tools/softroam3d.ts gate --seed 1 --steps 12000 [--every 1000]
 *       [--founders neutral|floor] [--buoyancy on|off] [--thrust on|off] [--key value ...]
 *   deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--every 1000] [--allow-seen]
 *   deno run -A --no-lock tools/softroam3d.ts cube --world tank|cube128|cube256|cube512 [--seeds 11,23] [--steps 12000]
 *       [--cadence 100] [--every 1000] [--gpu [--per-submit 16]] [--readback]
 *
 * `gate` and `phase-a` are the Phase A gate on the CPU twin and are described first; `cube`, which runs a named world on
 * either twin, has its own section at the end of this header.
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
 *
 * `cube` runs a NAMED WORLD (`ROAM3D_WORLDS` in packages/softroam3d-ref/src/presets.ts: the tank and the three cubes)
 * with its preset's config and founders and nothing else. It takes no config key, so a world's name means the same
 * config here as in the lab and the goldens; `--lift 0` is refused (exit 2), not run. One run a seed (`--seeds`, default
 * 1), one after the other, on the CPU twin, or with `--gpu` on the WGSL twin (packages/softroam3d-gpu, imported only
 * then; it needs WebGPU, so run it with deno): the world is founded on the host, uploaded, and stepped on the device
 * `--cadence` steps at a time (`--per-submit` steps to a command buffer, default 16). It is not the Phase A gate and
 * gives no Phase A verdict: `phase-a` stays the default config on the CPU twin, and no bar has been stated for a cube.
 *
 * It evaluates at step 0, every `--cadence` steps (default 100, the gate's) and at the last step. Unlike `gate`, the
 * cadence moves the evaluation points, so a mean over evaluations depends on it; the JSON records it. A line is printed
 * every `--every` steps (a multiple of the cadence; default the first multiple from 1,000 up) and at the last step.
 * - Every evaluation reads the twin's census: step, live cells, bodies, the largest body, the live cells with y > 2
 *   tiles (`offFloor`) and the conservation residual. On the GPU that is the device's own reduction (32 bytes read back).
 * - The whole state is read at every evaluation on the CPU twin, and on the GPU twin at the last evaluation only, or at
 *   every one with `--readback`. Where it is read the line also carries `upperHalf` (the share of live cells with y above
 *   half the column's height, `y > height / 2` tiles), the mean height, `in2`, `in3` and `relOnly` (as `gate` defines
 *   them), the food ledgers and the mean genes. Where it is not read the state fields are null in the JSON: never
 *   estimated. The food ledgers and mean genes are in the printed line only, not in the JSON.
 *
 * Its checks, all required, are what the exit code follows. The run stops at the first evaluation that fails one, so
 * the numbers then cover the steps run (`stepsRun`):
 * - the census is of the step the run has reached (the device ran what it was asked);
 * - the residual is exactly 0;
 * - live cells > 0;
 * - at step 0 the twin's census equals the founded CPU world's;
 * - wherever the state is read, on either twin: the kernel's state check accepts it (`checkRoam3dState`, the check
 *   `restore` and `Roam3dGpu.upload` run: every bound and link, matter adding up exactly), the independent label check
 *   (`roam3dLabelFault`: union-find over the links, every root the lowest cid of its body) finds no fault, and the
 *   census equals the same counts taken from the state. A state the check refuses gives no state numbers;
 * - on the CPU twin, no labelling has ended unconverged, read at every evaluation. The GPU twin keeps no such count:
 *   the label check at the state reads stands in for it there.
 * The gate's share test (final and second-half mean off-floor share at least 0.30) is printed as `shareTest` and NOT
 * judged: in a column 128 to 512 tiles tall nearly every cell is above 2 tiles, so it says little there, and `upperHalf`
 * is the number to read. Seeds 1 and 2 are not refused, but the JSON then says `heldOut: false` (the tank's defaults were
 * tuned on them and the cubes' amounts were first tried on seed 1). The last line is one JSON object: `pass` (every
 * seed's checks), the per-seed `results`, and with `--gpu` the adapter that ran it. A result has the last evaluation's
 * `liveCells`, `bodies`, `largestBody`, `finalShare` (off-floor), `upperHalfShare` and `residual`, its `checks`, and every
 * evaluation in `lines` (`step`, `liveCells`, `bodies`, `largestBody`, `offFloorShare`, `residual`, and from the state
 * `upperHalfShare`, `meanY`, `shareInBodies2`, `shareInBodies3`, `releaseOnly`, `releaseOnlyShare`, or null). Exit 0
 * when every seed's checks pass, 1 when a check fails or the run could not be made (no WebGPU adapter, a device error:
 * the message says which), 2 on bad arguments. The CPU twin runs every world exactly but slowly on the two large cubes
 * (about a quarter of a second a step once they fill: `allowCpu` in presets.ts).
 */

import {
  checkRoam3dState, defaultRoam3dConfig, foundRoam3d, isRoam3dWorldId, PLAN_REST, R3_CONFIG_KEYS, ROAM3D_WORLDS, roam3dDims,
  roam3dLabelFault, roam3dWorldPreset, Roam3dWorld, validateRoam3dConfig, type Roam3dConfig, type Roam3dWorldId,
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
  '       deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--every 1000] [--allow-seen]\n' +
  '       deno run -A --no-lock tools/softroam3d.ts cube --world tank|cube128|cube256|cube512 [--seeds 11,23] [--steps 12000] ' +
  '[--cadence 100] [--every 1000] [--gpu [--per-submit 16]] [--readback]';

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

const BOOLEAN_KEYS: readonly string[] = ['kinds', 'thrust', 'steer', 'hunters'];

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

// ---------------------------------------------------------------------------------------------------------- cube: a named world on either twin

/** The fast numbers of one evaluation, as either twin's census gives them. */
export interface CubeCensus {
  step: number;
  cells: number;
  bodies: number;
  largestBody: number;
  /** Live cells with y above two tiles. */
  offFloor: number;
  residual: number;
}

/** A twin holding one founded world: the CPU reference, or the WGSL twin behind `--gpu`. */
export interface CubeBackend {
  readonly kind: 'cpu' | 'gpu';
  /** Run `n` whole steps and wait until they are done. */
  advance(n: number): Promise<void>;
  /** The census of the state as it stands. */
  census(): Promise<CubeCensus>;
  /**
   * The whole state as a CPU world: the CPU twin's own world, or the device's state read back and loaded with `restore`
   * (which throws on a state `checkRoam3dState` refuses). The caller checks it again itself, whichever twin it came
   * from, reads it, and does not step it.
   */
  world(): Promise<Roam3dWorld>;
  /** Labellings that ended unconverged so far; null on a twin that keeps no such count (the GPU). */
  ccUnconverged(): number | null;
  destroy(): void;
}

/** Puts a founded world (and the config it was founded with) on a twin. */
export type CubeBackendFactory = (founded: Roam3dWorld, cfg: Roam3dConfig) => Promise<CubeBackend>;

/** The census of a CPU world, in the shape both twins report. */
export function cubeCensusOf(w: Roam3dWorld): CubeCensus {
  const c = w.census();
  return { step: c.step, cells: c.cells, bodies: c.bodies, largestBody: c.largest, offFloor: c.offFloor, residual: c.residual };
}

/** The CPU twin as a backend: the founded world itself, stepped in place. */
export const cubeCpuBackend: CubeBackendFactory = (founded) => Promise.resolve({
  kind: 'cpu' as const,
  advance: (n: number): Promise<void> => { founded.advance(n); return Promise.resolve(); },
  census: (): Promise<CubeCensus> => Promise.resolve(cubeCensusOf(founded)),
  world: (): Promise<Roam3dWorld> => Promise.resolve(founded),
  ccUnconverged: (): number => founded.ccUnconverged,
  destroy: (): void => {},
});

export interface CubeOptions {
  world: Roam3dWorldId;
  seed: number;
  steps: number;
  /** Steps between evaluations (default GATE_CADENCE). Unlike the gate's, it moves the evaluation points. */
  cadence?: number;
  /** Print a line every this many steps: a multiple of the cadence (default the first multiple from 1,000 up). */
  every?: number;
  /** Read the whole state at every evaluation, not only the last (the CPU twin always does). */
  readback?: boolean;
  log?: (line: string) => void;
}

/** One evaluation. The fields from the whole state are null where only the census was read. */
export interface CubeLine {
  step: number;
  liveCells: number;
  bodies: number;
  largestBody: number;
  offFloorShare: number;
  residual: number;
  /** Share of live cells with y above half the column's height. */
  upperHalfShare: number | null;
  /** Mean height of live cells, in tiles. */
  meanY: number | null;
  shareInBodies2: number | null;
  shareInBodies3: number | null;
  /** Release-only cells (as `gate` counts them) and their share. */
  releaseOnly: number | null;
  releaseOnlyShare: number | null;
}

export interface CubeResult {
  world: Roam3dWorldId;
  backend: 'cpu' | 'gpu';
  seed: number;
  steps: number;
  cadence: number;
  size: number;
  height: number;
  cap: number;
  fieldTiles: number;
  matter: number;
  /** Founders the preset asks for, and founders placed. */
  foundersAsked: number;
  founders: number;
  /** Evaluations made (step 0, every `cadence` steps, the last step; fewer when a check stopped the run). */
  evaluations: number;
  /** Steps confirmed by the census counter, steps attempted, and whether confirmed steps reach PHASE_A_STEPS. */
  stepsRun: number;
  stepsAttempted: number;
  fullYear: boolean;
  /** The last evaluation's census. */
  liveCells: number;
  bodies: number;
  largestBody: number;
  meanBodySize: number;
  /** From the state at the last evaluation; null when it could not be read. */
  upperHalfShare: number | null;
  shareInBodies2: number | null;
  shareInBodies3: number | null;
  releaseOnly: number | null;
  releaseOnlyShare: number | null;
  /** Mean upper-half share over the second half's evaluations; null unless every one of them read the state. */
  secondHalfMeanUpperHalfShare: number | null;
  /** Off-floor share (y > 2 tiles) at step 0, at the last evaluation, its minimum, and its mean over the second half's evaluations. */
  step0Share: number;
  finalShare: number;
  minShare: number;
  secondHalfMeanShare: number;
  /** Least off-floor share at the evaluations from step TRANSIENT_STEPS on; null when the run never got there. */
  minShareAfterTransient: number | null;
  /** The first nonzero residual met at an evaluation, else 0. */
  residual: number;
  minCells: number;
  /** The CPU twin's count of unconverged labellings; null on the GPU twin, which keeps none. */
  ccUnconverged: number | null;
  /** Every evaluation. */
  lines: CubeLine[];
  /** Steps a second of stepping alone (evaluations left out), and the whole run's seconds. */
  stepsPerSecond: number;
  seconds: number;
  /** The hard checks (see the header); the exit code follows them. */
  checks: { pass: boolean; reasons: string[] };
  /** The gate's share test on this run: reported, not judged. */
  shareTest: { pass: boolean; threshold: number; reasons: string[]; note: string };
  note: string;
}

const SHARE_TEST_NOTE = 'reported, not judged: the gate\'s per-run share test (cells with y > 2 tiles), which says little in a ' +
  'column 128 to 512 tiles tall; no bar has been stated for the cube worlds';

/** The default line cadence: the first multiple of the evaluation cadence from 1,000 up. */
export function cubeEveryDefault(cadence: number): number {
  return cadence * Math.ceil(1000 / cadence);
}

/** What is read from the whole state at an evaluation. */
function cubeDetail(w: Roam3dWorld): {
  census: CubeCensus; upper: number; meanY: number; in2: number; in3: number; rel: number; text: string;
} {
  const c = w.census();
  const b = bodySizes(w);
  const rel = releaseOnlyCount(w);
  const half = w.dims.spanY >> 1;
  const y = w.cells.y;
  let upper = 0;
  for (const s of w.liveSlots()) if (y[s] > half) upper++;
  return {
    census: { step: c.step, cells: c.cells, bodies: c.bodies, largestBody: c.largest, offFloor: c.offFloor, residual: c.residual },
    upper, meanY: c.meanY, in2: b.in2, in3: b.in3, rel,
    // The ledgers and mean genes are state; the kernel's cumulative counters (divisions, deaths) are not, so a world
    // loaded from a readback has none and they are left out.
    text: `water ${c.waterFood} floor ${c.floorFood} held ${c.held} reservoir ${c.reservoir} ` +
      `lift ${c.lift.toFixed(0)} chase ${c.chase.toFixed(0)} drive ${c.drive.toFixed(0)} turn ${c.turn.toFixed(0)}`,
  };
}

const CENSUS_KEYS: readonly (keyof CubeCensus)[] = ['step', 'cells', 'bodies', 'largestBody', 'offFloor', 'residual'];
const censusText = (c: CubeCensus): string => CENSUS_KEYS.map((k) => `${k} ${c[k]}`).join(', ');
const censusDiffers = (a: CubeCensus, b: CubeCensus): boolean => CENSUS_KEYS.some((k) => a[k] !== b[k]);
const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * One run of a named world on one seed (see the header). Throws RangeError on a world that is not one, or a seed, step
 * count or cadence that is not a whole number in range; a failed check is not thrown, it comes back in `checks`.
 */
export async function runCube(o: CubeOptions, make: CubeBackendFactory = cubeCpuBackend): Promise<CubeResult> {
  // Snapshot all mutable caller options upfront so callbacks cannot mutate the requested run mid-flight.
  const world = o.world;
  const seed = o.seed;
  const steps = o.steps;
  const rawCadence = o.cadence;
  const rawEvery = o.every;
  const readback = o.readback === true;
  const log = o.log ?? (() => {});
  if (typeof world !== 'string' || !isRoam3dWorldId(world)) throw new RangeError(`runCube: world must be one of ${ROAM3D_WORLDS.map((w) => w.id).join(', ')}, not ${String(world)}`);
  if (!isWhole(seed, 0, 0xffffffff)) throw new RangeError(`runCube: seed must be a whole number in [0, 2^32), not ${String(seed)}`);
  if (!isWhole(steps, 1, 0xffffffff)) throw new RangeError(`runCube: steps must be a whole number >= 1, not ${String(steps)}`);
  const cadence = rawCadence ?? GATE_CADENCE;
  if (!isWhole(cadence, 1, 0xffffffff)) throw new RangeError(`runCube: cadence must be a whole number >= 1, not ${String(rawCadence)}`);
  const every = rawEvery ?? cubeEveryDefault(cadence);
  if (!isWhole(every, 1, Number.MAX_SAFE_INTEGER) || every % cadence !== 0) throw new RangeError(`runCube: every must be a whole multiple of the cadence (${cadence}), not ${String(rawEvery)}`);
  const preset = roam3dWorldPreset(world);
  const cfg = preset.config(seed);
  const founded = foundRoam3d(cfg, { founders: preset.founders });
  const d = founded.dims;
  const want0 = cubeCensusOf(founded);
  const tStart = performance.now();
  const backend = await make(founded, cfg);
  const reasons: string[] = [];
  const lines: CubeLine[] = [];
  let evaluations = 0, stepsRun = 0, stepsAttempted = 0, advanceMs = 0;
  let minShare = 1, minCells = Infinity, minLate = Infinity, step0Share = 0, residual = 0;
  let halfSum = 0, halfN = 0, halfUpperSum = 0, halfUpperN = 0;
  let last: CubeCensus = want0;
  let lastDetail: ReturnType<typeof cubeDetail> | null = null;
  let ccUnconverged: number | null = null;
  try {
    /** Evaluate at step i. Returns whether the run may go on (no check failed here). */
    const evaluate = async (i: number, final: boolean): Promise<boolean> => {
      const before = reasons.length;
      const c = await backend.census();
      if (c.step !== i) {
        // A census of another step is no evaluation of step i: report it, and keep its counts out of the lines and the summary.
        reasons.push(`the census at step ${i} is of step ${c.step}`);
        log(`step ${i}: the census is of step ${c.step} (cells ${c.cells}, bodies ${c.bodies}, residual ${c.residual}); not recorded`);
        return false;
      }
      stepsRun = i;
      evaluations++;
      last = c;
      const share = c.cells > 0 ? c.offFloor / c.cells : 0;
      if (c.residual !== 0) { if (residual === 0) residual = c.residual; reasons.push(`residual ${c.residual} at step ${i}`); }
      if (c.cells === 0) reasons.push(`extinct: no live cells at step ${i}`);
      if (i === 0 && censusDiffers(c, want0)) reasons.push(`step 0: the ${backend.kind} twin's census (${censusText(c)}) is not the founded world's (${censusText(want0)})`);
      ccUnconverged = backend.ccUnconverged();
      if (ccUnconverged !== null && ccUnconverged !== 0) reasons.push(`${ccUnconverged} unconverged body labellings by step ${i}`);
      if (i === 0) step0Share = share;
      if (c.cells < minCells) minCells = c.cells;
      if (share < minShare) minShare = share;
      if (i >= TRANSIENT_STEPS && share < minLate) minLate = share;
      const late = 2 * i > steps;
      if (late) { halfSum += share; halfN++; }
      // The whole state: always on the CPU twin, with --readback, at the last evaluation, and at one that failed a check
      // (it is then the last).
      let det: ReturnType<typeof cubeDetail> | null = null;
      if (backend.kind === 'cpu' || readback || final || reasons.length > before) {
        let w: Roam3dWorld | null = null;
        try {
          w = await backend.world();
        } catch (e) {
          reasons.push(`the state at step ${i} could not be read: ${errText(e)}`);
        }
        if (w !== null) {
          // The kernel's own check, on either twin (the GPU's state has been through it once already, inside `restore`):
          // against the founded world's geometry and params, so a world of another config is refused too.
          let refused: string | null = null;
          try {
            checkRoam3dState({
              size: w.dims.size, height: w.dims.height, cap: w.dims.cap, ...(w.dims.fieldTiles !== 2 ? { fieldTiles: w.dims.fieldTiles } : {}),
              paramsKey: w.paramsKey, step: w.step, nextCid: w.nextCid, reservoir: w.reservoir, cells: w.cells, fields: w.fields,
            }, d, founded.params, founded.paramsKey, 'state check');
          } catch (e) {
            refused = errText(e);
          }
          if (refused !== null) {
            reasons.push(`the state at step ${i} is refused: ${refused}`);
          } else {
            det = cubeDetail(w);
            const fault = roam3dLabelFault(w.cells, d.cap);
            if (fault !== null) reasons.push(`labels at step ${i}: ${fault}`);
            if (censusDiffers(c, det.census)) reasons.push(`step ${i}: the census (${censusText(c)}) differs from the state read back (${censusText(det.census)})`);
          }
        }
      }
      lastDetail = det;
      const perDet = (x: number): number => (det && det.census.cells > 0 ? x / det.census.cells : 0);
      if (late && det) { halfUpperSum += perDet(det.upper); halfUpperN++; }
      const ln: CubeLine = {
        step: i, liveCells: c.cells, bodies: c.bodies, largestBody: c.largestBody, offFloorShare: share, residual: c.residual,
        upperHalfShare: det ? perDet(det.upper) : null, meanY: det ? det.meanY : null,
        shareInBodies2: det ? perDet(det.in2) : null, shareInBodies3: det ? perDet(det.in3) : null,
        releaseOnly: det ? det.rel : null, releaseOnlyShare: det ? perDet(det.rel) : null,
      };
      lines.push(ln);
      const ok = reasons.length === before;
      if (i % every === 0 || final || !ok) {
        log(`step ${i} cells ${c.cells} bodies ${c.bodies} largest ${c.largestBody} offFloor ${share.toFixed(3)} residual ${c.residual}` +
          (det ? ` upperHalf ${perDet(det.upper).toFixed(3)} meanY ${det.meanY.toFixed(1)} in2 ${perDet(det.in2).toFixed(3)} in3 ${perDet(det.in3).toFixed(3)} ` +
            `relOnly ${det.rel} (${perDet(det.rel).toFixed(3)}) ${det.text}` : ''));
      }
      return ok;
    };
    let ok = await evaluate(0, false);
    for (let i = 0; ok && i < steps;) {
      const n = Math.min(cadence, steps - i);
      const t0 = performance.now();
      await backend.advance(n);
      advanceMs += performance.now() - t0;
      i += n;
      stepsAttempted = i;
      ok = await evaluate(i, i === steps);
    }
  } finally {
    backend.destroy();
  }
  const c: CubeCensus = last;
  const det = lastDetail as ReturnType<typeof cubeDetail> | null;
  const per = (x: number): number => (c.cells > 0 ? x / c.cells : 0);
  const perDet = (x: number): number => (det && det.census.cells > 0 ? x / det.census.cells : 0);
  const finalShare = per(c.offFloor);
  const secondHalfMeanShare = halfN > 0 ? halfSum / halfN : finalShare;
  const shareReasons: string[] = [];
  if (!(finalShare >= GATE_SHARE)) shareReasons.push(`final off-floor share ${finalShare.toFixed(3)} < ${GATE_SHARE}`);
  if (!(secondHalfMeanShare >= GATE_SHARE)) shareReasons.push(`second-half mean off-floor share ${secondHalfMeanShare.toFixed(3)} < ${GATE_SHARE}`);
  const fullYear = stepsRun >= PHASE_A_STEPS;
  return {
    world, backend: backend.kind, seed, steps, cadence,
    size: d.size, height: d.height, cap: d.cap, fieldTiles: d.fieldTiles, matter: cfg.matter,
    foundersAsked: preset.founders, founders: want0.cells,
    evaluations, stepsRun, stepsAttempted, fullYear,
    liveCells: c.cells, bodies: c.bodies, largestBody: c.largestBody, meanBodySize: c.bodies > 0 ? c.cells / c.bodies : 0,
    upperHalfShare: det ? perDet(det.upper) : null,
    shareInBodies2: det ? perDet(det.in2) : null, shareInBodies3: det ? perDet(det.in3) : null,
    releaseOnly: det ? det.rel : null, releaseOnlyShare: det ? perDet(det.rel) : null,
    secondHalfMeanUpperHalfShare: halfN > 0 && halfUpperN === halfN ? halfUpperSum / halfN : null,
    step0Share, finalShare, minShare, secondHalfMeanShare,
    minShareAfterTransient: Number.isFinite(minLate) ? minLate : null,
    residual, minCells: Number.isFinite(minCells) ? minCells : c.cells, ccUnconverged, lines,
    stepsPerSecond: advanceMs > 0 ? stepsRun / (advanceMs / 1000) : 0,
    seconds: (performance.now() - tStart) / 1000,
    checks: { pass: reasons.length === 0, reasons },
    shareTest: { pass: shareReasons.length === 0, threshold: GATE_SHARE, reasons: shareReasons, note: SHARE_TEST_NOTE },
    note: (fullYear ? `one run of the ${world} world on one seed` : `one run of the ${world} world, shorter than the Phase A year (${PHASE_A_STEPS} steps)`) +
      ': its checks only. It is not the Phase A gate, and no bar has been stated for this world',
  };
}

export interface CubeOutput {
  command: 'cube';
  world: Roam3dWorldId;
  backend: 'cpu' | 'gpu';
  /** With `--gpu`, the adapter that ran it. */
  adapter?: string;
  seeds: number[];
  steps: number;
  cadence: number;
  /** Every seed's checks passed; the exit code follows it. */
  pass: boolean;
  /** False when a development seed (1 or 2) was run. */
  heldOut: boolean;
  note: string;
  results: CubeResult[];
}

/**
 * `cube` over its seeds, one after the other, each on a fresh twin from `make`. Throws RangeError, before running
 * anything, on seeds that are not distinct whole numbers in [0, 2^32) (at least one), and what `runCube` refuses.
 */
export async function runCubeSeeds(
  opts: Omit<CubeOptions, 'seed'> & { seeds: readonly number[]; adapter?: string },
  make: CubeBackendFactory = cubeCpuBackend,
): Promise<CubeOutput> {
  const seeds = Array.isArray(opts.seeds) ? [...opts.seeds] : [];
  if (seeds.length < 1 || !seeds.every((x) => isWhole(x, 0, 0xffffffff)) || new Set(seeds).size !== seeds.length) {
    throw new RangeError(`runCubeSeeds: seeds must be distinct whole numbers in [0, 2^32), at least one, not ${String(opts.seeds)}`);
  }
  // Snapshot batch options once so callbacks cannot alter later seeds or the summary header.
  const world = opts.world;
  const steps = opts.steps;
  const cadence = opts.cadence;
  const every = opts.every;
  const readback = opts.readback;
  const adapter = opts.adapter;
  const log = opts.log ?? (() => {});
  const results: CubeResult[] = [];
  for (const seed of seeds) {
    const r = await runCube({ world, seed, steps, cadence, every, readback, log: (l) => log(`seed ${seed} ${l}`) }, make);
    results.push(r);
    const up = r.upperHalfShare === null ? 'not read' : r.upperHalfShare.toFixed(3);
    const stepText = r.stepsRun === r.stepsAttempted
      ? `${r.stepsRun} steps run`
      : `${r.stepsRun} steps confirmed (${r.stepsAttempted} attempted)`;
    log(`seed ${seed} checks: ${r.checks.pass ? 'pass' : `FAIL (${r.checks.reasons.join('; ')})`}; ${stepText}, ${r.liveCells} live cells in ${r.bodies} bodies ` +
      `(largest ${r.largestBody}), off-floor share ${r.finalShare.toFixed(3)}, upper-half share ${up}, residual ${r.residual}`);
  }
  const first = results[0];
  return {
    command: 'cube', world, backend: first.backend, ...(adapter !== undefined ? { adapter } : {}),
    seeds, steps, cadence: first.cadence,
    pass: results.every((r) => r.checks.pass), heldOut: !seeds.some((x) => DEV_SEEDS.includes(x)),
    note: 'the checks of each run (see the header of tools/softroam3d.ts); not the Phase A gate, and no bar has been stated for this world',
    results,
  };
}

/** The human-readable line `cube` prints just before its JSON line. */
export function cubeHumanLine(out: Pick<CubeOutput, 'world' | 'backend' | 'seeds' | 'steps' | 'pass' | 'heldOut' | 'results'>): string {
  const failed = out.results.filter((r) => !r.checks.pass).map((r) => r.seed);
  const seen = out.seeds.filter((x) => DEV_SEEDS.includes(x));
  return `${out.world} on the ${out.backend === 'gpu' ? 'GPU' : 'CPU'} twin, ${out.steps} step${out.steps === 1 ? '' : 's'}, seed${out.seeds.length > 1 ? 's' : ''} ${out.seeds.join(', ')}: ` +
    `checks ${out.pass ? 'PASS' : `FAIL (seed${failed.length > 1 ? 's' : ''} ${failed.join(', ')})`} ` +
    '(the step counter, residual 0, live cells, and the state where it was read); the share test is reported, not judged' +
    (out.heldOut ? '' : `; seed${seen.length > 1 ? 's' : ''} ${seen.join(' and ')} seen in tuning`);
}

export interface CubeArgs {
  world: Roam3dWorldId;
  seeds: number[];
  steps: number;
  cadence: number;
  every: number;
  gpu: boolean;
  readback: boolean;
  /** Steps to a command buffer on the GPU twin. */
  perSubmit: number;
}

const CUBE_FLAGS = 'cube takes --world, --seeds, --steps, --cadence, --every, --gpu, --per-submit and --readback only (a world\'s name fixes its config)';

/** The options of `cube` from its arguments (args[0] is the command). Throws on anything it refuses. */
export function parseCubeArgs(args: readonly string[]): CubeArgs {
  const worlds = ROAM3D_WORLDS.map((w) => w.id).join('|');
  let world: Roam3dWorldId | undefined;
  let seeds: number[] = [1];
  let steps = PHASE_A_STEPS, cadence = GATE_CADENCE;
  let every: number | undefined, perSubmit: number | undefined;
  let gpu = false, readback = false;
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) throw new Error(`${CUBE_FLAGS}, not ${a}`);
    const k = a.slice(2);
    if (k === 'gpu') { gpu = true; continue; }
    if (k === 'readback') { readback = true; continue; }
    if (k !== 'world' && k !== 'seeds' && k !== 'steps' && k !== 'cadence' && k !== 'every' && k !== 'per-submit') throw new Error(`${CUBE_FLAGS}, not --${k}`);
    const v = args[++i];
    if (v === undefined) throw new Error(`missing value for --${k}`);
    if (k === 'world') {
      if (!isRoam3dWorldId(v)) throw new Error(`--world takes ${worlds}, not ${v}`);
      world = v;
    } else if (k === 'seeds') seeds = v.split(',').map((x) => wholeArg('seeds', x, 0, 0xffffffff));
    else if (k === 'steps') steps = wholeArg(k, v, 1, 0xffffffff);
    else if (k === 'cadence') cadence = wholeArg(k, v, 1, 0xffffffff);
    else if (k === 'every') every = wholeArg(k, v, 1, 0xffffffff);
    else perSubmit = wholeArg(k, v, 1, 65536);
  }
  if (world === undefined) throw new Error(`cube needs --world ${worlds}`);
  if (new Set(seeds).size !== seeds.length) throw new Error(`--seeds repeats a seed (${seeds.join(',')})`);
  if (every !== undefined && every % cadence !== 0) throw new Error(`--every must be a multiple of --cadence (${cadence}), not ${every}`);
  if (perSubmit !== undefined && !gpu) throw new Error('--per-submit is for --gpu (steps to a command buffer on the device)');
  return { world, seeds, steps, cadence, every: every ?? cubeEveryDefault(cadence), gpu, readback, perSubmit: perSubmit ?? 16 };
}

/**
 * The GPU twin for `cube --gpu`: one device for the whole command, sized for the world, and a fresh `Roam3dGpu` a seed.
 * The WGSL package is imported here and nowhere else, so every other command runs without WebGPU. Every call to the
 * device runs inside a validation error scope that is popped before its result is used, and an uncaptured error or a
 * lost device is kept and thrown at the next call, so a run never reads a census the device did not really compute.
 */
async function openCubeGpu(world: Roam3dWorldId, perSubmit: number): Promise<{ make: CubeBackendFactory; adapter: string; close(): void }> {
  // Read as `navigator.gpu`, in those words: tools/test/bell2.test.ts finds the tools that open a device by them.
  const gpuApi: GPU | undefined = typeof navigator !== 'undefined' ? navigator.gpu : undefined;
  if (!gpuApi) throw new Error('--gpu needs WebGPU, which this runtime does not have: run it with deno');
  const { requestRoam3dDevice, Roam3dGpu } = await import('../packages/softroam3d-gpu/src/index.ts');
  const { adapter, device } = await requestRoam3dDevice(gpuApi, roam3dDims(roam3dWorldPreset(world).config()));
  let failure: string | null = null;
  let closed = false;
  device.addEventListener('uncapturederror', (e) => { failure ??= `WebGPU error: ${(e as GPUUncapturedErrorEvent).error.message}`; });
  void device.lost.then((info) => { if (!closed) failure ??= `the WebGPU device was lost: ${info.message}`; });
  const check = (): void => { if (failure !== null) throw new Error(failure); };
  /** Run one call to the device inside out-of-memory and validation error scopes; throw on any error caught or met before. */
  const scoped = async <T>(what: string, run: () => Promise<T>): Promise<T> => {
    check();
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    let out: T;
    try {
      out = await run();
    } finally {
      let valErr: GPUError | null = null;
      let oomErr: GPUError | null = null;
      try {
        valErr = await device.popErrorScope();
      } catch (e) {
        failure ??= `WebGPU validation scope failed while ${what}: ${e instanceof Error ? e.message : String(e)}`;
      }
      try {
        oomErr = await device.popErrorScope();
      } catch (e) {
        failure ??= `WebGPU out-of-memory scope failed while ${what}: ${e instanceof Error ? e.message : String(e)}`;
      }
      if (oomErr) failure ??= `WebGPU out of memory while ${what}: ${oomErr.message}`;
      if (valErr) failure ??= `WebGPU validation error while ${what}: ${valErr.message}`;
    }
    check();
    return out;
  };
  const info = (adapter as GPUAdapter & { info?: GPUAdapterInfo }).info;
  const make: CubeBackendFactory = async (founded, cfg) => {
    check();
    const gpu = await Roam3dGpu.create(device, cfg);
    let scratch: Roam3dWorld | null = null;
    try {
      await scoped('uploading the founded world', async () => {
        gpu.upload(founded);
        await device.queue.onSubmittedWorkDone();
      });
    } catch (e) {
      gpu.destroy();
      throw e;
    }
    const d = founded.dims;
    return {
      kind: 'gpu',
      advance: (n: number): Promise<void> => scoped(`stepping ${n} steps`, async () => {
        gpu.step(n, perSubmit);
        await device.queue.onSubmittedWorkDone();
      }),
      async census(): Promise<CubeCensus> {
        const c = await scoped('taking the census', () => gpu.census());
        return { step: c.step, cells: c.cells, bodies: c.bodies, largestBody: c.largestBody, offFloor: c.offFloor, residual: c.residual };
      },
      async world(): Promise<Roam3dWorld> {
        const rb = await scoped('reading the state back', () => gpu.readback());
        // One scratch world a seed: `restore` checks the state before its first write and then replaces all of it.
        scratch ??= new Roam3dWorld(cfg);
        scratch.restore({
          size: d.size, height: d.height, cap: d.cap, ...(d.fieldTiles !== 2 ? { fieldTiles: d.fieldTiles } : {}),
          paramsKey: scratch.paramsKey, step: rb.step, nextCid: rb.nextCid, reservoir: rb.reservoir, cells: rb.cells, fields: rb.fields,
        });
        return scratch;
      },
      ccUnconverged: (): null => null,
      destroy: (): void => gpu.destroy(),
    };
  };
  return {
    make,
    adapter: [info?.vendor, info?.architecture, info?.description].filter((x) => typeof x === 'string' && x !== '').join(' ') || 'unknown',
    close: (): void => { closed = true; device.destroy(); },
  };
}

async function cube(args: string[]): Promise<void> {
  let o: CubeArgs;
  try {
    o = parseCubeArgs(args);
  } catch (e) {
    console.error(String(e));
    console.error(USAGE);
    exit(2);
    return;
  }
  let session: Awaited<ReturnType<typeof openCubeGpu>> | null = null;
  let code = 1;
  try {
    if (o.gpu) session = await openCubeGpu(o.world, o.perSubmit);
    const preset = roam3dWorldPreset(o.world);
    const d = roam3dDims(preset.config());
    console.log(`world ${o.world}: ${d.size} x ${d.size} x ${d.height} tiles, cap ${d.cap}, field voxels of ${d.fieldTiles} tiles (${d.fx} x ${d.fy} x ${d.fz}), ` +
      `${preset.founders} founders; ${o.gpu ? `GPU twin (${session!.adapter}), ${o.perSubmit} steps a submit` : 'CPU twin'}; evaluated every ${o.cadence} steps` +
      (o.gpu ? `, the whole state read ${o.readback ? 'at every evaluation' : 'at the last one'}` : ''));
    const out = await runCubeSeeds(
      { world: o.world, seeds: o.seeds, steps: o.steps, cadence: o.cadence, every: o.every, readback: o.readback, adapter: session?.adapter, log: (l) => console.log(l) },
      session ? session.make : cubeCpuBackend,
    );
    console.log(cubeHumanLine(out));
    console.log(JSON.stringify(out));
    code = out.pass ? 0 : 1;
  } catch (e) {
    console.error(`cube: the run could not be made: ${errText(e)}`);
  } finally {
    session?.close();
  }
  exit(code);
}

function main(): void {
  const args = argv();
  if (args[0] === 'phase-a') { phaseA(args); return; }
  if (args[0] === 'cube') { void cube(args); return; }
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
