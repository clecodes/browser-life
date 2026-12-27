/** Compare original B feedback to a one-step signal, and that one step to no B motor output. */
import { argv } from 'node:process';
import { contest } from './steering-contest.ts';
import { base, history, out, read, save } from './steering-two-meals.ts';

type Tank = ReturnType<typeof contest>;
type Pair = { test: Tank; neutral: Tank };
type Old = Pair & { label: string; lapse: number };
const full = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
export function participants() {
  const { n } = history();
  return [12293, 15082].flatMap((id) =>
    [false, true].map((flat) => {
      const normal = flat ? full(n[id]) : n[id];
      if (
        normal[12] !== 63 || normal[32] !== -16 || [2, 22, 10, 11, 17].some((j) => normal[j]) || normal[13] !== 16 ||
        normal[14] !== -16
      ) throw Error('unexpected B connections');
      return {
        id,
        flat,
        normal,
        brief: normal.with(12, 0),
        cut: normal.with(32, 0),
        label: 'second' + (id === 15082 ? 'Late' : '') + (flat ? '' : 'Native'),
      };
    })
  );
}
export function trials(i: number) {
  if (!Number.isInteger(i) || i < 0 || i >= 20) throw Error('bad placement');
  const race = (a: number[], b: number[]) =>
    contest(1 + Math.floor(i / 10), a, b, i % 10, 4000, 48, true, false, 2000, 'short', 1);
  const old: Old[] = [...read(base + '/native-' + i), ...read(base + '/race-' + i)];
  const recorded = read(base + '/contests').scores;
  return participants().map(({ id, flat, normal, brief, cut, label }) => {
    const prior = old.find((row) => row.label === label)!;
    const nets = recorded.find((s: Old) => s.label === label);
    if (
      prior.lapse !== 1 || nets.lapse !== 1 || nets.rare.join() !== normal.join() || nets.resident.join() !== cut.join()
    ) throw Error('wrong original pair');
    const direct = { test: prior.test, neutral: prior.neutral };
    const feedback = { test: race(normal, brief), neutral: race(brief, brief) };
    const delay = { test: race(brief, cut), neutral: prior.neutral };
    for (const arm of [direct, feedback, delay]) {
      if (arm.test.residual !== 0 || arm.neutral.residual !== 0) throw Error('matter');
    }
    return { id, flat, direct, feedback, delay };
  });
}
export function wins({ test: t, neutral: r }: Pair) {
  return t.total > 0 && r.total > 0 && 10 * t.count > t.total && t.count * r.total > r.count * t.total;
}
export function summary() {
  const rows: ReturnType<typeof trials>[] = Array.from({ length: 20 }, (_, i) => read(out + '/race-' + i));
  return participants().map(({ id, flat }, j) => {
    function measure(key: 'direct' | 'feedback' | 'delay') {
      const tally = [0, 0], shares: number[] = [];
      rows.forEach((r, i) => {
        const arm = r[j][key], group = Math.floor(i / 10);
        if (
          r.length !== 4 || r[j].id !== id || r[j].flat !== flat ||
          arm.neutral.digest !== rows[group * 10][j][key].neutral.digest ||
          [arm.test, arm.neutral].some((t) =>
            t.seed !== group + 1 || t.offset !== i % 10 || t.residual !== 0 || t.steps !== 4000 || t.count < 0 ||
            t.count > t.total
          )
        ) throw Error('mismatched contest');
        if (wins(arm)) tally[group]++;
        shares.push(arm.test.total ? arm.test.count / arm.test.total : 0);
      });
      shares.sort((a, b) => a - b);
      return { tally, median: (shares[9] + shares[10]) / 2 };
    }
    return { id, flat, direct: measure('direct'), feedback: measure('feedback'), delay: measure('delay') };
  });
}
if (import.meta.main) {
  const job = argv[2];
  if (job === 'summary') {
    const scores = summary();
    save(out + '/scores', scores);
    console.log(JSON.stringify(scores));
  } else {
    save(out + '/race-' + job, trials(+job));
    console.log('placement', job);
  }
}
