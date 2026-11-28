/**
 * Soft Roam 3D, Phase A gate (docs/softroam-2026-11-25/PLAN-3D-WEBGPU.md section 4): run the CPU reference twin on one
 * seed and judge whether the water column stays inhabited off the floor.
 *
 *   deno run -A --no-lock tools/softroam3d.ts gate --seed 1 --steps 12000 [--every 1000]
 *       [--founders neutral|floor] [--buoyancy on|off] [--thrust on|off] [--key value ...]
 *
 * The gate evaluates the world at step 0 and every 100 steps (and at the last step), whatever `--every` is; `--every`
 * only sets how often a census line is printed. The bar, all of it required:
 * - live cells > 0 at every evaluation;
 * - residual exactly 0 at every evaluation (and no unconverged body labelling);
 * - the share of live cells with y > 2 tiles is at least 0.30 at the last step, and its mean over the evaluations in the
 *   second half of the run (step > steps / 2) is at least 0.30.
 * The last line is one JSON object with the numbers and `verdict: { pass, reasons }`. The exit code is 1 when the gate
 * ran to the end and failed, 2 on bad arguments.
 *
 * Controls (for a matched comparison; each absent is the default path):
 * - `--founders floor`: founders start half a tile above the floor whatever their lift (default: at their neutral height).
 * - `--buoyancy off`: `lift: 0`, so no restoring force. The neutral height is still computed and the swim cost (thrust
 *   away from it) still charged. There is no gravity term, so a cell without buoyancy does not sink of itself.
 * - `--thrust off`: `thrust: false`, so no cell ever thrusts (no drive, chase or sealed push) and no move or swim cost is
 *   charged; contacts no longer project anything, as no body pushes.
 * Extra `--key value` pairs override keys of the default config (numbers, or true/false).
 */

import { defaultRoam3dConfig, foundRoam3d, type Roam3dConfig, type Roam3dWorld } from '../packages/softroam3d-ref/src/index.ts';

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
  stepsPerSecond: number;
  verdict: { pass: boolean; reasons: string[] };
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
  const line = (): void => {
    const c = w.census();
    const b = bodySizes(w);
    log(`step ${c.step} cells ${c.cells} bodies ${c.bodies} largest ${c.largest} in2 ${(c.cells ? b.in2 / c.cells : 0).toFixed(3)} ` +
      `in3 ${(c.cells ? b.in3 / c.cells : 0).toFixed(3)} offFloor ${c.offFloorShare.toFixed(3)} meanY ${c.meanY.toFixed(1)} ` +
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
  return {
    seed: o.seed, steps: o.steps, place, overrides, evaluations,
    cells: c.cells, bodies: c.bodies, largestBody: b.largest, meanBodySize: c.bodies ? c.cells / c.bodies : 0,
    shareInBodies2: c.cells ? b.in2 / c.cells : 0, shareInBodies3: c.cells ? b.in3 / c.cells : 0,
    step0Share, finalShare: c.offFloorShare, minShare: evaluations ? minShare : c.offFloorShare, secondHalfMeanShare,
    residual, minCells: Number.isFinite(minCells) ? minCells : c.cells, ccUnconverged: c.ccUnconverged,
    stepsPerSecond: o.steps / secs,
    verdict: { pass: reasons.length === 0, reasons },
  };
}

const USAGE = 'usage: deno run -A --no-lock tools/softroam3d.ts gate --seed N --steps 12000 [--every 1000] ' +
  '[--founders neutral|floor] [--buoyancy on|off] [--thrust on|off] [--key value ...]';

function onOff(k: string, v: string): boolean {
  if (v !== 'on' && v !== 'off') throw new Error(`--${k} takes on or off, not ${v}`);
  return v === 'on';
}

function main(): void {
  const args = argv();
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
        const n = Number(v);
        if (!Number.isSafeInteger(n) || n < (k === 'seed' ? 0 : 1)) throw new Error(`--${k} takes a whole number, not ${v}`);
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
  exit(r.verdict.pass ? 0 : 1);
}

if ((import.meta as { main?: boolean }).main) main();
