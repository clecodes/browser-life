/** Package all paired encounters and the four observation times into a standalone viewer. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Encounter } from './steering-encounters.ts';
import type { RecordRun } from './steering.ts';
import { recover } from './steering-contest.ts';
import { bend, carried } from './steering-memory.ts';

const [dir, pilot] = Deno.args;
const read = (name: string) => JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf8'));
const template = readFileSync(new URL('./steering-memory-watch.html', import.meta.url), 'utf8');
const summary = pilot === 'pilot' ? null : read('summary');
const rows: { seed: number }[] = summary ? summary.rows : [{ seed: 1 }];
// Display an example of how a response arose. Selection is explicit and has no role in any score.
const families = rows.map(({ seed }) => {
  const run: RecordRun = read(summary ? 's' + seed + '-feedback' : '../return/s1-trace');
  const live = run.samples.find(s => s.step === 24000)!.live;
  if (!live.length) return null;
  const survivor = live.find(c => carried(recover(run, c))) ?? live[0];
  const lineage = [];
  for (let id = survivor; id; id = run.births[id].parent) {
    const { index, parent, step } = run.births[id];
    if (parent && index < 0) continue;
    const net = recover(run, id);
    const empty = bend(net, 0, false);
    const paths = [-1, 1].map(side => {
      const kept: number[][] = [], cleared: number[][] = [];
      const full = side * bend(net, side, false, kept);
      const reset = side * bend(net, side, true, cleared);
      return { kept, cleared, margin: full - Math.max(0, side * empty, reset) };
    });
    const pass = paths.every(p => p.margin >= 256);
    if (pass !== carried(net)) throw Error('trajectory and test disagree');
    lineage.push({ id, step, index, old: parent ? recover(run, parent)[index] : 0, value: net[index], paths, pass });
  }
  lineage.reverse();
  const first = lineage.find(m => m.pass)?.id;
  const descendants = new Set<number>();
  if (first) {
    descendants.add(first);
    run.births.forEach((b, id) => { if (descendants.has(b.parent)) descendants.add(id); });
  }
  const history = run.samples.filter(s => s.step && s.step % 24000 === 0).map(s => {
    const family = s.live.filter(id => descendants.has(id));
    return { size: family.length, passing: family.filter(id => carried(recover(run, id))).length, total: s.live.length };
  });
  return { seed, survivor, lineage, first, history };
});
const cases = rows.flatMap(({ seed }, world) => {
  const events: Encounter[] = read(summary ? 's' + seed + '-encounters' : 'pilot-cases');
  const name = 's' + seed + '-endings';
  const endings: { id: number; before: number; kept?: Encounter['kept']['terminal']; cleared?: Encounter['cleared']['terminal'] }[] =
    summary && existsSync(dir + '/' + name + '.json') ? read(name) : [];
  return events.map((e, i) => {
    const ending = endings.find(t => t.id === e.id && t.before === e.before);
    const paths = (['kept', 'cleared'] as const).map(key => {
      const path = e[key], death = path.terminal ?? ending?.[key];
      const frames = path.frames.map(f => [f.x, f.y, f.h, f.food, +f.sensing, f.bites, f.births]);
      if (frames.length < 37 && !death) throw Error('missing terminal point, run steering-memory-endings.ts');
      if (death) frames.push([death.x, death.y, 0, death.food, 0, path.bites, path.births]);
      return { food: path.bites, live: path.frames.length, frames };
    });
    return { world, seed, i, id: e.id, step: e.step, tile: e.tile, left: e.left, paths };
  });
});
if (!cases.length) throw Error('No encounters to display');
writeFileSync(dir + (summary ? '/watch.html' : '/pilot.html'),
  template.replace('__EVIDENCE__', JSON.stringify({ cases, summary, families })));
console.log('Packaged', cases.length, 'encounters');
