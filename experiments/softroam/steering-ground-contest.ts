/** Selected controllers from the ground exploration. No mutation. Each comparison uses both development seeds. */
import { readFileSync, writeFileSync } from 'node:fs';
import { contest, recover } from './steering-contest.ts';
import { cycle } from './steering-gait.ts';
import type { RecordRun } from './steering.ts';

const [dir, only] = Deno.args;
const load = (rate: number): RecordRun => JSON.parse(readFileSync(`${dir}/s2-ground-m${rate}.json`, 'utf8'));
const fast = load(0.6), slow = load(0.3);
if (fast.digest !== 3118857240 || slow.digest !== 4057273383) throw Error('wrong development worlds');
const gait = recover(fast, 6443), parent = recover(fast, fast.births[6443].parent);
const brake = recover(slow, 18156);
const full = (net: number[]) => net.map((v, i) => i >= 20 && i < 30 ? (i === 20 ? 64 : 0) : v);
// Uncouple A from turning. Keep both feelers, ground and the rest of the circuit intact.
// Weight -3 produces -1 after truncating twice. Keep that run as well as the corrected -2.
const unplug = (bias: number) => gait.map((v, i) => i === 31 ? 0 : i === 30 ? bias : v);
const parentCut = parent.map((v, i) => i === 31 ? 0 : v);
const step = (id: number): [number[], number[]] => [recover(fast, id), recover(fast, fast.births[id].parent)];
const pairs: Record<string, [number[], number[]]> = {
  parent: [gait, parent], full: [full(gait), full(parent)], unplugged: [gait, unplug(0)],
  bias: [gait, unplug(-3)], neutral: [parent, parent],
  brake: [brake, brake.map((v, i) => i === 25 ? 0 : v)],
  increment: [brake, recover(slow, slow.births[18156].parent)],
  // 230/256 is the nearest constant throttle to 18156 over the 36-step isolated meal.
  constant: [brake, full(brake).map((v, i) => i === 20 ? 51 : v)],
  first: step(3755), stronger: step(12062), later: step(14297),
  two: [gait, parent], bothCut: [unplug(0), parentCut], cutNeutral: [parentCut, parentCut],
  matched: [gait, unplug(-4)],
};
for (const [tag, left] of [['bias', 1], ['matched', 2]] as const) {
  const lap = cycle(pairs[tag][1]);
  if (!lap || lap.left !== left * lap.period || lap.right !== 0) throw Error('wrong steady turn');
}
if (only && !Object.hasOwn(pairs, only)) throw Error('unknown contrast');
for (const [label, [rare, resident]] of Object.entries(pairs)) {
  if (only && label !== only) continue;
  const results = [];
  for (const seed of [1, 2]) for (let offset = 0; offset < 10; offset++) {
    results.push(contest(seed, rare, resident, offset, 4000, 48, false, label !== 'two'));
  }
  if (results.some(x => x.residual)) throw Error('matter changed');
  console.log(label, results.map(r => Math.round(100 * r.count / r.total)).join(' '));
  writeFileSync(`${dir}/contest-${label}.json`, JSON.stringify({ label, rare, resident, results }));
}
