/** Independent observation in the same 2,000-step seasons at the second copy-error rate. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { contest, recover } from './steering-contest.ts';
import { cycle, swim } from './steering-gait.ts';
import type { Tank } from './steering-patches.ts';

export const rhythmTank = 's2-m0.6-short';
export function rhythmFamily(run: Tank) {
  const at = (i: number) => recover(run, i);
  const first = at(15677), late = at(19342), parent = at(15619);
  if (
    run.digest !== 719853661 || first.with(7, 0).join() !== parent.join() || run.births[15677].parent !== 15619 ||
    first[7] !== -16 || cycle(parent)?.reversing !== false || cycle(late.with(7, 0))?.reversing !== false ||
    [35, 105].some((store) => cycle(late, store)?.reversing !== false)
  ) throw Error('wrong branch');
  const line = [];
  for (let i = 19342; i !== 15619; i = run.births[i].parent) {
    if (!i || at(i)[7] !== first[7] || !cycle(at(i))?.reversing) throw Error('broken rhythm');
    line.unshift(i);
  }
  if (line[0] !== 15677 || line.length !== 16 || !run.samples.at(-1)!.live.includes(19342)) {
    throw Error('wrong survivor');
  }
  const full = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
  const pairs = { beat: [first, parent], beatThrust: [full(first), full(parent)], laterBeat: [late, late.with(7, 0)] };
  return { line, pairs, first, parent, late };
}
export function rhythmMovie(run: Tank) {
  const { first, parent, late } = rhythmFamily(run);
  const path = (net: number[]) => swim(net, 256).frames.map((p) => [p.x / 1024 - 31.25, p.y / 1024 - 32.5]);
  return [parent, first, late, late.with(7, 0), late.with(7, 0).with(7, late[7])].map(path);
}
export function rhythmRace(run: Tank, i: number) {
  if (!Number.isInteger(i) || i < 0 || i >= 20) throw Error('expected placement 0..19');
  const { pairs } = rhythmFamily(run);
  return Object.entries(pairs).map(([label, [a, b]]) => {
    const race = (n: number[]) => contest(1 + Math.floor(i / 10), n, b, i % 10, 4000, 48, false, false, 2000, 'short');
    const test = race(a), neutral = race(b);
    if (test.residual || neutral.residual) throw Error('matter');
    return { label, pattern: 'short' as const, test, neutral };
  });
}
if (import.meta.main) {
  const [dir, job] = argv.slice(2);
  const run = JSON.parse(readFileSync(dir + '/' + rhythmTank + '.json', 'utf8'));
  writeFileSync(dir + '/rhythm-' + job + '.json', JSON.stringify(rhythmRace(run, +job)), { flag: 'wx' });
  console.log('rhythm', job);
}
