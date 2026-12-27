import { readFileSync, writeFileSync } from 'node:fs';
import { recover } from './steering-contest.ts';
import { cycle, swim } from './steering-gait.ts';
import type { RecordRun } from './steering.ts';

const [dir] = Deno.args;
const load = (name: string) => JSON.parse(readFileSync(dir + '/' + name + '.json', 'utf8'));
const cache = new Map<string, ReturnType<typeof cycle>>();
function read(net: number[]) {
  // In empty water these are the only inputs which can vary across networks. Keep all outputs for simplicity.
  const key = net.map((v, i) => [0, 1, 2, 7].includes(i % 10) ? v : 0).join();
  if (!cache.has(key)) cache.set(key, cycle(net));
  return cache.get(key);
}
function family(run: RecordRun, founder: number) {
  const line = new Set([founder]);
  run.births.forEach((b, id) => { if (line.has(b.parent)) line.add(id); });
  return line;
}
const worlds = [];
for (const mutation of [0.1, 0.3, 0.6]) for (const seed of [1, 2]) for (const ground of [false, true]) {
  const run: RecordRun = load(`s${seed}-${ground ? 'ground' : 'trace'}-m${mutation}`);
  if (run.seed !== seed || run.mutation !== mutation || !!run.ground !== ground || run.residual || !run.trace ||
      run.turn !== 48 || run.steps !== 96000 || run.samples[0].live.length !== 30) throw Error('wrong settings');
  const selected = seed === 2 && ground && mutation === 0.6;
  const line = selected ? family(run, 6443) : new Set<number>();
  const times = run.samples.filter(s => s.step % 12000 === 0).map(s => {
    let reversing = 0, unresolved = 0, descendants = 0, inherited = 0;
    for (const id of s.live) {
      const outcome = read(recover(run, id));
      if (!outcome) unresolved++;
      if (outcome?.reversing) reversing++;
      if (line.has(id)) {
        descendants++;
        if (outcome?.reversing) inherited++;
      }
    }
    if (s.step === 0 && reversing) throw Error('founder already reverses');
    return { step: s.step, total: s.live.length, reversing, unresolved, ...(selected && { descendants, inherited }) };
  });
  worlds.push({ seed, mutation, ground, digest: run.digest, times });
  console.log(seed, mutation, ground, times.map(t => t.reversing).join(' '), 'unresolved', times.reduce((s, t) => s + t.unresolved, 0));
  if (selected) console.log(times.map(t => [t.step, t.total, t.descendants, t.inherited]));
}
const run: RecordRun = load('s2-ground-m0.6');
const branch = [];
for (let id = 16553; id; id = run.births[id].parent) {
  const b = run.births[id];
  if (b.index === -1 && b.parent && id !== 16553) continue;
  const net = recover(run, id);
  branch.unshift({ id, ...b, old: b.index < 0 ? null : recover(run, b.parent)[b.index],
    cycles: [35, 60, 105].map(s => cycle(net, s)) });
}
for (const id of [6443, 16553]) {
  const net = recover(run, id);
  const undo = net.slice();
  undo[11] = recover(run, 6373)[11];
  if (id === 6443 && undo.join() !== recover(run, run.births[id].parent).join()) throw Error('wrong reversion');
  if (!cycle(net)?.reversing || cycle(undo)?.reversing) throw Error('expected switch');
  undo[11] = net[11];
  if (JSON.stringify(swim(net)) !== JSON.stringify(swim(undo))) throw Error('restoration differs');
}
const contests = ['parent', 'full', 'unplugged', 'bias', 'neutral', 'first', 'stronger', 'later',
  'brake', 'increment', 'constant', 'two', 'bothCut', 'cutNeutral', 'matched'].map(label => {
  const record = load('contest-' + label);
  const { results, rare, resident } = record;
  if (record.label !== label || results.length !== 20) throw Error('unexpected contest');
  const halves = [];
  for (const seed of [1, 2]) {
    const shares = [];
    for (let offset = 0; offset < 10; offset++) {
      const r = results[(seed - 1) * 10 + offset];
      if (r.seed !== seed || r.offset !== offset || r.residual || r.steps !== 4000 || !r.total) throw Error('wrong contest');
      shares.push(r.count / r.total);
    }
    halves.push(shares);
  }
  const ordered = halves.flat().sort((a,b) => a - b);
  const wins = halves.map(arr => arr.filter(s => s > 0.1).length);
  const median = (ordered[9] + ordered[10]) / 2;
  console.log(label, wins, (100 * median).toFixed(1));
  return { label, ground: label !== 'two', rare, resident, wins, median, shares: halves };
});
const neutral = load('contest-cutNeutral').results;
for (const [i, r] of load('contest-bothCut').results.entries()) {
  if (r.count !== neutral[i].count || r.total !== neutral[i].total) throw Error('cut network still affects descent');
}
writeFileSync(dir + '/summary.json', JSON.stringify({ worlds, branch, contests }));
