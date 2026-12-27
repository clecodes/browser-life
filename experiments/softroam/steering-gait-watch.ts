/** Standalone replay from the saved records. No new evolution, contests or seed choices. */
import { readFileSync, writeFileSync } from 'node:fs';
import { steeringFounder } from '../../apps/lab/src/softroam/steering.ts';
import { recover } from './steering-contest.ts';
import { cycle, swim } from './steering-gait.ts';
import { gained, rivals, type score, type summarize } from './steering-gait-confirm.ts';
import type { RecordRun } from './steering.ts';

const [dir] = Deno.args;
const read = (name: string) => JSON.parse(readFileSync(dir + '/' + name + '.json', 'utf8'));
const summary: ReturnType<typeof summarize> = read('summary');
function path(net: number[], id: number | string) {
  const lap = cycle(net);
  const { frames, digest } = swim(net, 256);
  // Unroll the 64-tile torus. Even at maximum speed, a step is much shorter than half its width.
  const delta = (v: number) => ((v + 32768) & 65535) - 32768;
  let x = 0, y = 0;
  const points = frames.map((f, i) => {
    if (i) {
      x += delta(f.x - frames[i - 1].x);
      y += delta(f.y - frames[i - 1].y);
    }
    return [x, y, f.h];
  });
  return { id, lap, digest, points };
}
function transition(before: number[], after: number[], parent: number, id: number) {
  const i = before.findIndex((v, k) => v !== after[k]);
  if (i === -1) throw Error('missing mutation');
  const undo = after.with(i, before[i]);
  const a = path(before, parent), b = path(after, id);
  const removed = path(undo, id), restored = path(undo.with(i, after[i]), id);
  if (JSON.stringify({ ...removed, id: parent }) !== JSON.stringify(a) ||
    JSON.stringify(restored) !== JSON.stringify(b)) throw Error('film mismatch');
  return { a, b, removed, restored, index: i, old: before[i], value: after[i] };
}
function family(run: RecordRun, s: ReturnType<typeof score>, world: number) {
  if (s.digest !== run.digest || !s.first) throw Error('wrong record');
  const t = s.first;
  const change = transition(recover(run, t.parent), recover(run, t.id), t.parent, t.id);
  if (change.a.digest !== t.digests[0] || change.b.digest !== t.digests[1]) throw Error('wrong replay');
  // Use the first direct daughter even if she fails the check. Never substitute a successful relative.
  const child = run.births.findIndex(birth => birth.parent === t.id);
  const c = child < 0 ? null : path(recover(run, child), child);
  return { world, three: !!run.ground, step: t.birth, ...change, c };
}

const cases = [];
for (const arm of ['three', 'two'] as const) {
  for (const [world, row] of summary.rows.entries()) if (row[arm].first) {
    cases.push(family(read('s' + row.seed + '-' + arm), row[arm], world));
  }
}
const [gait, parent] = rivals.parent;
const reference = { world: -1, three: true, step: 28568,
  ...transition(parent, gait, 6373, 6443), c: path(gait, 6473) };
const rows = summary.rows.map(r => ({
  seed: r.seed, three: r.three, two: r.two,
  contests: Object.values(r.results.fixed).map(p => ({ win: gained(p),
    test: [p.test.count, p.test.total], neutral: [p.neutral.count, p.neutral.total] })),
  fresh: r.results.fresh && { win: gained(r.results.fresh),
    test: [r.results.fresh.test.count, r.results.fresh.test.total],
    neutral: [r.results.fresh.neutral.count, r.results.fresh.neutral.total] },
}));
const template = readFileSync(new URL('./steering-gait-watch.html', import.meta.url), 'utf8');
const founder = path(steeringFounder(true), 'start');
writeFileSync(dir + '/watch.html', template.replace('__GAIT__', JSON.stringify({ rows, founder, cases: [...cases, reference] })));
console.log('Recovered', cases.length, 'fresh families plus the development comparison.');
