/** One held-out panel. See GAIT-CONFIRM.md. Until summary, report only worker completion. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { steeringFounder } from '../../apps/lab/src/softroam/steering.ts';
import { explore, type RecordRun } from './steering.ts';
import { contest, recover } from './steering-contest.ts';
import { cycle, swim } from './steering-gait.ts';

export const panel = [
  [3722056900, 3],
  [27285800, 0],
  [1417819282, 3],
  [2084683321, 6],
  [1001498302, 3],
  [1819995768, 0],
  [757273311, 0],
  [1835020055, 9],
  [3679592619, 6],
  [541831669, 7],
  [777729848, 2],
  [681648448, 9],
  [2437170643, 2],
  [3327013315, 9],
  [3713962309, 0],
  [1149683853, 1],
] as const;
export const times = Array.from({ length: 8 }, (_, i) => (i + 1) * 12000);
const gait = [
  16, 79, -32, 0, 0, 0, 0, 0, 0, 0,
  16, 32, 63, -16, 16, 16, 0, 16, 0, 0,
  64, 0, 0, 0, 0, 0, -16, -16, 0, 0,
  0, -16, 0, -32, 32, 32, 16, 0, 0, 32,
];
const parent = gait.with(11, 16);
const full = (n: number[]) => n.map((v, i) => i >= 20 && i < 30 ? (i === 20 ? 64 : 0) : v);
const cut = gait.with(31, 0);
export const rivals = {
  parent: [gait, parent],
  full: [full(gait), full(parent)],
  unplugged: [gait, cut],
  matched: [gait, cut.with(30, -4)],
};
type Label = keyof typeof rivals;
export const labels = Object.keys(rivals) as Label[];

type Share = { count: number; total: number };
type Race = ReturnType<typeof contest>;
type Pair = { test: Race; neutral: Race };
const exceeds = (a: Share, b: Share) => a.count * b.total > b.count * a.total;
export const gained = ({ test, neutral }: { test: Share; neutral: Share }) =>
  10 * test.count > test.total && exceeds(test, neutral);
export const majority = (s: Share) => 2 * s.count > s.total;
export const improves = (three: Share, two: Share) => majority(three) && exceeds(three, two);

const cycles = new Map<string, ReturnType<typeof cycle>>();
function measure(net: number[]) {
  // In the empty test only the constant, A, B and fullness can be nonzero.
  const key = net.filter((_, i) => [0, 1, 2, 7].includes(i % 10)).join();
  if (!cycles.has(key)) cycles.set(key, cycle(net));
  return cycles.get(key)!;
}

export function firstChange(run: RecordRun, sampled: number, step: number) {
  let id = sampled;
  if (!measure(recover(run, id))?.reversing) throw Error('expected a passing survivor');
  while (run.births[id].parent && measure(recover(run, run.births[id].parent))?.reversing) {
    id = run.births[id].parent;
  }
  const b = run.births[id];
  if (!b.parent || b.index < 0) throw Error('no mutation at transition');
  const child = recover(run, id), before = recover(run, b.parent);
  const undo = child.with(b.index, before[b.index]), restore = undo.with(b.index, b.value);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(undo, before) || !same(restore, child)) throw Error('not a one-weight change');
  // The qualifying period may only finish at the last detection step.
  const original = swim(child, 256), previous = swim(before, 256);
  if (!same(swim(undo, 256), previous) || !same(swim(restore, 256), original)) throw Error('failed isolated replay');
  return { sampled, step, id, birth: b.step, parent: b.parent, index: b.index, old: before[b.index], value: b.value,
    before: measure(before), after: measure(child), digests: [previous.digest, original.digest] };
}

export function score(run: RecordRun, seed: number, ground: boolean) {
  if (run.seed !== seed || !!run.ground !== ground || !run.trace || run.turn !== 48 || run.mutation !== 0.6 ||
      run.residual !== 0 || run.steps !== 96000 || run.samples[0].step !== 0 || run.samples[0].live.length !== 30 ||
      run.samples[0].live.some(id => recover(run, id).join() !== steeringFounder(true).join()) ||
      measure(steeringFounder(true))?.reversing) throw Error('incorrect tank');
  const family = new Set<number>();
  let first: ReturnType<typeof firstChange> | null = null;
  const counts = [];
  for (const step of times) {
    const live = run.samples.find(s => s.step === step)!.live;
    if (live.some((id, i) => (i && id <= live[i - 1]) || !id || run.births[id].step > step)) throw Error('bad sample');
    const hits: number[] = [];
    let unresolved = 0;
    for (const id of live) {
      const result = measure(recover(run, id));
      if (!result) unresolved++;
      if (result?.reversing) hits.push(id);
    }
    if (!first && hits.length) {
      first = firstChange(run, hits[0], step);
      family.add(first.id);
      run.births.forEach((b, id) => { if (family.has(b.parent)) family.add(id); });
      if (!family.has(hits[0])) throw Error('lost sampled lineage');
    }
    counts.push({ step, total: live.length, count: hits.length, unresolved,
      family: first ? live.filter(id => family.has(id)).length : null,
      inherited: first ? hits.filter(id => family.has(id)).length : null });
  }
  return { digest: run.digest, counts, first };
}

function races(seed: number, offset: number, run: RecordRun, first: ReturnType<typeof firstChange> | null) {
  const race = (rare: number[], resident: number[]) => contest(seed, rare, resident, offset, 4000, 48, true, true);
  const pair = (rare: number[], resident: number[]) => ({ test: race(rare, resident), neutral: race(resident, resident) });
  const fixed = {} as Record<Label, Pair>;
  for (const label of labels) fixed[label] = pair(rivals[label][0], rivals[label][1]);
  const bothCut = race(cut, parent.with(31, 0));
  const fresh = first ? { id: first.id, ...pair(recover(run, first.id), recover(run, first.parent)) } : null;
  return { fixed, bothCut, fresh };
}

type Contests = ReturnType<typeof races>;
export function validate(r: Contests, seed: number, offset: number, id: number | null) {
  const check = (v: Race) => {
    if (v.seed !== seed || v.offset !== offset || v.steps !== 4000 || v.residual !== 0 ||
        !Number.isInteger(v.count) || !Number.isInteger(v.total) || v.count < 0 || v.count > v.total) throw Error('invalid contest');
  };
  const neutral = r.fixed.unplugged.neutral;
  check(r.bothCut);
  if (r.bothCut.count !== neutral.count || r.bothCut.total !== neutral.total) throw Error('disconnected mismatch');
  if ((r.fresh?.id ?? null) !== id) throw Error('wrong family in new contest');
  for (const label of labels) { check(r.fixed[label].test); check(r.fixed[label].neutral); }
  if (r.fresh) { check(r.fresh.test); check(r.fresh.neutral); }
}

const save = (file: string, data: unknown) => writeFileSync(file, JSON.stringify(data), { flag: 'wx' });
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

function runOne(dir: string, job: number) {
  mkdirSync(dir, { recursive: true });
  const [seed, offset] = panel[job];
  const base = dir + '/s' + seed;
  save(base + '.started', new Date().toISOString());
  const three = explore(seed, 48, 0.6, 96000, true, undefined, true);
  save(base + '-three.json', three);
  const first = score(three, seed, true).first;
  const two = explore(seed, 48, 0.6, 96000, true);
  save(base + '-two.json', two);
  score(two, seed, false);
  const results = races(seed, offset, three, first);
  validate(results, seed, offset, first?.id ?? null);
  save(base + '-contests.json', results);
  console.log('finished world', job + 1);
}

export function summarize(dir: string) {
  const rows = panel.map(([seed, offset]) => {
    const base = dir + '/s' + seed;
    const three = score(read(base + '-three.json'), seed, true);
    const two = score(read(base + '-two.json'), seed, false);
    const results: Contests = read(base + '-contests.json');
    validate(results, seed, offset, three.first?.id ?? null);
    const end = three.counts.at(-1)!;
    return { seed, offset, three, two, results,
      widespread: majority(end), improvement: improves(end, two.counts.at(-1)!) };
  });
  const repeated = rows.filter(r => r.widespread).length;
  const improvement = rows.filter(r => r.improvement).length;
  const wins = {} as Record<Label, number>;
  for (const label of labels) wins[label] = rows.filter(r => gained(r.results.fixed[label])).length;
  const verdict = { repeated, improvement, wins, confirmed: repeated >= 12 && labels.every(k => wins[k] >= 12),
    better: improvement >= 12 };
  writeFileSync(dir + '/summary.json', JSON.stringify({ ...verdict, rows }, null, 2) + '\n');
  console.log(verdict);
  return { ...verdict, rows };
}

if (import.meta.main) {
  const [dir, job] = Deno.args;
  if (!dir || !(job === 'summary' || panel.some((_, i) => String(i) === job))) throw Error('give directory and 0..15 or summary');
  if (job === 'summary') summarize(dir);
  else runOne(dir, Number(job));
}
