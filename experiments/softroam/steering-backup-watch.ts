/** Recover each film subject from its archived history. No fresh world is evolved here. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { recover } from './steering-contest.ts';
import type { RecordRun } from './steering.ts';
import { type Incident, inspect } from './steering-backup-score.ts';
import { type History, results, type Row } from './steering-backup-confirm.ts';
import { examples, summarize } from './steering-interruptions-contest.ts';
import { mute, type Score, silent } from './steering-interruptions.ts';
import { observe } from './steering-interruptions-swim.ts';
import { meal } from './steering-patches-watch.ts';
import { softRoamCos, softRoamSin } from '../../apps/lab/src/softroam/kernel.ts';

type Cast = [string, number[], number?, boolean?];
const directions = Array.from(
  { length: 1024 },
  (_, h) => [Math.trunc(softRoamCos(h) / 8) / 1024, Math.trunc(softRoamSin(h) / 8) / 1024],
);
function clip(source: string, title: string, note: string, side: number, cast: Cast[], focus = false) {
  const lanes = cast.map(([label, n, exposure = 4, clear = false]) => {
    const tests = [side, -side].map((s) => observe(n, s, exposure, clear));
    return { label, tests };
  });
  return { source, title, note, side, lanes, focus };
}
function story(run: RecordRun, e: Incident, source: string) {
  const { added, old, origin, loss, child } = e;
  const side = added % 10 === 3 ? -1 : 1;
  const prior = run.births[origin].parent;
  const at = (i: number) => recover(run, i);
  const restored = at(loss).with(added, 0).with(added, at(loss)[added]);
  return [
    clip(
      source,
      'Where the extra route came from',
      'The last two swims remove the same older input from parent and daughter.',
      side,
      [
        ['Parent ' + prior, at(prior)],
        ['Parent with cut', at(prior).with(old, 0)],
        ['Daughter ' + origin + ' with cut', at(origin).with(old, 0)],
      ],
    ),
    clip(
      source,
      'The older input breaks at birth',
      'A real copy error removes the old connection. A daughter inherits the turn.',
      side,
      [
        ['Parent ' + run.births[loss].parent, at(run.births[loss].parent)],
        ['Newborn ' + loss, at(loss)],
        ['Daughter ' + child, at(child)],
      ],
    ),
    clip(
      source,
      'Does the new route matter?',
      'Replay the same newborn with its remaining input removed and restored.',
      side,
      [
        ['Newborn ' + loss, at(loss)],
        ['New input removed', at(loss).with(added, 0)],
        ['Restored', restored],
      ],
    ),
  ];
}
export function build(confirm: string, dir: string) {
  const read = (file: string) => JSON.parse(readFileSync(file + '.json', 'utf8'));
  const { a, b, c, normal, twin, always } = examples(dir);
  const focus = inspect(normal).events.find((e) => e.loss === 11653)!;
  const dev = story(normal, focus, 'Original family  /  seed 2');
  const ancestry = [];
  for (let id = 9937; id; id = normal.births[id].parent) ancestry.unshift(id);
  if (ancestry[0] !== 12 || !ancestry.includes(1043) || twin[0] !== 17) throw Error('wrong founder');
  const founders = [
    clip(
      'Original family  /  seed 2',
      'Before the backup',
      'Watch what each generation does after the same strip of food disappears.',
      1,
      [['Founder 12', a(12)], ['Ancestor 1043', a(1043)], ['Descendant 9937', a(9937)]],
    ),
    clip(
      'Interrupted family  /  seed 2',
      'A turn after the food is gone',
      'Both signals are available here. Next we silence one at a time.',
      -1,
      [['Founder 17', c(17)], ['Daughter 15082', c(15082)], ['9 births later', c(17926)]],
    ),
  ];
  const fixed = (n: number[]) => mute(n, 1);
  const readout = 'One signal available  /  seed 2';
  const trials = [
    clip(
      readout,
      'A turn that waits one step',
      'The same food appears for four steps. Signal B is silent in all three swims.',
      -1,
      [
        ['Parent 14817', fixed(c(14817))],
        ['Daughter 15082', fixed(c(15082))],
        ['9 births later', fixed(c(17926))],
      ],
    ),
    clip(
      readout,
      'Why waiting changes the turn',
      'The small ring marks the active feeler. The middle swimmer has lost a direct steering input.',
      -1,
      [
        ['Parent 14817', fixed(c(14817))],
        ['Daughter 15082', fixed(c(15082))],
        ['Direct input restored', fixed(c(15082).with(33, -16))],
      ],
      true,
    ),
    clip(
      readout,
      'What if the food vanishes sooner?',
      'All three are 15082. One reading alone leaves little steering after step four.',
      -1,
      [
        ['1 step of food', fixed(c(15082)), 1],
        ['4 steps of food', fixed(c(15082))],
        ['Signals reset at 4', fixed(c(15082)), 4, true],
      ],
    ),
    clip(
      readout,
      'Either signal can carry the turn',
      'The same daughter with each internal signal silenced in turn, then both.',
      -1,
      [
        ['A alone', mute(c(15082), 1)],
        ['B alone', mute(c(15082), 0)],
        ['Both silent', silent(c(15082))],
      ],
    ),
    clip(
      readout,
      'A much earlier change mattered too',
      'Silence A. Only the daughter has a connection from B to steering.',
      1,
      [
        ['Parent 11121', mute(c(11121), 0)],
        ['Daughter 12293', mute(c(12293), 0)],
        ['15082 without that link', mute(c(15082).with(32, 0), 0)],
      ],
    ),
    clip(
      'Uninterrupted control  /  seed 2',
      'Another family finds a second way',
      'With B silent, a new output lets A take over. This branch later died out.',
      1,
      [
        ['Parent 16256', fixed(a(16256))],
        ['Daughter 16377', fixed(a(16377))],
        ['7 births later', fixed(a(17572))],
      ],
    ),
    clip(
      'Occasional interruptions  /  seed 2',
      'A quicker response',
      'Neither signal works in these swims. A direct turn can begin while food is present.',
      1,
      [
        ['Parent 2207', silent(b(2207))],
        ['Daughter 2603', silent(b(2603))],
        ['71 births later', silent(b(19005))],
      ],
      true,
    ),
  ];
  const rows: Row[] = read(confirm + '/results').rows;
  const checked = results(rows);
  const fresh = [];
  for (const [i, row] of rows.entries()) {
    for (const condition of ['short', 'original'] as const) {
      if (!row[condition].events.length) continue;
      const run: History = read(confirm + '/' + i + '-' + condition);
      if (run.seed !== row.seed || run.digest !== row[condition].digest || run.residual !== 0) {
        throw Error('wrong replay');
      }
      for (const [index, event] of row[condition].events.entries()) {
        const source = 'World ' + (i + 1) + '  /  ' + (condition === 'short' ? 'seasonal' : 'steady food') +
          '  /  case ' + (index + 1);
        fresh.push({ i, index, clips: story(run, event, source) });
      }
    }
  }
  const summary: Score[] = read(dir + '/summary');
  const scores = summarize(dir);
  const forks = [15082, 16377].map((id) => read(dir + '/fork-' + id));
  const geometry = read(dir + '/geometry');
  const rescued = new Set([15082]);
  for (const [i, birth] of always.births.entries()) if (rescued.has(birth.parent)) rescued.add(i);
  const food = [14817, 15082, 17926].map((id) => ({ id, tank: meal(fixed(c(id)), 1, -1) }));
  const measurable = trials.map((t) => ({
    title: t.title,
    side: t.side,
    lanes: t.lanes.map(({ label, tests: [test] }) => ({
      label,
      turn: test.turn,
      readings: test.frames.filter((f) => t.side === -1 ? f.left : f.right).length,
    })),
  }));
  const stable = always.samples.at(-1)!.live.filter((i) => rescued.has(i)).length;
  if (
    forks[0].paths[0].counts.at(-1).family !== stable || forks[0].paths[0].digest !== always.digest ||
    forks[1].paths[0].digest !== normal.digest ||
    forks.some((f) => f.paths.some((r: { residual: number }) => r.residual !== 0))
  ) throw Error('wrong branch');
  const evidence = {
    summary,
    scores,
    forks,
    geometry,
    measurable,
    food: food.map((m) => [m.id, m.tank.eaten]),
    branch: twin.map((i) => ({ id: i, ...always.births[i] })),
  };
  const compact = rows.map((r, i) => ({
    i,
    seed: r.seed,
    short: r.short.events.length,
    original: r.original.events.length,
    started: r.short.origins,
    maintained: r.short.retained,
    alive: r.short.total,
  }));
  const display = {
    founders,
    dev,
    trials,
    fresh,
    food,
    directions,
    counts: checked.counts,
    rows: compact,
    exploratory: summary.map(
      (r) => [r.seed, r.rate, r.lapse, r.total, r.independent.births, r.independent.end, r.memory.end, r.direct.end],
    ),
  };
  return { evidence, display };
}
if (import.meta.main) {
  const [confirm, dir] = argv.slice(2);
  const { evidence, display } = build(confirm, dir);
  const template = readFileSync(new URL('./steering-backup-watch.html', import.meta.url), 'utf8');
  writeFileSync(dir + '/results.json', JSON.stringify(evidence, null, 2) + '\n');
  writeFileSync(dir + '/watch.html', template.replace('__DATA__', () => JSON.stringify(display)));
}
