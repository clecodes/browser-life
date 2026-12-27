/** Retention means every birth on the path passed the same test. A miss resets that path. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { steeringFounder } from '../../apps/lab/src/softroam/steering.ts';
import { cycle } from './steering-gait.ts';
import { carried } from './steering-memory.ts';
import type { RecordRun } from './steering.ts';
import { name, rates, risks, seeds } from './steering-retention.ts';

export type History = RecordRun & { deaths: [number, number, number][] };
export type Ability = 'rhythm' | 'memory';

export function pedigree(run: History) {
  const { births, deaths, samples } = run;
  const end = new Int32Array(births.length).fill(run.steps + 1);
  for (const [id, step, store] of deaths) {
    if (!id || !births[id] || step <= births[id].step || step > run.steps || end[id] <= run.steps ||
        (run.wear === 0 && store >= 15)) throw Error('invalid death');
    end[id] = step;
  }
  const nets = [steeringFounder(true)];
  for (let id = 1; id < births.length; id++) {
    const { parent, index, value, step } = births[id];
    if (parent < 0 || parent >= id || step < births[id - 1].step || step >= end[parent] ||
        (id <= 30 ? parent || step || index !== -1 : !parent || !step) || step > run.steps) throw Error('invalid ancestry');
    const before = nets[parent];
    if (index < -1 || index >= 40 || (index >= 0 && (value === before[index] ||
        ![-16, 16].some(d => Math.max(-127, Math.min(127, before[index] + d)) === value)))) throw Error('invalid copy');
    nets.push(index < 0 ? before : before.with(index, value));
  }
  if (samples.length !== 97 || samples[0].live.length !== 30) throw Error('wrong census count');
  for (const [i, { step, live }] of samples.entries()) {
    let j = 0;
    for (let id = 1; id < births.length && births[id].step <= step; id++) {
      if (step < end[id] && live[j++] !== id) throw Error('births and deaths disagree with census');
    }
    if (step !== i * 1000 || j !== live.length) throw Error('wrong census');
  }
  return nets;
}

export function chains(run: RecordRun, passes: boolean[]) {
  const { births, samples } = run;
  if (passes.length !== births.length || passes.slice(0, 31).some(Boolean)) throw Error('wrong founder');
  const root = new Int32Array(births.length), depth = new Int32Array(births.length);
  let origins = 0, copies = 0, kept = 0, longest = 0;
  for (let id = 31; id < births.length; id++) {
    const p = births[id].parent;
    if (passes[p]) copies++;
    if (!passes[id]) continue;
    if (passes[p]) kept++;
    else origins++;
    root[id] = root[p] || id;
    depth[id] = depth[p] + 1;
    if (depth[id] > depth[longest]) longest = id;
  }
  const stats = samples.filter(t => t.step % 12000 === 0).map(({ step, live }) => {
    const positive = live.filter(id => passes[id]);
    const counts = new Map<number, number>();
    for (const id of positive) counts.set(root[id], (counts.get(root[id]) || 0) + 1);
    const [line, size] = Array.from(counts).sort(([a,x],[b,y]) => y-x || a-b)[0] ?? [0,0];
    const deepest = positive.reduce((a,id) => depth[id] > depth[a] ? id : a, 0);
    // Count actual transfers, excluding the first appearance. The oldest carrier may still be alive.
    const transfers = (id: number) => id ? depth[id] - 1 : 0;
    return { step, total: live.length, count: positive.length, inherited: positive.filter(id => depth[id] > 1).length,
      lines: counts.size, line, size, deepest, from: root[deepest], transfers: transfers(deepest) };
  });
  return { root, depth, summary: { origins, copies, kept, longest, start: root[longest],
    transfers: longest ? depth[longest] - 1 : 0, stats } };
}

// Classify the last observed death in each broken chain. A simultaneous mixture stays separate.
export function endings(run: History, root: Int32Array, unresolved: Set<number>) {
  const live = new Set(run.samples.at(-1)!.live.map(i => root[i]));
  const lost = new Map<number, { step: number; cause: number }>();
  let uncertain = 0;
  root.forEach((id, i) => { if (id === i && id && unresolved.has(run.births[id].parent)) uncertain++; });
  for (const [i, step, store] of run.deaths) {
    const id = root[i];
    if (!id || live.has(id)) continue;
    const previous = lost.get(id);
    if (previous && previous.step > step) continue;
    const cause = (store >= 15 ? 1 : 2) | (previous?.step === step ? previous.cause : 0);
    lost.set(id, { step, cause });
  }
  const count = (n: number) => Array.from(lost.values()).filter(f => f.cause === n).length;
  return { uncertain, wear: count(1), hungry: count(2), both: count(3) };
}

export function analyse(run: History) {
  const nets = pedigree(run);
  const cache = new Map<string, ReturnType<typeof cycle>>();
  const memory = new Map<string, boolean>();
  const laps = nets.map(net => {
    const key = net.filter((_, i) => [0, 1, 2, 7].includes(i % 10)).join();
    if (!cache.has(key)) cache.set(key, cycle(net));
    return cache.get(key)!;
  });
  const cue = nets.map(net => {
    // No mother, children, underfoot sensor, bond or aim in the two-feeler replay.
    const key = net.filter((_, i) => i % 10 <= 4 || i % 10 === 7).join();
    if (!memory.has(key)) memory.set(key, carried(net));
    return memory.get(key)!;
  });
  const rhythm = chains(run, laps.map(l => !!l?.reversing));
  const trace = chains(run, cue);
  const ids = (p: boolean[]) => p.flatMap((hit, id) => hit ? [id] : []);
  const unresolved = ids(laps.map(l => !l));
  return { summary: {
    seed: run.seed, wear: run.wear ?? 2000, rate: run.mutation, digest: run.digest,
    births: nets.length - 31, worn: run.deaths.filter(d => d[2] >= 15).length, deaths: run.deaths.length,
    unresolved: unresolved.length, rhythm: rhythm.summary, memory: trace.summary,
    endings: { rhythm: endings(run, rhythm.root, new Set(unresolved)), memory: endings(run, trace.root, new Set()) } },
    rhythm: ids(laps.map(l => !!l?.reversing)), memory: ids(cue), unresolved };
}

if (import.meta.main) {
  const [dir, job] = argv.slice(2);
  const rows = [];
  for (const seed of seeds) for (const wear of risks) for (const rate of rates) {
    const file = name(seed, wear, rate);
    if (job && job !== 'summary' && job !== file) continue;
    const path = dir + '/' + file;
    const raw: History = JSON.parse(readFileSync(path + '.json', 'utf8'));
    if (raw.seed !== seed || (raw.wear ?? 2000) !== wear || raw.mutation !== rate || !raw.trace || raw.ground ||
        raw.steps !== 96000 || raw.turn !== 48 || raw.residual !== 0) throw Error('wrong tank');
    if (wear === 2000 && rate !== 0.9 && raw.digest !== (rate === 0.3 ?
      [0, 1641374303, 1926422700] : [0, 1072917159, 2265233828])[seed]) throw Error('incumbent changed');
    const data: ReturnType<typeof analyse> = job === 'summary' ?
      JSON.parse(readFileSync(path + '-score.json', 'utf8')) : analyse(raw);
    const row = data.summary;
    if (row.digest !== raw.digest || row.seed !== seed || row.wear !== wear || row.rate !== rate) throw Error('wrong analysis');
    for (const trait of ['memory', 'rhythm'] as const) {
      const { wear, hungry, both } = row.endings[trait];
      if (wear + hungry + both + row[trait].stats.at(-1)!.lines !== row[trait].origins) throw Error('missing family');
    }
    if (job !== 'summary') writeFileSync(path + '-score.json', JSON.stringify(data));
    const brief = (trait: Ability) => {
      const s = row[trait], t = s.stats.at(-1)!;
      return [s.origins, s.transfers, t.count, t.size, t.transfers, t.from, t.deepest].join(' ');
    };
    console.log(file, 'rhythm', brief('rhythm'), 'memory', brief('memory'));
    rows.push(row);
  }
  if (!rows.length) throw Error('give a valid tank');
  if (rows.length === seeds.length * rates.length * risks.length) writeFileSync(dir + '/summary.json', JSON.stringify(rows));
}
