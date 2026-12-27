/** Change the risk for the entire tank only after the animals of interest have evolved.
 * No founder replacement. Mutations continue. Count descendants only through an unbroken chain. */
import { readFileSync, writeFileSync } from 'node:fs';
import { PULSE_W, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { carried } from './steering-memory.ts';
import { cycle } from './steering-gait.ts';
import { name, risks } from './steering-retention.ts';
import type { History } from './steering-retention-score.ts';

export function changeRisk(w: SoftRoamWorld, wear: number) {
  // Keep the new constructor's config and its derived wear threshold. Copy all state in one
  // structured clone so internal aliases survive. No changes to the running tank or kernel.
  const out = new SoftRoamWorld({ ...w.cfg, life: wear || undefined });
  const state = structuredClone(w);
  if (!Object.hasOwn(state, 'wearQ32') || !Object.hasOwn(out, 'wearQ32')) throw Error('expected wear threshold');
  for (const key of Object.keys(state)) if (key !== 'cfg' && key !== 'wearQ32') {
    Reflect.set(out, key, Reflect.get(state, key));
  }
  out.checkInvariants();
  if (out.digest() !== w.digest()) throw Error('changed state');
  return out;
}

export function branch(run: History) {
  const { seed, mutation } = run;
  if (run.wear !== undefined || run.ground || !run.trace || run.residual ||
      ![1,2].includes(seed) || ![0.3,0.6].includes(mutation)) throw Error('expected incumbent');
  const start = mutation === 0.3 ? 24000 : 48000;
  const end = start + 24000;
  const tank = steeringWorld(seed, 48, mutation, true);
  while (tank.step < start) {
    tank.stepOnce();
    if (!(tank.step % 128)) tank.checkInvariants();
  }
  tank.checkInvariants();
  const before = tank.digest();
  const live = (w: SoftRoamWorld) => Array.from(w.alive.keys()).filter(c => w.alive[c]);
  const net = (w: SoftRoamWorld, c: number) => Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W));
  const source = live(tank).map(c => ({ id: tank.cid[c], weights: net(tank, c) }));
  const census = (step: number) => run.samples.find(s => s.step === step)!.live;
  if (source.map(s => s.id).sort((a,b) => a-b).join() !== census(start).join()) throw Error('wrong fork');
  const races = risks.map(wear => {
    const w = changeRisk(tank, wear);
    const memory = new Map<number,number>(), rhythm = new Map<number,number>();
    for (const { id, weights } of source) {
      if (carried(weights)) memory.set(id, 0);
      if (cycle(weights)?.reversing) rhythm.set(id, 0);
    }
    const counts = (ids: number[], chain: Map<number,number>) => {
      const depths = ids.filter(i => chain.has(i)).map(i => chain.get(i)!);
      return { old: depths.filter(d => !d).length, descendants: depths.filter(Boolean).length, depth: Math.max(0, ...depths) };
    };
    const snapshots = [];
    let births = 0;
    for (;;) {
      if (w.step % 128 === 0) w.checkInvariants();
      if (w.step % 1000 === 0) {
        const ids = live(w).map(c => w.cid[c]).sort((a,b) => a-b);
        if (wear === 2000 && ids.join() !== census(w.step).join()) throw Error('control diverged');
        snapshots.push({ step: w.step, total: ids.length, memory: counts(ids, memory), rhythm: counts(ids, rhythm) });
      }
      if (w.step === end) break;
      w.stepOnce();
      w.events.births.forEach((c, j) => {
        const p = w.events.birthParents[j], id = w.cid[c];
        births++;
        if (wear === 2000 && (run.births[id].parent !== p || run.births[id].step !== w.step)) throw Error('changed birth');
        if (memory.has(p) && carried(net(w,c))) memory.set(id, memory.get(p)! + 1);
        if (rhythm.has(p) && cycle(net(w,c))?.reversing) rhythm.set(id, rhythm.get(p)! + 1);
      });
    }
    w.checkInvariants();
    if (tank.digest() !== before) throw Error('fork changed source');
    return { wear, births, snapshots, digest: w.digest(), residual: w.census().residual };
  });
  return { seed, mutation, start, end, before, races };
}

if (import.meta.main) {
  const [dir, s, m] = Deno.args;
  const path = dir + '/' + name(+s, 2000, +m);
  const data = branch(JSON.parse(readFileSync(path + '.json','utf8')));
  writeFileSync(path + '-fork.json',JSON.stringify(data));
  console.log(s, m, data.races.map(r => [r.wear, r.snapshots[0], r.snapshots.at(-1)]));
}
