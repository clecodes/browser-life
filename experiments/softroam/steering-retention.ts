/** Run one retention comparison from the lab settings, or a single arm for parallel local runs.
 * deno run -A --no-lock experiments/softroam/steering-retention.ts OUT [SEED WEAR RATE] */
import { mkdirSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { explore } from './steering.ts';

export const seeds = [1, 2], risks = [2000, 8000, 0], rates = [0.3, 0.6, 0.9];
export const name = (seed: number, wear: number, mutation: number) => `s${seed}-w${wear}-m${mutation}`;

if (import.meta.main) {
  const [dir, ...filter] = argv.slice(2);
  if (!dir || (filter.length && (filter.length !== 3 || !seeds.includes(+filter[0]) ||
    !risks.includes(+filter[1]) || !rates.includes(+filter[2])))) throw Error('give OUT [SEED WEAR RATE]');
  mkdirSync(dir, { recursive: true });
  for (const seed of seeds) for (const wear of risks) for (const rate of rates) {
    if (filter.length && (+filter[0] !== seed || +filter[1] !== wear || +filter[2] !== rate)) continue;
    const deaths: [number, number, number][] = [];
    const run = explore(seed, 48, rate, 96000, true, w => {
      for (const { cid, store } of w.events.deaths) deaths.push([cid, w.step, store]);
    }, false, wear);
    const file = name(seed, wear, rate);
    if (run.residual || run.births.length - 1 - deaths.length !== run.samples.at(-1)!.live.length ||
       (!wear && deaths.some(d => d[2] >= 15))) throw Error('invalid tank');
    writeFileSync(`${dir}/${file}.json`, JSON.stringify({ ...run, deaths }), { flag: 'wx' });
    console.log(file, run.births.length - 31, 'births', deaths.filter(d => d[2] >= 15).length, 'wore out', run.digest);
  }
}
