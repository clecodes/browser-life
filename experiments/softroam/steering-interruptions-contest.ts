/** Seen-seed contests for the two selected families. All offsets are paired with resident controls. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { contest, recover } from './steering-contest.ts';
import { carried } from './steering-memory.ts';
import { responds } from './steering-swim.ts';
import { mute, silent, type Trial } from './steering-interruptions.ts';

export function examples(dir: string) {
  const read = (file: string): Trial => JSON.parse(readFileSync(dir + '/' + file + '.json', 'utf8'));
  const normal = read('s2-m0.3-l0'), interrupted = read('s2-m0.3-l0.25');
  const a = (i: number) => recover(normal, i), b = (i: number) => recover(interrupted, i);
  const branch = (r: Trial, last: number) => {
    const ids = [];
    for (let i = last; i; i = r.births[i].parent) ids.unshift(i);
    return ids;
  };
  const deep = branch(normal, 17572), quick = branch(interrupted, 19005);
  const after = a(16377), before = a(16256), fast = b(2603), previous = b(2207);
  const works = (n: number[]) => carried(n) && carried(mute(n, 0)) && carried(mute(n, 1));
  if (
    normal.digest !== 1515239946 || !deep.includes(9937) || normal.births[16377].parent !== 16256 ||
    after.with(31, 0).join() !== before.join() || works(before) || !works(after) ||
    deep.slice(-8)[0] !== 16377 || !deep.slice(-8).every((i) => works(a(i))) ||
    works(after.with(14, 0)) || !carried(after.with(14, 0))
  ) throw Error('wrong two-signal path');
  const kin = new Set([16377]);
  normal.births.forEach((birth, id) => {
    if (kin.has(birth.parent)) kin.add(id);
  });
  const deaths = normal.deaths.filter(([id]) => kin.has(id));
  const direct = (n: number[]) => responds(n, 48) && responds(silent(n), 48);
  if (
    interrupted.births[2603].parent !== 2207 || fast.with(34, 0).join() !== previous.join() ||
    direct(previous) || quick.slice(-72)[0] !== 2603 || !quick.slice(-72).every((i) => direct(b(i)))
  ) throw Error('wrong fast path');
  const always = read('s2-m0.3-l1');
  const c = (i: number) => recover(always, i), twin = branch(always, 17926);
  const both = c(15082), old = c(14817), second = c(12293), single = c(11121);
  if (
    always.digest !== 1484367357 || always.births[15082].parent !== 14817 || both.with(33, -16).join() !== old.join() ||
    second.with(32, 0).join() !== single.join() || twin.slice(-10)[0] !== 15082 ||
    !twin.slice(-10).every((i) => works(c(i))) ||
    !twin.includes(12293) || works(old) || works(both.with(32, 0))
  ) throw Error('wrong interrupted family');
  const full = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
  const comparisons: [string, number, number[], number[]][] = [
    ['twin', 1, both, old],
    ['twinFull', 1, full(both), full(old)],
    ['twinOff', 0, full(both), full(old)],
    ['twinLate', 1, full(c(17926)), full(c(17926).with(33, -16))],
    ['second', 1, full(second), full(single)],
    ['secondLate', 1, full(both), full(both.with(32, 0))],
    ['intact', 0, after, before],
    ['intactFull', 0, full(after), full(before)],
    ['continuous', 1, full(after), full(before)],
    ['withoutB', 0, full(mute(after, 1)), full(mute(before, 1))],
    ['immediate', .25, fast, previous],
    ['immediateFull', .25, full(fast), full(previous)],
    ['immediateOff', 0, full(fast), full(previous)],
    ['immediateLate', .25, full(b(19005)), full(b(19005).with(34, 0))],
    ['secondNative', 1, second, single],
    ['secondLateNative', 1, both, both.with(32, 0)],
  ];
  return {
    a,
    b,
    c,
    deep,
    quick,
    twin,
    normal,
    interrupted,
    always,
    comparisons,
    fate: {
      size: kin.size,
      final: normal.samples.at(-1)!.live.filter((i) => kin.has(i)).length,
      lastDeath: Math.max(...deaths.map((d) => d[1])),
    },
  };
}
// Keep the supplemental unmodified-thrust controls separate from the original recorded placements.
export function races(dir: string, i: number, native = false) {
  if (!Number.isInteger(i) || i < 0 || i >= 20) throw Error('bad placement');
  const { comparisons } = examples(dir);
  return comparisons.filter(([label]) => label.endsWith('Native') === native).map(([label, lapse, rare, resident]) => {
    const race = (n: number[]) =>
      contest(1 + Math.floor(i / 10), n, resident, i % 10, 4000, 48, true, false, 2000, 'short', lapse);
    const test = race(rare), neutral = race(resident);
    if (test.residual !== 0 || neutral.residual !== 0) throw Error('matter');
    return { label, lapse, test, neutral };
  });
}
export function summarize(dir: string) {
  const { comparisons, deep, quick, twin, fate } = examples(dir);
  const trials = Array.from(
    { length: 20 },
    (_, i) =>
      ['race', 'native'].flatMap((file) =>
        JSON.parse(readFileSync(dir + '/' + file + '-' + i + '.json', 'utf8')) as ReturnType<typeof races>
      ),
  );
  const scores = comparisons.map(([label, lapse, rare, resident], k) => {
    const wins = [0, 0], shares: number[] = [];
    for (const [i, row] of trials.entries()) {
      const r = row[k], { test, neutral } = r, group = Math.floor(i / 10);
      if (
        r.label !== label || r.lapse !== lapse || neutral.digest !== trials[group * 10][k].neutral.digest ||
        [test, neutral].some((t) =>
          t.residual !== 0 || t.seed !== 1 + group || t.offset !== i % 10 || t.steps !== 4000 ||
          t.count > t.total || t.count < 0
        )
      ) throw Error('contest mismatch');
      if (10 * test.count > test.total && test.count * neutral.total > neutral.count * test.total) wins[group]++;
      shares.push(test.total ? test.count / test.total : 0);
    }
    shares.sort((x, y) => x - y);
    return { label, lapse, rare, resident, wins, median: (shares[9] + shares[10]) / 2 };
  });
  return { deep, quick, twin, fate, scores };
}
if (import.meta.main) {
  const [dir, job, set = 'race'] = argv.slice(2);
  if (set !== 'native' && set !== 'race') throw Error('invalid comparison group');
  if (job === 'summary') {
    const r = summarize(dir);
    for (const s of r.scores) console.log(s.label, s.wins.join('/'), (s.median * 100).toFixed(1));
    writeFileSync(dir + '/contests.json', JSON.stringify(r, null, 2) + '\n');
  } else {
    writeFileSync(dir + '/' + set + '-' + job + '.json', JSON.stringify(races(dir, +job, set === 'native')), {
      flag: 'wx',
    });
    console.log(set, 'placement', job);
  }
}
