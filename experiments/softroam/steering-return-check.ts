/** Exploratory readout after watching the development worlds. No extra evolutionary runs. */
import { readFileSync } from 'node:fs';
import { carried } from './steering-memory.ts';
import { recover, type contest } from './steering-contest.ts';
import type { RecordRun } from './steering.ts';

const [dir] = Deno.args;
const read = (name: string) => JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf8'));
for (const seed of [1, 2]) for (const arm of ['original', 'trace']) {
  const run: RecordRun = read(`s${seed}-${arm}`);
  if (run.residual || run.steps !== 96000 || run.seed !== seed || run.turn !== 48 ||
    run.mutation !== 0.3 || !!run.trace !== (arm === 'trace')) throw Error('wrong tank');
  const id = seed === 1 ? 2412 : 1820;
  const family = new Set([id]);
  run.births.forEach((b, i) => { if (family.has(b.parent)) family.add(i); });
  for (const { step, live } of run.samples) if (step % 24000 === 0) {
    const passing = live.filter(c => carried(recover(run, c)));
    console.log(arm, seed, step, passing.length, '/', live.length, run.trace ? 'in family ' + live.filter(n => family.has(n)).length : '');
  }
  if (!run.trace) continue;
  const rare = recover(run, id);
  for (const label of ['parent', 'short', 'original']) {
    const row = read(`contest-${id}-${label}`);
    const results: ReturnType<typeof contest>[] = row.results;
    const expected = label === 'parent' ? recover(run, run.births[id].parent) :
      label === 'short' ? rare.slice() : recover(read(`s${seed}-original`), seed === 1 ? 2240 : 1509);
    if (label === 'short') expected[seed === 1 ? 12 : 1] = 0;
    if (row.id !== id || row.label !== label || row.rare.join() !== rare.join() || row.resident.join() !== expected.join() ||
      results.length !== 20 || results.some((r, i) => r.residual || !r.total || r.steps !== 4000 ||
        r.seed !== 1 + Math.floor(i / 10) || r.offset !== i % 10)) throw Error('invalid contest');
    const shares = results.map(r => r.count / r.total).sort((a, b) => a - b);
    console.log(id, label, shares.filter(p => p > 0.1).length, 'of 20, median %', (50 * (shares[9] + shares[10])).toFixed(1));
  }
}
