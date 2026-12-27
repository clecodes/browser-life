/**
 * Seen-run checks after looking at the tracks, not a selection criterion.
 * deno run -A --no-lock experiments/softroam/steering-check.ts runs/softroam/turn
 */
import { readFileSync } from 'node:fs';
import { softPulseStill } from '../../apps/lab/src/softroam/kernel.ts';
import { responds } from './steering-swim.ts';
import { contest, recover } from './steering-contest.ts';
import type { RecordRun } from './steering.ts';

const [dir] = Deno.args;
const read = (name: string) => JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf8'));
if (responds(softPulseStill(), 48)) throw Error('unexpected founder response');

for (const mutation of [0.1, 0.3, 0.6]) for (const turn of [0, 48]) for (const seed of [1, 2]) {
  const run: RecordRun = read(`s${seed}-turn${turn}-m${mutation}`);
  if (run.seed !== seed || run.turn !== turn || run.mutation !== mutation || run.residual || run.steps !== 24000) throw Error('wrong history');
  const live = run.samples.at(-1)!.live;
  const responsive = live.filter(id => responds(recover(run, id), turn));
  console.log('mutation, turn, seed, response, alive, digest', mutation, turn, seed, responsive.length, live.length, run.digest);
  if (turn && mutation === 0.3) {
    for (const ancestor of seed === 1 ? [469, 593, 2240] : [918, 1509, 1528]) {
      const family = new Set([ancestor]);
      run.births.forEach((b, i) => { if (family.has(b.parent)) family.add(i); });
      console.log('ancestor, born, family alive, responsive', ancestor, run.births[ancestor].step,
        live.filter(id => family.has(id)).length, responsive.filter(id => family.has(id)).length);
    }
  }
}

type Result = ReturnType<typeof contest>;
const neutral: Result[] = read('contest-neutral').results;
for (const key of ['first_v_founder', 'right_v_parent', 'last_v_parent', 'left_v_founder', 'both_v_parent', 'both_v_founder', 'both_v_mirror', 'turn_off', 'neutral']) {
  const results: Result[] = read('contest-' + key).results;
  if (results.length !== 20 || results.some((r, i) => r.residual || r.steps !== 4000 || r.offset !== i % 10 || r.seed !== 1 + Math.floor(i / 10))) throw Error('incomplete contest');
  if (key === 'turn_off' && results.some((r, i) => r.total !== neutral[i].total || r.count !== neutral[i].count)) throw Error('turn off differs from neutral');
  for (const seed of [1, 2]) {
    const shares = results.filter(r => r.seed === seed).map(r => r.count / r.total).sort((a, b) => a - b);
    console.log('contest, seed, gained, median %', key, seed, shares.filter(x => x > 0.1).length, (50 * (shares[4] + shares[5])).toFixed(1));
  }
}
