/**
 * A probe for the eukaryote climb, scores nothing: runs an evolved `inner` world to --from, then switches job and trait mutation off and runs on, to
 * see whether the two kinds of guest last without copy errors remaking them. --keep on leaves mutation on, for comparison. One line every --report steps.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-nomut.ts --seed 1 --from 120000 --steps 30000 --report 5000 [--keep on]
 */
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { innerCensus } from '../../apps/lab/src/softroam/inner.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const seed = Number(a.seed ?? 1);
if (!(seed >= 1 && seed <= 4)) throw new Error('only seeds 1 to 4');
const w = foundSoftRoam({ seed, start: 'inner' });
while (w.step < Number(a.from ?? 120000)) w.stepOnce();
if (a.keep !== 'on') Object.assign(w, { jobMutQ16: 0, traitMutQ16: 0 });
const end = w.step + Number(a.steps ?? 30000);
const report = Number(a.report ?? 5000);
if (!(report >= 1 && Number(a.steps ?? 30000) % report === 0)) throw new Error('--steps must be a multiple of --report');
for (;;) {
  const c = innerCensus(w);
  const pc = (n: number) => `${((100 * n) / (c.outer || 1)).toFixed(1)}%`;
  console.log(`seed ${seed} mutation ${a.keep === 'on' ? 'on ' : 'off'} step ${w.step} cells ${c.cells} outer ${c.outer} inherited ${pc(c.inherited)} divided ${pc(c.divided)} two kinds ${pc(c.twoKinds)} residual ${w.census().residual}`);
  if (w.step >= end) break;
  for (let i = 0; i < report; i++) w.stepOnce();
}
