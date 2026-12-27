/** Do the same inherited changes spread more often under local refills? Placements are paired, not independent worlds. */
import { argv } from 'node:process';
import { contest, recover } from './steering-contest.ts';
import { wins } from './steering-two-meals-contest.ts';
import { key, read, rule, save, type Tank } from './steering-refills.ts';
import featured from './steering-meals-confirm-featured.json' with { type: 'json' };
export const settings = (gap: number) => [0, gap, -gap];
const flat = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
export function comparison(name: string) {
  let normal: number[], parent: number[], index: number;
  if (name === 'previous') {
    const nets = featured[0].networks as Record<string, number[] | undefined>;
    normal = nets[10794]!;
    parent = nets[10740]!;
    index = 31;
  } else {
    const [file, id] = name.split('_'), t: Tank = read(file);
    const b = t.births[+id];
    if (!b.parent || b.index < 0 || file !== key(t)) throw Error('not a mutation');
    normal = recover(t, +id);
    parent = recover(t, b.parent);
    index = b.index;
  }
  if (normal[index] === parent[index] || normal.with(index, parent[index]).join() !== parent.join()) {
    throw Error('not a single edit');
  }
  return { normal, parent, index };
}
function job(name: string, gap: number, i: number) {
  const { normal, parent } = comparison(name);
  const offset = i % 10, seed = 1 + Math.floor(i / 10);
  const play = (a: number[], b: number[]) =>
    contest(seed, a, b, offset, 4000, 48, true, false, 2000, 'short', 1, rule(gap));
  return [false, true].map((full) => {
    const a = full ? flat(normal) : normal, b = full ? flat(parent) : parent;
    if (a.join() === b.join()) throw Error('thrust clamp erased the difference');
    return { gap, full, test: play(a, b), neutral: play(b, b) };
  });
}
type Result = ReturnType<typeof job>;
const path = (name: string, gap: number, i: number) => 'race-' + name + '-' + gap + '-' + i;
export function tally(name: string, interval: number) {
  const arms = settings(interval).map((gap) => {
    const rows: Result[] = Array.from({ length: 20 }, (_, i) => read(path(name, gap, i)));
    const scores = [false, true].map((full, k) => {
      const counts = [0, 0], shares: number[] = [];
      rows.forEach((r, i) => {
        const group = Math.floor(i / 10), a = r[k];
        if (a.gap !== gap || a.full !== full || a.neutral.digest !== rows[group * 10][k].neutral.digest) {
          throw Error('mixed arms');
        }
        for (const c of [a.test, a.neutral]) {
          if (c.seed !== group + 1 || c.offset !== i % 10 || c.steps !== 4000 || c.residual !== 0) {
            throw Error('bad contest');
          }
        }
        if (wins(a)) counts[group]++;
        shares.push(a.test.total ? a.test.count / a.test.total : 0);
      });
      const sorted = shares.slice().sort((x, y) => x - y);
      return { full, counts, median: (sorted[9] + sorted[10]) / 2, shares };
    });
    return { gap, scores, rows };
  });
  return { name, ...comparison(name), arms };
}
if (import.meta.main) {
  const [name, interval, part] = argv.slice(2);
  if (part === 'summary') {
    const result = tally(name, +interval);
    save('race-' + name, result);
    for (const arm of result.arms) console.log(name, arm.gap, arm.scores.map((s) => [s.counts, s.median]));
  } else {
    const i = +part, gap = settings(+interval)[Math.floor(i / 20)];
    if (!Number.isInteger(i) || i < 0 || i >= 60) throw Error('job');
    save(path(name, gap, i % 20), job(name, gap, i % 20));
  }
}
