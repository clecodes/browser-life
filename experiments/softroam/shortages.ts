/**
 * What the cells of a kept dish live on, and how many kinds of worker that makes: a probe for climb 4, scores nothing.
 *   deno run -A --no-lock experiments/softroam/shortages.ts --from kept.bin [--steps 2000] [--ov JSON]
 * income: what came into cells from outside them over those steps, from the kernel's running totals (ground is `fedIncome`, dead cells' matter eaten off the floor included).
 * Digestion, leak and share only move matter between a host and its guests, so they stand apart, as a share of that income.
 * kinds: every live cell at the end by main job ("even" when the top two tie) and by where it sits: free (an outer cell alone in its body), joined (an outer cell in a
 * body of two or more) or inside (a guest). A star marks 5% or more; "even" counts as a kind like the others.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { mainJob } from '../../apps/lab/src/softroam/inner.ts';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';

const INCOME = ['fedIncome', 'lightIncome', 'recovered'] as const;
const MOVED = ['digested', 'leaked', 'shared'] as const;
const JOBS = ['feed', 'light', 'recover', 'swim', 'even'];
const PLACES = ['free', 'joined', 'inside'];
/** The least share that counts. */
const SHARE = 0.05;

if (import.meta.main) {
  const a: Record<string, string> = {};
  for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
  const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), JSON.parse(a.ov ?? '{}'));
  if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
  const steps = Number(a.steps ?? 2000);
  if (!(Number.isInteger(steps) && steps > 0)) throw new Error(`Invalid steps: ${a.steps}`);
  const from = w.step;
  const totals = (): number[] => [...INCOME, ...MOVED].map((k) => w[k]);
  const before = totals();
  for (let i = 0; i < steps; i++) w.stepOnce();
  const [ground, light, recovered, digested, leaked, shared] = totals().map((x, i) => x - before[i]);
  const income = ground + light + recovered;

  const kinds = JOBS.map(() => PLACES.map(() => 0));
  let cells = 0;
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    cells++;
    const m = mainJob(w, c);
    kinds[m < 0 ? 4 : m][w.hostOf[c] >= 0 ? 2 : w.bodySize[w.body[c]] > 1 ? 1 : 0]++;
  }
  const p = (x: number, y: number): string => `${((100 * x) / Math.max(1, y)).toFixed(1)}%`;
  const big = (x: number, y: number): boolean => y > 0 && x / y >= SHARE;
  const many = (l: number[], y: number): number => l.filter((x) => big(x, y)).length;
  const cell = (x: number): string => `${x} ${p(x, cells)}${big(x, cells) ? '*' : ''}`.padEnd(15);
  const byJob = kinds.map((l) => l.reduce((s, x) => s + x, 0));
  const out = [
    `${a.from.split('/').at(-1)} seed ${w.cfg.seed} ${a.ov ?? ''} steps ${from} to ${w.step}, ${cells} cells`,
    `  income ${income}: ground ${ground} ${p(ground, income)} | light ${light} ${p(light, income)} | recovered ${recovered} ${p(recovered, income)}`,
    `    moved between host and guest, % of income: digestion ${digested} ${p(digested, income)} | leak ${leaked} ${p(leaked, income)} | share ${shared} ${p(shared, income)}`,
    `  kinds   ${[...PLACES, 'all'].map((s) => s.padEnd(15)).join('')}`.trimEnd(),
    ...JOBS.map((s, j) => `  ${s.padEnd(8)}${[...kinds[j], byJob[j]].map(cell).join('')}`.trimEnd()),
    `  income lines at 5% or more: ${many([ground, light, recovered], income)} | kinds at 5% or more: ${many(kinds.flat(), cells)} | by main job only: ${many(byJob, cells)}`,
    `  residual ${w.census().residual}`,
  ];
  console.log(out.join('\n'));
}
