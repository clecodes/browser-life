/** Rebuild the Roam history viewer's snapshots. Run with node experiments/roam/record-history.ts.
 * Seed 2, c3t02, from docs/hill-climb-rung4-stop-2026-12-23.md. No changes to the simulation.
 */
import { writeFileSync } from 'node:fs';
import { foundRoam } from '../../apps/lab/src/roam/view.ts';

const world = foundRoam({
  seed: 2, start: 'grown-blocks', drain: 2, planMut: 0.2,
  overrides: {
    leakSide: 0.0078125, leakCell: 0.001953125, moveCost: 0.03125, patchRadius: 3,
    patchFood: 4000, patchEvery: 20, maxBody: 32, ahead: true, openBite: 0.5,
  },
});
const frames: number[][][] = [];
const plans: Record<number, number[]> = {};
const labels = new Int32Array(world.n);
const interval = 2500;
for (;;) {
  if (world.census().residual !== 0) throw new Error('Matter imbalance');
  const bodies: number[][] = world.bodySizes(labels).map(() => []);
  for (let i = 0; i < world.n; i++) {
    if (!world.alive[i]) continue;
    const body = bodies[labels[i] - 1];
    if (!body.length) body.push(world.pid[i]);
    if (body[0] !== world.pid[i]) throw new Error('Mixed plan body');
    body.push(i);
    // Include extinct intermediates. A plan is copied during step t and visible at t + 1.
    for (let id = world.pid[i]; id && !plans[id]; id = world.planParent[id]) {
      const parent = world.planParent[id];
      plans[id] = [parent, parent ? world.planBorn[id] + 1 : 0, ...world.plans[id]];
    }
  }
  frames.push(bodies);
  if (world.step % 25000 === 0) console.log(world.step, bodies.length, world.plans.length - 1);
  if (world.step === 300000) break;
  world.advance(interval);
}
const end = world.census();
if (end.cells !== 992 || end.bodies !== 185 || world.plans.length - 1 !== 10694) throw new Error('Seed 2 changed');
writeFileSync(new URL('../../apps/lab/src/roam/seed2.json', import.meta.url),
  JSON.stringify({ size: world.size, interval, frames, plans }) + '\n');
