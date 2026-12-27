/** Recover real families and replay the same movement tests as in memory and gait. */
import { readFileSync, writeFileSync } from 'node:fs';
import { recover } from './steering-contest.ts';
import { cycle, swim } from './steering-gait.ts';
import { bend, carried } from './steering-memory.ts';
import { name } from './steering-retention.ts';
import { chains, type History, type Ability, type analyse } from './steering-retention-score.ts';
import type { branch } from './steering-retention-fork.ts';

type Row = ReturnType<typeof analyse>['summary'];
const [dir] = Deno.args;
const read = (file: string) => JSON.parse(readFileSync(dir + '/' + file + '.json','utf8'));
const rows: Row[] = read('summary');
const forks: ReturnType<typeof branch>[] = [];
function points(net: number[], ability: Ability) {
  if (ability === 'memory') {
    const paths = [-1,1].map(side => {
      const path: number[][] = [];
      bend(net, side, false, path);
      return path.map(([x,y]) => [x - path[0][0], y - path[0][1]]);
    });
    return { passes: carried(net), paths };
  }
  const { frames, digest } = swim(net, 256);
  let x = 0, y = 0;
  const delta = (n: number) => ((n + 32768) & 65535) - 32768;
  const path = frames.map((f,i) => {
    if (i) {
      x += delta(f.x-frames[i-1].x);
      y += delta(f.y-frames[i-1].y);
    }
    return [x,y];
  });
  const lap = cycle(net);
  return { passes: !!lap?.reversing, paths: [path], digest, lap };
}

function replay(run: History, trait: Ability, codes: Set<number>, end: number, root: number, alive: boolean) {
  const ids: number[] = [];
  for (let id = end; id && codes.has(id); id = run.births[id].parent) ids.unshift(id);
  if (ids[0] !== root) throw Error('broken pedigree');
  const { parent, index, value, step } = run.births[root];
  const old = recover(run,parent)[index];
  if (!parent || index < 0 || old === value) throw Error('missing transition');
  const actor = (id: number) => {
    const net = recover(run,id);
    const path = points(net,trait);
    if (path.passes !== codes.has(id)) throw Error('path disagrees with score');
    return { id, step: run.births[id].step, ...path };
  };
  const founder = actor(ancestor(run, root));
  const before = actor(parent), origin = actor(root), last = actor(end);
  const same = (a: unknown,b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const prior = recover(run,root).with(index,old);
  if (!same(prior,recover(run,parent)) || !same(prior.with(index,value),recover(run,root))) throw Error('bad transition');
  const net = recover(run,end);
  const undone = net.with(index,old);
  const restored = undone.with(index,net[index]);
  const undo = { id:end, step:last.step, ...points(undone,trait) };
  const restore = { id:end, step:last.step, ...points(restored,trait) };
  if (!same(restore,last) || !same(restored,net)) throw Error('restoration failed');
  const unchanged = ids.every(id => recover(run,id)[index] === value);
  return { trait, root, step, end, alive, ids, index, old, value, current: net[index], unchanged,
    founder, before, origin, middle: actor(ids[Math.floor(ids.length/2)]), last, undo, restore };
}

function ancestor(run: History, id: number) {
  while (run.births[id].parent) id = run.births[id].parent;
  return id;
}
const cases = [];
for (const [i, row] of rows.entries()) {
  const key = name(row.seed, row.wear, row.rate);
  const run: History = read(key);
  const data: ReturnType<typeof analyse> = read(key+'-score');
  if (run.digest !== row.digest || data.summary.digest !== row.digest) throw Error('wrong record');
  if (row.wear === 2000 && row.rate !== 0.9) {
    const f: ReturnType<typeof branch> = read(key+'-fork');
    if (f.seed !== row.seed || f.mutation !== row.rate || f.races.some(r => r.residual)) throw Error('wrong fork');
    forks.push(f);
  }
  for (const trait of ['rhythm','memory'] as const) {
    const codes = new Set(data[trait]);
    const audit = chains(run,run.births.map((_,id) => codes.has(id)));
    const s = row[trait], final = s.stats.at(-1)!;
    if (JSON.stringify(s) !== JSON.stringify(audit.summary)) throw Error('wrong retention');
    const options = [[final.deepest,final.from],[s.longest,s.start]];
    for (const [j,[end,root]] of options.entries()) {
      if (!end || (j && end === final.deepest)) continue;
      const alive = run.samples.at(-1)!.live.includes(end);
      const scene = replay(run,trait,codes,end,root,alive);
      const history = run.samples.filter(t=>t.step%4000===0).map(t=>t.live.filter(id=>audit.root[id]===root).length);
      cases.push({ row:i, final:!j, history, ...scene });
      console.log(key, trait, j?'ever':'end', root, end, scene.ids.length-1,
        scene.index, scene.old, scene.value, scene.current, scene.unchanged, 'undo', scene.undo.passes);
    }
  }
}
// Descriptive example chosen after tracing the deepest final chain in the old 30% tank.
const old: History = read('s1-w2000-m0.3');
const line: number[] = [];
for (let id = 22795; id !== 2405; id = old.births[id].parent) {
  if (!id) throw Error('not descended from 2405');
  line.unshift(id);
}
if (line.length !== 113 || line[0] !== 2412 || line[18] !== 5733 || line[30] !== 7660 ||
    !old.samples.at(-1)!.live.includes(22795)) throw Error('wrong example');
const pedigree = line.map((id, i) => {
  const net = recover(old,id);
  const tests = [net, net.with(11,0), net.with(13,0), net.with(11,0).with(13,0)];
  const pass = tests.map(n => carried(n));
  if (!pass[0] || (i >= 18 && i < 30 && (!pass[1] || !pass[2] || pass[3]))) throw Error('unexpected response');
  return { id, ...old.births[id], pass, left: tests.map(n => -bend(n,-1,false)),
    inherited: points(net,'memory'), removed: points(net.with(13,0),'memory') };
});
const original = recover(old,5733), parent = recover(old,5706);
if (original.with(11,0).join() !== parent.join() || original[11] !== -16 || original[13] !== 16 ||
    !carried(original.with(11,0).with(11,-16))) throw Error('bad undo');
function show(id: number, remove: number[] = [], restore = false) {
  const net = recover(old,id), changed = net.slice();
  for (const edge of remove) changed[edge] = 0;
  if (restore) for (const edge of remove) changed[edge] = net[edge];
  const shot = { id, step: old.births[id].step, ...points(changed,'memory') };
  if (restore && JSON.stringify(shot.paths) !== JSON.stringify(points(net,'memory').paths)) throw Error('bad restore');
  return shot;
}
const story = {
  pre:show(2405), first:show(2412), parent:show(5706), parentCut:show(5706,[13]), both:show(5733), direct:show(5733,[11]),
  relay:show(5733,[13]), neither:show(5733,[11,13]), restored:show(5733,[11,13],true),
  beforeLoss:show(7076,[13]), loss:show(7660,[13]), last:show(22795),
  lateDirect:show(22795,[11]), onlyLate:show(22795,[13]), lateCut:show(22795,[13,11]), lateRestored:show(22795,[13,11],true)
};
writeFileSync(dir+'/line.json',JSON.stringify(pedigree));
const template = readFileSync(new URL('./steering-retention-watch.html', import.meta.url),'utf8');
writeFileSync(dir+'/watch.html',template.replace('__RETENTION__', JSON.stringify({rows, forks, cases, story, pedigree})));
