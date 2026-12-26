/**
 * One digest a line over every step of a `forms` world and of what the ledger is told each step (`meals`): the check that a new key left a world and its arms alone when absent (climb 5).
 * Run it from two trees and compare. deno run -A --no-lock experiments/softroam/forms-digest.ts [steps] [world]
 */
import { createHash } from 'node:crypto';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import * as worlds from '../../apps/lab/src/softroam/inner.ts';
const base = worlds[(Deno.args[1] ?? 'FORMS_WORLD') as 'FORMS_WORLD'];
const steps = Number(Deno.args[0] ?? 3000);
for (const [arm, ov] of Object.entries({ world: {}, armRecipe: { armRecipe: true }, armNoTrade: { armNoTrade: true }, armNoFlow: { armNoFlow: true }, armReach: { armReach: true } } as const)) for (const seed of [1, 2, 3, 4]) {
  const w = foundSoftRoam({ seed, start: 'inner', overrides: { ...base, ...ov } });
  w.watching = true;
  const h = createHash('sha1');
  while (w.step < steps) { w.stepOnce(); h.update(`${w.digest()} ${w.meals.join(',')};`); }
  console.log(arm, 'seed', seed, 'steps', steps, 'residual', w.census().residual, h.digest('hex'));
}
