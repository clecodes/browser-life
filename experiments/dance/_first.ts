/**
 * A quick first check, for this Mac: a founder meadow for a short while, with the time it took.
 *
 *   deno run -A --no-lock experiments/dance/_first.ts [seed] [steps] [settings as JSON]
 */
import { DanceWorld } from '../../apps/lab/src/dance/kernel.ts';
import { apart, Figures, lookAt, width } from '../../apps/lab/src/dance/measure.ts';

const seed = Number(Deno.args[0] ?? 5), steps = Number(Deno.args[1] ?? 100_000);
const w = new DanceWorld({ ...JSON.parse(Deno.args[2] ?? '{}'), seed });
const figs = new Figures(w.cfg);
console.log(`founder circle is ${width(figs.founder()).toFixed(1)} squares wide`);
const copy: number[] = [], other: number[] = [];
w.onLearned = (p, t) => {
  if (w.flyers[t]!.mode !== 2) return;
  const f = figs.of(w.flyers[p]!.dance);
  copy.push(apart(f, figs.of(w.flyers[t]!.dance)));
  const o = (t + 1 + ((p * 7) % (w.n - 1))) % w.n;
  if (w.flyers[o]!.mode === 2 && o !== p) other.push(apart(f, figs.of(w.flyers[o]!.dance)));
};
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const t0 = performance.now();
let before = null;
for (let k = 1; k <= 5; k++) {
  while (w.step < (steps * k) / 5) w.stepOnce();
  const s = w.census();
  if (s.residual) throw new Error('glow lost');
  const { look, figures } = lookAt(w, figs, before);
  before = figures;
  console.log(JSON.stringify({ ...look, learned: s.learned, restarts: s.restarts, copy: +mean(copy).toFixed(2), other: +mean(other).toFixed(2) }));
  copy.length = 0; other.length = 0;
}
console.log(`${((performance.now() - t0) / 1000).toFixed(1)} s for ${steps} steps; digest ${w.digest()}`);
