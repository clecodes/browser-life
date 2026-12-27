/** One held-out test. See MEMORY-CONFIRM.md. The only worker output before summary is progress. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { steeringFounder } from '../../apps/lab/src/softroam/steering.ts';
import { explore, type RecordRun } from './steering.ts';
import { carried } from './steering-memory.ts';
import { contest, recover } from './steering-contest.ts';
import { observeEncounters, type Encounter } from './steering-encounters.ts';

const panel = [
  [664392297, 9],
  [1346235451, 2],
  [2145988301, 0],
  [3635333370, 8],
  [686773119, 4],
  [3326568575, 3],
  [2867899468, 9],
  [520270539, 1],
  [2314247008, 5],
  [2037787219, 7],
  [3888950329, 0],
  [4096755023, 6],
  [1491223065, 5],
  [2224237616, 6],
  [596204725, 1],
  [1857402062, 7],
] as const;
const times = [24000, 48000, 72000, 96000];
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const save = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data), { flag: 'wx' });

// Exact weights of the two development swimmers. The paired competitor loses one self-connection.
const line1 = steeringFounder(true), line2 = steeringFounder(true);
line1[3] = -16; line1[13] = 16; line1[14] = -32; line1[32] = -16;
line2[3] = -16; line2[4] = 16; line2[18] = 16; line2[25] = -16;
line2[27] = 16; line2[31] = 32; line2[37] = 16;
type Share = { count: number; total: number };
const exceeds = (a: Share, b: Share) => a.count * b.total > b.count * a.total;
const majority = (a: Share, b: Share) => 2 * a.count > a.total && exceeds(a, b);
type Race = ReturnType<typeof contest>;
function compete(seed: number, offset: number, rare: number[], loop: number) {
  const short = rare.slice();
  short[loop] = 0;
  if (!carried(rare) || carried(short)) throw Error('wrong competitor');
  return { rare, short, test: contest(seed, rare, short, offset, 4000, 48, true),
    control: contest(seed, short, short, offset, 4000, 48, true) };
}
type Pair = ReturnType<typeof compete>;

function run(dir: string, seed: number, offset: number) {
  const file = dir + '/s' + seed;
  save(file + '.started', new Date().toISOString());
  const watch = observeEncounters();
  save(file + '-feedback.json', explore(seed, 48, 0.3, 96000, true, watch.observe));
  save(file + '-encounters.json', watch.finish());
  save(file + '-original.json', explore(seed, 48, 0.3, 96000));
  save(file + '-contests.json', [compete(seed, offset, line1, 12), compete(seed, offset, line2, 1)]);
}

function score(run: RecordRun, seed: number, trace: boolean) {
  if (run.seed !== seed || !!run.trace !== trace || run.residual !== 0 || run.steps !== 96000 ||
    run.turn !== 48 || run.mutation !== 0.3 || run.samples[0].live.length !== 30 ||
    run.samples[0].live.some(id => carried(recover(run, id)))) throw Error('wrong history');
  const counts = times.map(step => {
    const live = run.samples.find(s => s.step === step)!.live;
    return { count: live.filter(id => carried(recover(run, id))).length, total: live.length };
  });
  return { counts, digest: run.digest };
}

function summarize(dir: string) {
  const rows = panel.map(([seed, offset]) => {
    const file = dir + '/s' + seed;
    const feedback = score(read(file + '-feedback.json'), seed, true);
    const original = score(read(file + '-original.json'), seed, false);
    const passed = feedback.counts.map((c, i) => majority(c, original.counts[i]));
    const contests: Pair[] = read(file + '-contests.json');
    if (contests.length !== 2) throw Error('missing contest');
    const gained = contests.map(({ rare, short, test, control }, i) => {
      const expected = i ? line2 : line1;
      const shortened = expected.slice();
      shortened[i ? 1 : 12] = 0;
      const invalid = (r: Race) => r.seed !== seed || r.steps !== 4000 || r.offset !== offset || r.residual !== 0 ||
        r.count < 0 || r.count > r.total;
      if (rare.join() !== expected.join() || short.join() !== shortened.join() || invalid(test) || invalid(control))
        throw Error('wrong contest');
      return 10 * test.count > test.total && exceeds(test, control);
    });
    const cases: Encounter[] = read(file + '-encounters.json');
    if (cases.length > 32 || new Set(cases.map(e => e.id)).size !== cases.length ||
      cases.some(e => e.step < 24000 || e.step >= 25000 || e.kept.frames[0].sensing ||
        !e.kept.frames[0].food || JSON.stringify(e.kept.frames[0]) !== JSON.stringify(e.cleared.frames[0]))) throw Error('bad encounters');
    const compare = (key: 'bites' | 'births') => ({
      keptMore: cases.filter(e => e.kept[key] > e.cleared[key]).length,
      equal: cases.filter(e => e.kept[key] === e.cleared[key]).length,
      clearedMore: cases.filter(e => e.kept[key] < e.cleared[key]).length,
    });
    return { seed, offset, feedback, original, passed, gained, contests: contests.map(({test, control}) => ({test, control})),
      food: compare('bites'), births: compare('births') };
  });
  const majorityByTime = times.map((_, i) => rows.filter(r => r.passed[i]).length);
  const gains = [0, 1].map(i => rows.filter(r => r.gained[i]).length);
  const sustained = rows.filter(r => r.passed.every(Boolean)).length;
  const main = [majorityByTime[0], ...gains].every(n => n >= 12);
  const verdict = { times, majorityByTime, gains, sustained, main, persistent: main && sustained >= 12 };
  writeFileSync(dir + '/summary.json', JSON.stringify({ ...verdict, rows }, null, 2) + '\n');
  console.log(verdict);
}

if (import.meta.main) {
  const [dir, job] = Deno.args;
  if (!dir || !['0', '1', '2', '3', 'summary'].includes(job)) throw Error('give directory and worker 0..3 or summary');
  if (job === 'summary') summarize(dir);
  else {
    mkdirSync(dir, { recursive: true });
    for (const [i, [seed, offset]] of panel.entries()) if (i % 4 === +job) {
      run(dir, seed, offset);
      console.log('complete', i + 1);
    }
  }
}
