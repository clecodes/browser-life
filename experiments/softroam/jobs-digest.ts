/** Digests of a `jobs` world after so many steps: the check that a new key left it alone when absent (climb 5). deno run -A --no-lock experiments/softroam/jobs-digest.ts [steps] */
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { BODIES_WORLD, COPY_WORLD, MIXED_WORLD } from '../../apps/lab/src/softroam/inner.ts';
const steps = Number(Deno.args[0] ?? 2500);
for (const [name, ov] of Object.entries({ BODIES_WORLD, MIXED_WORLD, COPY_WORLD })) for (const seed of [1, 2, 3, 4]) {
  const w = foundSoftRoam({ seed, start: 'inner', overrides: ov });
  const marks: number[] = [];
  while (w.step < steps) { w.stepOnce(); if (w.step % (steps / 5) === 0) marks.push(w.digest()); }
  console.log(name, 'seed', seed, 'steps', steps, 'residual', w.census().residual, 'digests', marks.join(' '));
}
