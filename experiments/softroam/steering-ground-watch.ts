/** Pack the actual and standardized paths, including comparisons that went against the hypothesis. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { RecordRun } from './steering.ts';
import { recover } from './steering-contest.ts';
import { swim } from './steering-gait.ts';

const [dir] = Deno.args;
const load = (name: string) => JSON.parse(readFileSync(dir + '/' + name + '.json', 'utf8'));
const run: RecordRun = load('s2-ground-m0.6');
const summary = load('summary');
const tank = load('tank');
const dry = (id: number, store = 60, undo = false) => {
  const net = recover(run, id);
  if (undo) net[11] = recover(run, 6373)[11];
  return swim(net, 144, 0, store).frames.map(f => [f.x - 32000, f.y - 33280, f.h]);
};
const isolated = [6, 3745, 3755, 6373, 6443, 12062, 16553].map(id => ({
  id, store: [35, 60, 105].map(s => dry(id, s)), ...(id === 16553 && { undo: dry(id, 60, true) }),
}));
const brake = load('contest-brake'), constant = load('contest-constant');
const bites = [brake.rare, brake.resident, constant.resident].map(net =>
  swim(net, 36, 48).frames.map(f => [f.x - 32000, f.y - 33280, f.h, f.food, f.ate]));
if (tank[0].id !== 6443 || tank[1].id !== 16553) throw Error('missing tank scenes');
const scenes = tank.map((scene: { id: number; start: number; actual: Track; undo: Track; restored: number }) => {
  if (scene.actual.after !== scene.restored || scene.start !== run.births[scene.id].step) throw Error('bad film provenance');
  return [scene.actual, scene.undo].map(side => {
    let intake = 0;
    const xs = side.frames.map(f => f.x), ys = side.frames.map(f => f.y);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const within = (x: number, y: number) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) < (scene.id === 6443 ? 10 : 8) * 1024;
    return side.frames.map((f, i) => {
      const points = [], patches = [];
      const { neighbours: other, food } = f;
      const daughter = side.births.find(b => b.step <= scene.start + i)?.id;
      for (let j = 0; j < other.length; j += 3) if (within(other[j], other[j+1])) {
        points.push(other[j], other[j+1], +(other[j+2] === daughter));
      }
      for (let j = 0; j < food.length; j += 3) if (within(food[j], food[j+1])) {
        patches.push(food[j], food[j+1], food[j+2]);
      }
      intake += f.ate;
      return [f.x, f.y, f.h, intake, f.ate, points, patches, daughter ?? 0];
    });
  });
});
type Track = { after: number; births: { step: number; id: number }[];
  frames: { x: number; y: number; h: number; ate: number; neighbours: number[]; food: number[] }[] };
const template = readFileSync(new URL('./steering-ground-watch.html', import.meta.url), 'utf8');
const evidence = { isolated, scenes, bites, contests: summary.contests, worlds: summary.worlds };
writeFileSync(dir + '/watch.html', template.replace('__FILM__', JSON.stringify(evidence)));
