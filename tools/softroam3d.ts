/**
 * Soft Roam 3D, Phase A gate (docs/softroam-2026-11-25/PLAN-3D-WEBGPU.md section 4): run the CPU reference twin on one
 * seed and report whether the water column stays inhabited.
 *
 *   deno run -A --no-lock tools/softroam3d.ts gate --seed 1 --steps 12000 [--every 1000] [--key value ...]
 *
 * Extra `--key value` pairs override keys of the default config (numbers, or true/false). Prints one census line every
 * `--every` steps and a final JSON line: live cells, bodies, the share of live cells more than two tiles off the floor
 * (final, min and mean over the census lines), residual (must be 0) and steps per second. The bar is a share of at least
 * 0.30 over a 12,000-step year with residual 0 and no alarm (ccUnconverged 0).
 */

import { defaultRoam3dConfig, foundRoam3d, type Roam3dConfig } from '../packages/softroam3d-ref/src/index.ts';

declare const Deno: { args: string[] } | undefined;
declare const process: { argv: string[] } | undefined;

function argv(): string[] {
  if (typeof Deno !== 'undefined') return Deno.args;
  if (typeof process !== 'undefined') return process.argv.slice(2);
  return [];
}

export interface GateResult {
  seed: number;
  steps: number;
  cells: number;
  bodies: number;
  offFloorShare: number;
  offFloorMin: number;
  offFloorMean: number;
  residual: number;
  ccUnconverged: number;
  stepsPerSecond: number;
}

/** Run the gate; `log` receives each census line. */
export function runGate(seed: number, steps: number, every: number, overrides: Partial<Roam3dConfig> = {}, log: (line: string) => void = () => {}): GateResult {
  const w = foundRoam3d({ ...defaultRoam3dConfig(), ...overrides, seed });
  const t0 = performance.now();
  let min = 1;
  let sum = 0;
  let lines = 0;
  let worstResidual = 0;
  for (let i = 0; i < steps; i++) {
    w.stepOnce();
    if (w.step % every === 0 || i === steps - 1) {
      const c = w.census();
      if (c.residual !== 0) worstResidual = c.residual;
      if (c.offFloorShare < min) min = c.offFloorShare;
      sum += c.offFloorShare;
      lines++;
      log(`step ${c.step} cells ${c.cells} bodies ${c.bodies} largest ${c.largest} offFloor ${c.offFloorShare.toFixed(3)} meanY ${c.meanY.toFixed(1)} ` +
        `water ${c.waterFood} floor ${c.floorFood} held ${c.held} reservoir ${c.reservoir} residual ${c.residual} ` +
        `lift ${c.lift.toFixed(0)} chase ${c.chase.toFixed(0)} drive ${c.drive.toFixed(0)} turn ${c.turn.toFixed(0)} ` +
        `divisions ${c.divisions} releases ${c.releases} deaths ${c.deaths} cc ${c.ccRounds}/${c.ccUnconverged}`);
    }
  }
  const secs = (performance.now() - t0) / 1000;
  const c = w.census();
  return {
    seed, steps, cells: c.cells, bodies: c.bodies, offFloorShare: c.offFloorShare, offFloorMin: lines ? min : c.offFloorShare,
    offFloorMean: lines ? sum / lines : c.offFloorShare, residual: worstResidual !== 0 ? worstResidual : c.residual,
    ccUnconverged: c.ccUnconverged, stepsPerSecond: steps / secs,
  };
}

function main(): void {
  const args = argv();
  if (args[0] !== 'gate') {
    console.log('usage: deno run -A --no-lock tools/softroam3d.ts gate --seed N --steps 12000 [--every 1000] [--key value ...]');
    return;
  }
  let seed = 1;
  let steps = 12000;
  let every = 1000;
  const overrides: Record<string, number | boolean> = {};
  for (let i = 1; i < args.length; i += 2) {
    const k = args[i].replace(/^--/, '');
    const v = args[i + 1];
    if (v === undefined) throw new Error(`missing value for ${k}`);
    if (k === 'seed') seed = Number(v);
    else if (k === 'steps') steps = Number(v);
    else if (k === 'every') every = Number(v);
    else overrides[k] = v === 'true' ? true : v === 'false' ? false : Number(v);
  }
  const r = runGate(seed, steps, every, overrides as Partial<Roam3dConfig>, (l) => console.log(l));
  console.log(JSON.stringify(r));
}

if ((import.meta as { main?: boolean }).main) main();
