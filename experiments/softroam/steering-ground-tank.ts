/** Replay actual births in the selected development history. Stop the camera if the subject dies.
 * The original, the single-weight reversion and its restoration all start from the same state. */
import { readFileSync, writeFileSync } from 'node:fs';
import { PULSE_W, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import type { RecordRun } from './steering.ts';
import { recover } from './steering-contest.ts';

const [dir] = Deno.args;
const run: RecordRun = JSON.parse(readFileSync(dir + '/s2-ground-m0.6.json', 'utf8'));
if (run.digest !== 3118857240 || !run.trace || !run.ground) throw Error('wrong development history');
const w = steeringWorld(2, 48, 0.6, true, true);

function advance(step: number) {
  while (w.step < step) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
  }
  w.checkInvariants();
}

function scene(id: number, duration: number) {
  advance(run.births[id].step);
  const c = w.cid.findIndex((v, i) => v === id && !!w.alive[i]);
  const before = w.digest();
  const network = recover(run, id);
  const original = recover(run, 6373)[11];
  if (c < 0 || network[11] !== 32 || original !== 16 ||
      network.some((v, j) => v !== w.pulseW[c * PULSE_W + j])) throw Error('unexpected network');
  const film = (arm: 'actual' | 'undo' | 'restore') => {
    const fork: SoftRoamWorld = Object.setPrototypeOf(structuredClone(w), Object.getPrototypeOf(w));
    if (fork.digest() !== before) throw Error('bad copy');
    if (arm !== 'actual') fork.pulseW[c * PULSE_W + 11] = original;
    if (arm === 'restore') fork.pulseW[c * PULSE_W + 11] = network[11];
    const frames = [], births = [];
    for (let i = 0; i <= duration; i++) {
      if (i) fork.stepOnce();
      fork.checkInvariants();
      if (!fork.alive[c] || fork.cid[c] !== id) throw Error('shorten the camera window');
      const j = fork.events.birthParents.indexOf(id);
      if (i && j >= 0) births.push({ step: fork.step, id: fork.cid[fork.events.births[j]] });
      const food = [], neighbours = [];
      // Wrap relative to birth, including patches across a seam. All bodies still interact.
      const local = (v: number, origin: number) => ((v - origin + 98304) % 65536) - 32768;
      const x = (v: number) => local(v, w.x[c]), y = (v: number) => local(v, w.y[c]);
      for (let t = 0; t < fork.n; t++) if (fork.food[t]) {
        const dx = x((t % 64) * 1024), dy = y((t >>> 6) * 1024);
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= 18 * 1024) food.push(dx, dy, fork.food[t]);
      }
      for (let s = 0; s < fork.cap; s++) if (fork.alive[s] && s !== c) {
        const dx = x(fork.x[s]), dy = y(fork.y[s]);
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= 18 * 1024) neighbours.push(dx, dy, fork.cid[s]);
      }
      frames.push({ x: x(fork.x[c]), y: y(fork.y[c]), h: fork.heading[c], store: fork.store[c],
        ate: i ? fork.ateFromGround(c) : 0, a: fork.sigA[c], b: fork.sigB[c], neighbours, food });
    }
    return { frames, births, after: fork.digest() };
  };
  const actual = film('actual'), undo = film('undo'), restore = film('restore');
  if (JSON.stringify(actual) !== JSON.stringify(restore) || w.digest() !== before) throw Error('failed restoration');
  advance(w.step + duration);
  if (actual.after !== w.digest()) throw Error('disagrees with uninterrupted world');
  for (const side of [actual, undo]) console.log(id, side.births, side.frames.reduce((n, f) => n + f.ate, 0), side.after);
  return { id, before, start: run.births[id].step, actual, undo, restored: restore.after };
}

const scenes = [scene(6443, 180), scene(16553, 280)];
advance(run.steps);
if (w.digest() !== run.digest) throw Error('world changed');
writeFileSync(dir + '/tank.json', JSON.stringify(scenes));
