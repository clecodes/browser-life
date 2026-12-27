/** Selected development encounter, replayed from the same physical state. See RETURN.md. */
import { readFileSync, writeFileSync } from 'node:fs';
import { PULSE_W, SOFT_U, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { recover } from './steering-contest.ts';
import type { RecordRun } from './steering.ts';

const [dir] = Deno.args;
const run: RecordRun = JSON.parse(readFileSync(`${dir}/s1-trace.json`, 'utf8'));
if (!run.trace || run.seed !== 1 || run.digest !== 1641374303 || run.steps !== 96000) throw Error('wrong development history');
const target = 2818, start = 15175, end = 15248, lost = 15202;
const inherited = recover(run, target);
const parent = recover(run, run.births[2412].parent);
const undo = inherited.slice();
undo[13] = parent[13];
if (undo[13] !== 0 || inherited[13] !== 16 || parent.some((x, i) => i !== 16 && undo[i] !== x)) throw Error('wrong family');

const source = steeringWorld(1, 48, 0.3, true);
function advance(w: SoftRoamWorld, to: number) {
  while (w.step < to) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
  }
  w.checkInvariants();
}
function fork(): SoftRoamWorld {
  const copy = Object.setPrototypeOf(structuredClone(source), Object.getPrototypeOf(source));
  if (source.digest() !== copy.digest()) throw Error('fork changed world');
  return copy;
}

// Also reproduce the counterexample from the notes. This earlier swimmer sees the food again after the reset.
advance(source, 13216);
const recovered = fork();
const other = source.cid.findIndex((id, i) => id === 2903 && source.alive[i] !== 0);
function seesFood(w: SoftRoamWorld) {
  return [-128, 128].some(a => w.food[w.foodSampleTile(other, w.heading[other] + a)] > 0);
}
if (other < 0 || seesFood(source) || source.sigB[other] !== 127) throw Error('wrong reset point');
recovered.sigB[other] = 0;
advance(recovered, 13217);
if (!seesFood(recovered)) throw Error('expected a second reading');
for (const world of [source, recovered]) {
  advance(world, 13240);
  if (!world.events.birthParents.includes(2903)) throw Error('expected a daughter with and without reset');
}
console.log('2903 sensed food again at 13217 after clearing B. Both swims produced a daughter at 13240.');

advance(source, start);
const c = source.cid.findIndex((id, slot) => id === target && source.alive[slot] !== 0);
if (c < 0 || inherited.some((x, i) => x !== source.pulseW[c * PULSE_W + i])) throw Error('wrong swimmer');
const before = source.digest();
if (before !== 1872130756) throw Error('selected world changed before the encounter');
const left = 23, top = 49, side = 11;
function encounter(arm: 'actual' | 'clear' | 'undo' | 'restore') {
  // The actual run continues without a copy. In a fork, copy all arrays, including prior signals and the world's counters.
  const w = arm === 'actual' ? source : fork();
  if (arm === 'undo' || arm === 'restore') w.setPulse(c, undo);
  if (arm === 'restore') w.setPulse(c, inherited);
  const frames = [], births = [];
  let daughter = -1;
  const x = (slot: number) => w.x[slot] - left * SOFT_U;
  const y = (slot: number) => w.y[slot] - top * SOFT_U;
  for (;;) {
    if (!w.alive[c] || w.cid[c] !== target) throw Error('lost swimmer');
    if (w.step === lost && (arm === 'clear' || arm === 'restore')) {
      const saved = w.sigB[c];
      w.sigB[c] = 0;
      if (arm === 'restore') w.sigB[c] = saved;
    }
    w.checkInvariants();
    if (w.step > start && w.events.birthParents.includes(target)) {
      births.push(w.step);
      daughter = w.cid[w.events.births[w.events.birthParents.indexOf(target)]];
    }
    const points = [], food = [];
    for (let i = 0; i < w.cap; i++) if (w.alive[i] && i !== c && x(i) >= -SOFT_U && y(i) >= -SOFT_U &&
      x(i) <= (side + 1) * SOFT_U && y(i) <= (side + 1) * SOFT_U) points.push(x(i), y(i));
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const n = w.food[(j + top) * w.size + i + left];
      if (n) food.push(i, j, n);
    }
    const samples = [-128, 128].map(angle => {
      const tile = w.foodSampleTile(c, w.heading[c] + angle);
      return [tile % w.size - left, Math.floor(tile / w.size) - top, w.food[tile]];
    });
    const d = daughter < 0 ? -1 : w.cid.indexOf(daughter);
    frames.push({ step: w.step, x: x(c), y: y(c), heading: w.heading[c], trace: w.sigB[c], store: w.store[c],
      daughter: d >= 0 && w.alive[d] ? [x(d), y(d)] : null,
      births: births.length, samples, points, food });
    if (w.step === end) break;
    w.stepOnce();
  }
  console.log(arm, before, w.digest(), births, frames[0].store, w.store[c]);
  return { arm, frames, births, after: w.digest() };
}
const clear = encounter('clear'), revert = encounter('undo'), restore = encounter('restore'), actual = encounter('actual');
if (actual.after !== restore.after || JSON.stringify(actual.frames) !== JSON.stringify(restore.frames)) throw Error('restoration failed');
if (JSON.stringify(actual.frames.slice(0, lost - start)) !== JSON.stringify(clear.frames.slice(0, lost - start))) throw Error('early divergence');
const seen = actual.frames.filter(f => f.samples.some(s => s[2]));
if (seen.length !== 7 || seen.some((f, i) => f.step !== 15195 + i || !f.samples[0][2] || f.samples[1][2] ||
  f.samples[0][0] !== 5 || f.samples[0][1] !== 5)) throw Error('unexpected readings');
const bite = actual.frames.find((f, i, a) => i > 0 && f.store > a[i - 1].store);
if (bite?.step !== 15215 || Math.floor(bite.x / SOFT_U) !== 5 || Math.floor(bite.y / SOFT_U) !== 5 ||
  actual.frames[lost - start].trace !== 127 || clear.frames[lost - start].trace !== 0) throw Error('unexpected signal or meal');
if (actual.after !== 3711336400 || actual.births.join() !== '15223' || clear.births.length || revert.births.length ||
  [clear, revert].some(t => t.frames.some((f, i) => i && f.store > t.frames[i - 1].store))) throw Error('encounter changed');
const clip = { target, start, end, lost, side, left, top, before, tracks: [actual, clear, revert, restore] };
advance(source, run.steps);
if (source.digest() !== run.digest) throw Error('history changed');
const template = readFileSync(new URL('./steering-return.html', import.meta.url), 'utf8');
writeFileSync(`${dir}/clip.json`, JSON.stringify(clip));
writeFileSync(`${dir}/return.html`, template.replace('__CLIP__', JSON.stringify(clip)));
