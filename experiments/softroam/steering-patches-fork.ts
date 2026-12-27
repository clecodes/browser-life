/** Replay the selected birth. Change the future food drops and/or revert the one copy error.
 * Keep all existing food, swimmers, reserves, random keys and subsequent mutations intact. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { PULSE_W, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { foodPatterns, steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { family, habitats, relatives } from './steering-patches-contest.ts';
import { twoRoutes } from './steering-patches-score.ts';
import { pedigree } from './steering-retention-score.ts';
import type { Tank } from './steering-patches.ts';

export const focal = 9937;
const live = (w: SoftRoamWorld) => Array.from(w.alive.keys()).filter((i) => w.alive[i]);
const net = (w: SoftRoamWorld, c: number) => Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W));

function frame(w: SoftRoamWorld) {
  const food = [];
  for (let i = 0; i < w.food.length; i++) if (w.food[i]) food.push([i, w.food[i]]);
  return { step: w.step, food, cells: live(w).map((c) => [w.cid[c], w.x[c], w.y[c]]) };
}
export type Frame = ReturnType<typeof frame>;

export function fork(run: Tank, verifyOnly = false) {
  const { both, at } = relatives(run);
  const recorded = pedigree(run);
  let next = 31;
  function verifyBirths(w: SoftRoamWorld) {
    w.events.births.forEach((slot, i) => {
      const id = w.cid[slot], b = run.births[id];
      if (
        id !== next++ || b.step !== w.step || b.parent !== w.events.birthParents[i] ||
        recorded[id].join() !== net(w, slot).join()
      ) throw Error('birth mismatch ' + id);
    });
  }
  const source = steeringWorld(2, 48, 0.3, true, false, 2000, 'short');
  const film: Frame[][] = [[], []];
  const start = run.births[focal].step;
  while (source.step < start) {
    source.stepOnce();
    verifyBirths(source);
    if (source.step % 128 === 0) source.checkInvariants();
    if (source.step >= 49200 && source.step <= 49320 && !(source.step % 2)) film[0].push(frame(source));
    if (source.step >= start - 20 && !(source.step % 2)) film[1].push(frame(source));
  }
  source.checkInvariants();
  const c = live(source).find((i) => source.cid[i] === focal)!;
  if (net(source, c).join() !== both.join() || !source.events.births.includes(c)) throw Error('missed birth');
  const before = source.digest();
  const races = [];
  for (const pattern of habitats) {
    for (const restored of [true, false]) {
      if (verifyOnly && !(pattern === 'short' && restored)) continue;
      const w = new SoftRoamWorld({ ...source.cfg, patchCycle: foodPatterns[pattern] });
      // Both disk sizes are already cached in the original. Keep the constructor's new frozen schedule.
      const state = structuredClone(source);
      for (const key of Object.keys(state)) {
        if (key !== 'cfg' && key !== 'cycleTiles') Reflect.set(w, key, Reflect.get(state, key));
      }
      if (w.digest() !== before) throw Error('changed source');
      w.setPulse(c, at(9723));
      if (restored) w.setPulse(c, both);
      if ((w.digest() === before) !== restored) throw Error('edit failed');
      const familyIds = new Set([focal]), retained = new Set(restored ? [focal] : []);
      const counts = [];
      let funded = 0;
      while (w.step < run.steps) {
        w.stepOnce();
        if (pattern === 'short' && restored) verifyBirths(w);
        funded += w.events.patches.length;
        if (w.step % 128 === 0) w.checkInvariants();
        w.events.births.forEach((slot, j) => {
          const parent = w.events.birthParents[j];
          if (!familyIds.has(parent)) return;
          familyIds.add(w.cid[slot]);
          if (retained.has(parent)) {
            const n = net(w, slot);
            if (twoRoutes(n, 3) && twoRoutes(n, 4)) retained.add(w.cid[slot]);
          }
        });
        if (w.step % 1000 === 0) {
          const ids = live(w).map((i) => w.cid[i]);
          counts.push({
            step: w.step,
            total: ids.length,
            family: ids.filter((i) => familyIds.has(i)).length,
            retained: ids.filter((i) => retained.has(i)).length,
          });
        }
        if (pattern === 'short' && restored && w.step <= start + 100 && !(w.step % 2)) film[1].push(frame(w));
      }
      w.checkInvariants();
      if (w.census().residual || (pattern === 'short' && restored && w.digest() !== run.digest)) {
        throw Error('bad replay');
      }
      const row = {
        pattern,
        restored,
        counts,
        births: familyIds.size - 1,
        funded,
        digest: w.digest(),
        residual: w.census().residual,
      };
      console.log(pattern, restored, row.births, counts.at(-1), row.digest);
      races.push(row);
    }
  }
  if (next !== run.births.length) throw Error('incomplete replay');
  return { start, before, races, film };
}
export type Fork = ReturnType<typeof fork>;
if (import.meta.main) {
  const dir = argv[2];
  const run = JSON.parse(readFileSync(dir + '/' + family + '.json', 'utf8'));
  if (argv[3] === 'verify') {
    const original: Fork = JSON.parse(readFileSync(dir + '/fork.json', 'utf8'));
    const replay = fork(run, true);
    if (JSON.stringify({ ...original, races: original.races.slice(0, 1) }) !== JSON.stringify(replay)) {
      throw Error('restored path or footage changed');
    }
    console.log('Verified every birth and film frame.');
  } else writeFileSync(dir + '/fork.json', JSON.stringify(fork(run)), { flag: 'wx' });
}
