/**
 * Lawfield, first watches (docs/builder-game-brainstorm-2026-12-26.md): one tank, two laws. Part of the tank is a refuge
 * (`Roam3dWorld.refuge`, a CPU-only host mask): a cell standing there cannot be taken from by touch or seen by sight.
 *
 *   deno run -A --no-lock experiments/softroam/lawfield.ts engulf <seed> [steps=12000] [report=1000]
 *   deno run -A --no-lock experiments/softroam/lawfield.ts hunt <panel seed>          > runs/.../<seed>-refuge.json
 *
 * engulf: the /jars/ rich jar (page defaults: engulf, sheltered wear, eight feeding grounds) with the left half a refuge
 *   from step 0, against the same seed with no refuge. Rows: each half of both tanks. Look for different body forms
 *   (family, mean size) holding the two sides of the refuge's edge, where the control's halves look alike.
 * hunt: the hunter panel's full arm (experiments/softroam/super3d-panel.ts) on one of its six seeds, with the left third
 *   a refuge from step 0. Writes the panel's census rows as JSON, scored by `score` in super3d-report.ts against the
 *   recorded 0 of 6 seeds with repeated swings.
 */

import { foundRoam3d, roam3dWorldPreset, type Roam3dWorld } from '@bl/softroam3d-ref';
import { jarConfig } from '../../apps/lab/src/jars/setup.ts';
import { fmtFamilies, fmtHalf, halves } from './halves.ts';
import { census, config, every, seeds, steps as panelSteps } from './super3d-panel.ts';
import { score } from './super3d-report.ts';

/** A refuge over every field voxel with vx < fx * num / den (all depths, front to back). */
export function refugeMask(w: Roam3dWorld, num: number, den: number): Uint8Array {
  const d = w.dims;
  const m = new Uint8Array(d.fieldCount);
  const cut = Math.floor((d.fx * num) / den);
  for (let vy = 0; vy < d.fy; vy++) for (let vz = 0; vz < d.fz; vz++) for (let vx = 0; vx < cut; vx++) m[(vy * d.fz + vz) * d.fx + vx] = 1;
  return m;
}

const [mode, seedArg, stepsArg, reportArg] = Deno.args;
const seed = Number(seedArg);
const founders = roam3dWorldPreset('tank').founders;

if (mode === 'engulf') {
  const steps = Number(stepsArg ?? 12000), report = Number(reportArg ?? 1000);
  const cfg = jarConfig('rich', seed);
  const R = foundRoam3d(cfg, { founders });
  const C = foundRoam3d(cfg, { founders });
  R.refuge = refugeMask(R, 1, 2);
  const span = R.dims.spanXZ;
  console.log(`lawfield engulf seed ${seed}: left half a refuge from step 0; control has none`);
  console.log('step\trefuge tank: left (refuge)\tright (open)\tcontrol: left\tright\tdrained R/C');
  const t0 = performance.now();
  let bornR = 0, bornC = 0;
  for (let t = report; t <= steps; t += report) {
    R.advance(report);
    C.advance(report);
    for (const [w, n] of [[R, 'refuge'], [C, 'control']] as const) if (w.residual() !== 0) throw new Error(`${n} residual at ${w.step}`);
    const [rl, rr] = halves(R.snapshot(), span, bornR);
    const [cl, cr] = halves(C.snapshot(), span, bornC);
    bornR = R.nextCid - 1; bornC = C.nextCid - 1;
    console.log([R.step, fmtHalf(rl), fmtHalf(rr), fmtHalf(cl), fmtHalf(cr), `${R.drained}/${C.drained}`].join('\t'));
    console.log(`\t  families: refuge ${fmtFamilies(rl)} | open ${fmtFamilies(rr)} | control L ${fmtFamilies(cl)} | control R ${fmtFamilies(cr)}`);
  }
  console.log(`digests: refuge ${R.digest()} control ${C.digest()}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
} else if (mode === 'hunt') {
  if (!seeds.includes(seed)) throw new Error(`expected a panel seed: ${seeds.join(', ')}`);
  const cfg = config(seed, 'full');
  const w = foundRoam3d(cfg, { founders });
  w.refuge = refugeMask(w, 1, 3);
  const rows = [census(w)];
  const span = w.dims.spanXZ;
  const sides: { step: number; refuge: string; open: string }[] = [];
  while (w.step < panelSteps) {
    w.advance(every);
    rows.push(census(w));
    if (w.step % 2000 === 0) {
      const [l, r] = halves(w.snapshot(), span, 0, 1 / 3);
      sides.push({ step: w.step, refuge: fmtHalf(l), open: fmtHalf(r) });
      console.error(seed, 'refuge', w.step, `g ${rows.at(-1)!.g} h ${rows.at(-1)!.h}`);
    }
  }
  const s = score({ g: rows.map((r) => r.g), h: rows.map((r) => r.h) });
  console.log(JSON.stringify({ seed, arm: 'full+refuge third', cfg, founders, refuge: '1/3', score: s, sides, rows, digest: w.digest() }));
} else throw new Error('usage: lawfield.ts engulf|hunt <seed> ...');
