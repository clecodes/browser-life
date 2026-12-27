/** Exploratory competitions of the first two-sided controllers on the two surviving feedback lines.
 * Pass the long-run directory, then optionally 1 or 2 to run just one lineage.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { contest, recover } from './steering-contest.ts';
import type { RecordRun } from './steering.ts';

const [dir, only] = Deno.args;
if (!dir || (only && !['1', '2'].includes(only))) throw Error('give directory and optionally 1 or 2');
for (const line of [1, 2]) {
  if (only && line !== +only) continue;
  const load = (arm: string): RecordRun => JSON.parse(readFileSync(`${dir}/s${line}-${arm}.json`, 'utf8'));
  const run = load('trace');
  const id = line === 1 ? 2412 : 1820;
  const rare = recover(run, id);
  const loop = line === 1 ? 12 : 1;
  const parent = recover(run, run.births[id].parent);
  const left = line === 1 ? 13 : 3;
  if (rare[loop] !== 63 || rare.some((x, i) => i === left ? x === 0 || parent[i] !== 0 : x !== parent[i])) throw Error('wrong lineage');
  const short = rare.slice();
  short[loop] = 0;
  const original = recover(load('original'), line === 1 ? 2240 : 1509);
  for (const [label, resident] of Object.entries({ parent, short, original })) {
    const results = [];
    for (const seed of [1, 2]) for (let offset = 0; offset < 10; offset++) {
      results.push(contest(seed, rare, resident, offset, 4000));
    }
    console.log(id, label, results.map(r => Math.round(100 * r.count / r.total)).join(' '));
    writeFileSync(`${dir}/contest-${id}-${label}.json`, JSON.stringify({ id, label, rare, resident, results }));
  }
}
