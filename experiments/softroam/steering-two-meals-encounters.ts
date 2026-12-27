/** Direct counterfactuals in the unmodified source tank. All neighbors, mutation, wear and random turns stay live. */
import { argv } from 'node:process';
import { PULSE_W, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { type Cue, history, horizon, out, read, replay, samples, save, tileOf } from './steering-two-meals.ts';

export type Mode = 'kept' | 'output' | 'reset' | 'brief' | 'spare' | 'restore';
export function copy(w: SoftRoamWorld): SoftRoamWorld {
  return Object.setPrototypeOf(structuredClone(w), Object.getPrototypeOf(w));
}
export function find(w: SoftRoamWorld, id: number) {
  const c = w.cid.findIndex((i, k) => i === id && !!w.alive[k]);
  if (c < 0) throw Error('missing focal swimmer');
  return c;
}
export function intervene(w: SoftRoamWorld, c: number, e: Cue, mode: Mode, expected?: readonly number[]) {
  const memory = e.route ? w.sigB : w.sigA;
  if (
    w.step !== e.step || !w.alive[c] || w.cid[c] !== e.id || memory[c] !== e.signal || !e.signal ||
    (e.route ? w.sigA : w.sigB)[c] || samples(w, c).some((t) => w.food[t]) || !w.food[e.tile] || tileOf(w, c) === e.tile
  ) throw Error('wrong encounter');
  const n = Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W));
  if (expected) {
    if (!n[31 + e.route] || !n[1 + e.route * 11] || n.join() !== expected.join()) throw Error('wrong controller');
  } else if (n[31 + e.route] !== -16 || n[1 + e.route * 11] !== 63) throw Error('wrong connection');
  if (mode === 'reset') memory[c] = 0;
  if (mode === 'output' || mode === 'restore') w.setPulse(c, n.with(31 + e.route, 0));
  if (mode === 'restore') w.setPulse(c, n);
  if (mode === 'spare') w.setPulse(c, n.with(32 - e.route, 0));
  if (mode === 'brief') w.setPulse(c, n.with(1 + 11 * e.route, 0));
}
export function swim(w: SoftRoamWorld, c: number, e: Cue, mode: Mode, frame?: (world: SoftRoamWorld) => void, expected?: readonly number[]) {
  intervene(w, c, e, mode, expected);
  frame?.(w);
  let focal = 0, all = 0, births = 0, firstBite = 0, firstBirth = 0, seenAgain = 0, dead = 0;
  for (let j = 1; j <= horizon; j++) {
    // Sight at t+j is available only for movement into step t+j+1.
    w.stepOnce();
    if (!dead) {
      const death = w.events.deaths.find((d) => d.cid === e.id);
      if (death) dead = j;
      else if (!w.alive[c] || w.cid[c] !== e.id) throw Error('unobserved death');
      const tile = death ? (death.y >>> 10) * w.size + (death.x >>> 10) : tileOf(w, c);
      const ate = death ? death.ate : w.ateFromGround(c);
      all += ate;
      if (tile === e.tile && ate) {
        focal += ate;
        firstBite ||= j;
      }
      if (w.events.birthParents.includes(e.id)) {
        births++;
        firstBirth ||= j;
      }
      if (!dead && samples(w, c).some((t) => w.food[t])) seenAgain ||= j;
    }
    frame?.(w);
  }
  w.checkInvariants();
  if (w.census().residual !== 0) throw Error('matter');
  return { focal, all, births, firstBite, firstBirth, seenAgain, dead, digest: w.digest() };
}
export type Outcome = ReturnType<typeof swim>;
export type Encounter = Cue & { first: boolean; kept: Outcome; output: Outcome; brief: Outcome; reset: Outcome };
export function measure() {
  const h = history(), pending = new Map<number, number>();
  const cues: Cue[] = read(out + '/cues');
  const seen = new Set<string>(), cases: Encounter[] = [];
  let cursor = 0;
  replay(h, (w) => {
    const due = pending.get(w.step);
    if (due !== undefined) {
      if (due !== w.digest()) throw Error('unmodified fork diverged');
      pending.delete(w.step);
    }
    while (cues[cursor]?.step === w.step) {
      const e = cues[cursor++], key = e.id + ':' + e.route;
      const first = !seen.has(key);
      seen.add(key);
      if (!first && e.origin !== 15082) continue;
      const c = find(w, e.id), before = w.digest();
      const run = (mode: Mode) => swim(copy(w), c, e, mode);
      const kept = run('kept'), after = pending.get(w.step + horizon);
      if (after !== undefined && after !== kept.digest) throw Error('mismatched endpoints');
      pending.set(w.step + horizon, kept.digest);
      cases.push({ ...e, first, kept, output: run('output'), brief: run('brief'), reset: run('reset') });
      if (before !== w.digest()) throw Error('source altered');
      if (cases.length % 250 === 0) console.log('forks', w.step, cases.length);
    }
  });
  if (pending.size || cursor !== cues.length || seen.size !== read(out + '/first').length) {
    throw Error('missing encounters');
  }
  save(out + '/encounters', cases);
  console.log('checked', cases.length, 'including', seen.size, 'first cases');
}
if (import.meta.main && argv[2] === 'measure') measure();
