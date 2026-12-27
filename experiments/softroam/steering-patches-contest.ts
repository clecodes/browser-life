/** A single family, selected on seen seed 2 after inspecting the 2,000-step seasons.
 * Enter at 3 of 30 positions, and label the same positions in a resident-only tank. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { contest, recover } from './steering-contest.ts';
import { carried } from './steering-memory.ts';
import { twoRoutes } from './steering-patches-score.ts';
import type { Tank } from './steering-patches.ts';

export const family = 's2-m0.3-short';
export function relatives(run: Tank) {
  if (run.digest !== 1515239946 || run.pattern !== 'short') throw Error('wrong family');
  const at = (i: number) => recover(run, i);
  const branch = [];
  for (let i = 19533; i; i = run.births[i].parent) branch.unshift(i);
  const first = at(1043), left = at(5596), both = at(9937), late = at(19533);
  const full = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
  for (const [i, j, p] of [[1043, 11, 978], [5596, 3, 5470], [9937, 14, 9723]]) {
    if (!branch.includes(i) || run.births[i].parent !== p || at(i).with(j, 0).join() !== at(p).join()) {
      throw Error('wrong mutation');
    }
  }
  if (
    branch.slice(0, branch.indexOf(1043)).some((i) => carried(at(i))) ||
    !branch.slice(branch.indexOf(1043)).every((i) => carried(at(i))) ||
    !branch.slice(branch.indexOf(5596)).every((i) => twoRoutes(at(i), 3)) ||
    !branch.slice(branch.indexOf(9937)).every((i) => twoRoutes(at(i), 4))
  ) throw Error('broken chain');
  if (full(first).join() !== first.join() || first[1] !== 63 || first[12] !== 63) throw Error('unexpected ancestor');
  return { branch, first, left, both, late, at, full };
}

export function pairs(run: Tank) {
  const { first, left, both, late, at, full } = relatives(run);
  return {
    first: [first, at(978)],
    feedback: [first, first.with(1, 0).with(12, 0)],
    left: [left, at(5470)],
    right: [both, at(9723)],
    thrust: [full(both), full(at(9723))],
    cut: [both.with(4, 0), at(9723).with(4, 0)],
    late: [late, late.with(14, 0)],
    lateThrust: [full(late), full(late.with(14, 0))],
  };
}

export const habitats = ['short', 'dense', 'wide'] as const;
export const trials = habitats.flatMap((pattern) =>
  (pattern === 'short'
    ? ['first', 'feedback', 'left', 'right', 'thrust', 'cut', 'late', 'lateThrust'] as const
    : ['first', 'right'] as const)
    .map((label) => ({ pattern, label }))
);

export function compete(run: Tank, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= 20) throw Error('invalid placement');
  const seed = 1 + Math.floor(index / 10), offset = index % 10, nets = pairs(run);
  return trials.map(({ pattern, label }) => {
    const [rare, resident] = nets[label];
    const race = (a: number[]) => contest(seed, a, resident, offset, 4000, 48, false, false, 2000, pattern);
    const test = race(rare), neutral = race(resident);
    if (test.residual !== 0 || neutral.residual !== 0) throw Error('matter');
    return { pattern, label, test, neutral };
  });
}

if (import.meta.main) {
  const [dir, job] = argv.slice(2);
  const raw = JSON.parse(readFileSync(dir + '/' + family + '.json', 'utf8'));
  const data = compete(raw, +job);
  writeFileSync(dir + '/placement-' + job + '.json', JSON.stringify(data), { flag: 'wx' });
  console.log('placement', job);
}
