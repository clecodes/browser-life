/** Explore the change in the size of scheduled food patches. Never call this CLI on fresh seeds. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { patchRadiusAt } from '../../apps/lab/src/softroam/kernel.ts';
import { type FoodPattern, foodPatterns } from '../../apps/lab/src/softroam/steering.ts';
import { explore } from './steering.ts';

export const patterns = Object.keys(foodPatterns) as FoodPattern[];
export const rates = [0.3, 0.6];
export const seeds = [1, 2];
export const key = (s: number, m: number, p: FoodPattern) => `s${s}-m${m}-${p}`;
export const jobs = rates.flatMap((rate) =>
  patterns.flatMap((pattern) => seeds.map((seed) => ({ seed, rate, pattern })))
);

export function runTank({ seed, rate, pattern }: typeof jobs[number]) {
  const deaths: [number, number, number][] = [];
  const drops: [number, number, number, number][] = [];
  let initial = 0;
  const history = explore(
    seed,
    48,
    rate,
    96000,
    true,
    (w) => {
      if (!w.step) initial = w.digest();
      for (const d of w.events.deaths) deaths.push([d.cid, w.step, d.store]);
      for (const { x, y } of w.events.patches) {
        const t = w.step - 1;
        if (t <= 0 || t % 40) throw Error('off-schedule patch');
        drops.push([t, w.cfg.patchCycle ? patchRadiusAt(w.cfg.patchCycle, t) : w.cfg.patchRadius, x, y]);
      }
    },
    false,
    2000,
    pattern,
  );
  if (
    history.residual ||
    (pattern === 'original' &&
      history.digest !== (rate === .3 ? [0, 1641374303, 1926422700] : [0, 1072917159, 2265233828])[seed])
  ) throw Error('changed baseline or matter');
  return { ...history, initial, deaths, drops };
}
export type Tank = ReturnType<typeof runTank>;
if (import.meta.main) {
  const [dir, task] = argv.slice(2);
  if (!dir || (task && !jobs.some((j) => key(j.seed, j.rate, j.pattern) === task))) throw Error('give OUT [tank]');
  mkdirSync(dir, { recursive: true });
  for (const job of jobs) {
    const name = key(job.seed, job.rate, job.pattern);
    if (task && task !== name) continue;
    const r = runTank(job);
    writeFileSync(dir + '/' + name + '.json', JSON.stringify(r), { flag: 'wx' });
    console.log(
      name,
      r.births.length - 31,
      'births',
      r.drops.length,
      'funded',
      r.samples.at(-1)!.live.length,
      'alive',
      r.digest,
    );
  }
}
