/**
 * A selected encounter on seed 2. Rerun from the beginning for each intervention. No frozen neighbours.
 * deno run -A --no-lock experiments/softroam/steering-replay.ts runs/softroam/turn
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { PULSE_W, softPulseStill } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { recover } from './steering-contest.ts';
import type { RecordRun } from './steering.ts';

const [dir] = Deno.args;
const run: RecordRun = JSON.parse(readFileSync(`${dir}/s2-turn48-m0.3.json`, 'utf8'));
if (run.digest !== 2912212495 || run.seed !== 2 || run.turn !== 48 || run.mutation !== 0.3 || run.steps !== 24000) throw Error('wrong source run');
const target = 1528, start = 7770, end = 7900, left = 19, top = 15;
const inherited = recover(run, target);
const ancestor = recover(run, 1373);
if (inherited.some((v, i) => i === 34 ? v !== 16 || ancestor[i] !== 0 : v !== ancestor[i])) throw Error('wrong mutation');

function encounter(arm: 'actual' | 'ancestor' | 'revert' | 'restore') {
  const w = steeringWorld(run.seed, run.turn, run.mutation);
  for (let i = 0; i < start; i++) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
  }
  const slot = w.cid.findIndex((id, i) => w.alive[i] !== 0 && id === target);
  if (slot < 0 || inherited.some((v, i) => w.pulseW[slot * PULSE_W + i] !== v)) throw Error('wrong swimmer');
  const before = w.digest();
  if (before !== 2734757909) throw Error('selected encounter changed before intervention');
  if (arm === 'ancestor') w.setPulse(slot, softPulseStill());
  if (arm === 'revert' || arm === 'restore') w.setPulse(slot, ancestor);
  if (arm === 'restore') w.setPulse(slot, inherited);
  const frames = [];
  const daughters: { step: number; cid: number }[] = [];
  for (;;) {
    w.checkInvariants();
    if (!w.alive[slot] || w.cid[slot] !== target) throw Error('lost swimmer');
    if (w.step > start) w.events.birthParents.forEach((id, j) => {
      if (id === target) daughters.push({ step: w.step, cid: w.cid[w.events.births[j]] });
    });
    // Fixed 18 x 16 crop. Only the selected cell is bright. Other bodies remain in the tank.
    const points = [];
    for (let c = 0; c < w.cap; c++) if (w.alive[c] && c !== slot) {
      const x = w.x[c] - left * 1024, y = w.y[c] - top * 1024;
      if (x >= -1024 && x < 19 * 1024 && y >= -1024 && y < 17 * 1024) points.push(x, y);
    }
    const food = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 18; x++) {
      const n = w.food[(y + top) * w.size + x + left];
      if (n) food.push(x, y, n);
    }
    frames.push({ x: w.x[slot] - left * 1024, y: w.y[slot] - top * 1024, points, food, births: daughters.length });
    if (w.step === end) break;
    w.stepOnce();
  }
  const after = w.digest();
  console.log(arm, before, after, daughters, w.store[slot], w.x[slot]/1024, w.y[slot]/1024);
  if (arm === 'actual') {
    while (w.step < run.steps) {
      w.stepOnce();
      if (w.step % 128 === 0) w.checkInvariants();
    }
    w.checkInvariants();
    if (w.digest() !== run.digest) throw Error('replay does not match recorded run');
  }
  return { arm, before, after, daughters, frames };
}
const actual = encounter('actual'), revert = encounter('revert'), founder = encounter('ancestor'), restored = encounter('restore');
if ([founder, revert, restored].some(r => r.before !== actual.before) || restored.after !== actual.after ||
  JSON.stringify(restored.frames) !== JSON.stringify(actual.frames)) throw Error('restoration failed');
const clip = JSON.stringify({ target, start, end, tracks: [founder, revert, actual] });
const template = readFileSync(new URL('./steering-replay.html', import.meta.url), 'utf8');
writeFileSync(`${dir}/replay.html`, template.replace('__ENCOUNTER__', clip));
