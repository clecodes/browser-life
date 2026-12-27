/** One blind panel. See BACKUP-CONFIRM.md. Only completion messages until all 16 are done. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { explore } from './steering.ts';
import { contest, recover } from './steering-contest.ts';
import { inspect, knockout } from './steering-backup-score.ts';
import { twoRoutes } from './steering-patches-score.ts';
import evidence from './steering-patches-results.json' with { type: 'json' };

export const panel = [
  [2387591823, 1],
  [1238597371, 6],
  [2059976023, 9],
  [272919929, 7],
  [3243613161, 6],
  [1543581316, 6],
  [3370386201, 0],
  [60012934, 3],
  [2662809357, 4],
  [2662340542, 6],
  [4270388038, 0],
  [1017167158, 6],
  [698745887, 6],
  [3660093160, 8],
  [434820785, 7],
  [3078839023, 9],
] as const;
export const names = ['loss', 'lossThrust', 'right', 'thrust'] as const;
type Label = typeof names[number];
const nets = evidence.nets;
export function verifySource(run: ReturnType<typeof explore>) {
  if (
    run.digest !== 1515239946 || run.births[9937].parent !== 9723 || run.births[11653].parent !== 11124 ||
    recover(run, 9937).join() !== nets.right[0].join() || recover(run, 9723).join() !== nets.right[1].join() ||
    recover(run, 11653).join() !== nets.loss[0].join() || recover(run, 11124).with(4, 0).join() !== nets.loss[0].join()
  ) {
    throw Error('wrong development family');
  }
}
export function validatePairs() {
  const full = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
  for (const label of names) {
    const [a, b] = nets[label];
    if (a[14] !== 16 || a.with(14, 0).join() !== b.join()) throw Error('wrong intervention');
    if (label === 'loss' || label === 'lossThrust') {
      if (a[4] !== 0 || knockout(a, 14).join() !== b.join()) throw Error('wrong break');
    } else if (a[4] !== -16 || !twoRoutes(a, 4) || twoRoutes(b, 4)) throw Error('wrong intact control');
  }
  if (
    nets.loss.map(full).join() !== nets.lossThrust.join() || nets.right.map(full).join() !== nets.thrust.join() ||
    nets.thrust.map((n) => n.with(4, 0)).join() !== nets.lossThrust.join()
  ) throw Error('wrong thrust controls');
  if (new Set(panel.map(([s]) => s)).size !== 16) throw Error('duplicate seeds');
}
export function evolve(seed: number, pattern: 'short' | 'original') {
  let initial = 0;
  const deaths: [number, number, number][] = [];
  const drops: number[] = [];
  const run = explore(
    seed,
    48,
    .3,
    96000,
    true,
    (w) => {
      if (!w.step) initial = w.digest();
      for (const d of w.events.deaths) deaths.push([d.cid, w.step, d.store]);
      if (w.events.patches.length) drops.push(w.step - 1);
    },
    false,
    2000,
    pattern,
  );
  if (
    run.residual !== 0 || run.steps !== 96000 || run.ground || run.wear !== undefined || !run.trace ||
    run.mutation !== .3 || run.turn !== 48 || (run.pattern ?? 'original') !== pattern || run.seed !== seed
  ) throw Error('wrong settings');
  return { ...run, deaths, drops, initial };
}
export type History = ReturnType<typeof evolve>;
type Count = { count: number; total: number };
const better = (a: Count, b: Count) => a.count * b.total > b.count * a.total;
export const gain = (a: Count, b: Count) => a.total > 0 && b.total > 0 && 10 * a.count > a.total && better(a, b);
function competition(seed: number, offset: number, label: Label) {
  const [a, b] = nets[label];
  const race = (r: number[]) => contest(seed, r, b, offset, 4000, 48, true, false, 2000, 'short');
  const test = race(a), control = race(b);
  if (test.residual !== 0 || control.residual !== 0) throw Error('matter');
  return { label, test, control };
}
function runOne(dir: string, i: number) {
  const [seed, offset] = panel[i];
  const measure = (pattern: 'short' | 'original') => {
    const tank = evolve(seed, pattern);
    writeFileSync(dir + '/' + i + '-' + pattern + '.json', JSON.stringify(tank), { flag: 'wx' });
    return {
      initial: tank.initial,
      digest: tank.digest,
      funded: tank.drops.length,
      births: tank.births.length - 31,
      residual: tank.residual,
      ...inspect(tank),
    };
  };
  const short = measure('short'), original = measure('original');
  if (short.initial !== original.initial) throw Error('different starts');
  const contests = names.map((label) => competition(seed, offset, label));
  return { seed, offset, short, original, contests };
}
export type Row = ReturnType<typeof runOne>;
export function results(rows: Row[]) {
  if (rows.length !== 16) throw Error('incomplete panel');
  const scores = rows.map(({ seed, offset, short, original, contests }, i) => {
    if (
      seed !== panel[i][0] || offset !== panel[i][1] || short.initial !== original.initial || short.residual !== 0 ||
      original.residual !== 0 || contests.length !== names.length
    ) throw Error('mixed panels');
    const wins = contests.map(({ label, test, control }, k) => {
      if (
        label !== names[k] || [test, control].some((a) =>
          a.seed !== seed || a.offset !== offset || a.steps !== 4000 ||
          a.residual !== 0 || a.count < 0 || a.total < a.count
        )
      ) throw Error('wrong contest');
      return gain(test, control);
    });
    const repeat = !!short.total && short.events.length > 0;
    const promote = repeat && !!original.total &&
      better({ count: short.retained, total: short.total }, { count: original.retained, total: original.total });
    const baseline = !!original.total && original.events.length > 0;
    return { ...Object.fromEntries(names.map((name, j) => [name, wins[j]])), repeat, baseline, promote };
  });
  const counts = Object.fromEntries(
    [...names, 'repeat', 'baseline', 'promote'].map((name) => [
      name,
      scores.filter((s) => (s as Record<string, boolean>)[name]).length,
    ]),
  );
  return { counts, rows };
}
if (import.meta.main) {
  const [dir, job] = argv.slice(2);
  validatePairs();
  verifySource(
    JSON.parse(readFileSync(new URL('../../runs/softroam/patches/s2-m0.3-short.json', import.meta.url), 'utf8')),
  );
  if (job === 'summary') {
    const rows = panel.map((_, i) => JSON.parse(readFileSync(dir + '/row-' + i + '.json', 'utf8')));
    const output = results(rows);
    writeFileSync(dir + '/results.json', JSON.stringify(output, null, 2) + '\n');
    console.log(output.counts);
  } else {
    if (!dir || !['0', '1', '2', '3'].includes(job)) throw Error('give OUT and worker 0..3 or summary');
    mkdirSync(dir, { recursive: true });
    for (let i = +job; i < panel.length; i += 4) {
      const record = runOne(dir, i);
      writeFileSync(dir + '/row-' + i + '.json', JSON.stringify(record), { flag: 'wx' });
      console.log('completed row', i);
    }
  }
}
