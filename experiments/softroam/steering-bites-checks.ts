/** Replay the earliest inherited reversals and selected departures. All manipulation is in shadow tanks. */
import { strict as assert } from 'node:assert';
import { argv } from 'node:process';
import { type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { deposits, jobs, read, type Record, save, type Score, tank } from './steering-bites.ts';
import { edit, type Mode } from './steering-uturn-score.ts';
import { recover } from './steering-contest.ts';
import { samples, tileOf } from './steering-two-meals.ts';
import { copy, find } from './steering-two-meals-encounters.ts';

type Back = Score['returns'][number];
type Turn = Omit<Score['turns'][number], 'children' | 'living'>;
export type Experiment = Back | Turn;
export type Arm = Mode | 'moved';
export const stepOf = (e: Experiment) => 'first' in e ? e.first : e.start;
export function change(w: SoftRoamWorld, e: Experiment, mode: Arm, n: number[], old: number[]) {
  assert.equal(w.step, stepOf(e));
  const c = find(w, e.id);
  if (mode === 'moved') {
    assert('tile' in e && tileOf(w, c) === e.tile && w.food[e.tile] === e.left);
    w.food[e.tile] = 0;
    w.food[e.tile ^ 32] += e.left;
  } else edit(w, c, mode, n, old);
}
function follow(src: SoftRoamWorld, e: Experiment, mode: Arm, n: number[], old: number[]) {
  const w = copy(src), c = find(w, e.id), visits: number[] = [], births: number[] = [], times: number[] = [];
  change(w, e, mode, n, old);
  const stamp = new Uint32Array(4096);
  let firstAmount = 0, reached = 0;
  let max = 0, blank = 0, net = 0, sight = 0, dead = 0, off = 0, ate = 0, returned = 0;
  for (let k = 1; k <= 170; k++) {
    const prev = w.heading[c];
    w.stepOnce();
    if (!dead && (!w.alive[c] || w.cid[c] !== e.id)) dead = k;
    if (!dead) {
      const amt = w.ateFromGround(c);
      ate += amt;
      if ('tile' in e) {
        if (tileOf(w, c) !== e.tile) off++;
        else {
          if (off >= 8 && amt && !stamp[e.tile]) {
            firstAmount ||= amt;
            visits.push(k);
            returned += amt;
          }
          off = 0;
        }
      } else if (k <= 60) {
        net += e.side * (((w.heading[c] - prev + 1536) & 1023) - 512);
        max = Math.max(max, net);
        if (max >= 384) reached ||= k;
        if (!sight) {
          blank = Math.max(blank, net);
          if (samples(w, c).some((t) => w.food[t])) sight = k;
        }
      }
    }
    if ('tile' in e) deposits(w, stamp);
    w.events.birthParents.forEach((id, j) => {
      if (id === e.id) {
        births.push(w.cid[w.events.births[j]]);
        times.push(k);
      }
    });
    if (k % 32 === 0) w.checkInvariants();
  }
  w.checkInvariants();
  assert.equal(w.census().residual, 0);
  return {
    dead,
    firstAmount,
    reached,
    ate,
    max,
    blank,
    sight,
    visits,
    returned,
    births,
    times,
    digest: w.digest(),
  };
}
function test(w: SoftRoamWorld, t: Record, e: Experiment) {
  const m = t.births[e.root], old = recover(t, m.parent), n = recover(t, e.id);
  assert.deepEqual(n, recover(t, e.root));
  assert.deepEqual(old, n.with(m.index, old[m.index]));
  const play = (mode: Arm) => follow(w, e, mode, n, old);
  const intact = play('intact'), undo = play('undo'), repair = play('repair'), clear = play('clear');
  assert.deepEqual(intact, repair);
  const fixed = play('fixed'), fixedUndo = play('fixedUndo');
  const moved = 'tile' in e ? play('moved') : null;
  if ('tile' in e) {
    assert.equal(intact.visits[0], e.step - e.first);
    assert.equal(intact.firstAmount, e.amount);
  } else assert(intact.max >= 384 && intact.blank >= 256);
  const loses = (a: typeof intact, b: typeof intact) =>
    'tile' in e
      ? a.visits.length > 0 && !b.visits.length && (!b.dead || b.dead > a.visits[0])
      : a.max >= 384 && a.blank >= 256 && b.max < 384 && (!b.dead || b.dead > 60);
  const genetic = loses(intact, undo), kept = genetic && loses(fixed, fixedUndo);
  const lostBirth = (a: typeof intact, b: typeof intact) => {
    const event = 'tile' in e ? a.visits[0] : a.reached;
    return !!event && a.times.some((t) => t >= event) && !b.births.length && !b.dead;
  };
  const payoff = kept && lostBirth(intact, undo) && lostBirth(fixed, fixedUndo);
  return { e, m, n, old, intact, undo, clear, repair, fixed, fixedUndo, moved, genetic, kept, payoff };
}
export type Test = ReturnType<typeof test>;
export function select(s: Score) {
  const events: Experiment[] = s.turns.slice(0, 12);
  // Give each returning lineage a chance, then include the earliest returns with a later birth.
  const options = s.returns.filter((e) => e.root && e.root !== e.id && e.children.length > 0);
  const seen = new Set<number>();
  for (const e of options) {
    if (!seen.has(e.root)) {
      events.push(e);
      seen.add(e.root);
    }
  }
  for (const e of options.slice(0, 12)) if (!events.includes(e)) events.push(e);
  return events.sort((a, b) => stepOf(a) - stepOf(b) || a.id - b.id);
}
export function check(j: number) {
  const t: Record = read('tank-' + j), s: Score = read('score-' + j);
  const { seed, bite } = jobs[j];
  assert.equal(t.seed, seed);
  assert.equal(t.bite, bite);
  assert.equal(t.digest, s.info.digest);
  const list = select(s), rows: Test[] = [];
  if (!list.length) return rows;
  const w = tank(seed, bite), endpoints = new Map<number, number>();
  let i = 0;
  while (w.step < stepOf(list.at(-1)!) + 170) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    if (endpoints.has(w.step)) assert.equal(w.digest(), endpoints.get(w.step));
    while (i < list.length && stepOf(list[i]) === w.step) {
      const item = test(w, t, list[i++]);
      const end = w.step + 170, digest = item.intact.digest;
      assert.equal(endpoints.get(end) ?? digest, digest);
      endpoints.set(end, digest);
      rows.push(item);
    }
  }
  assert.equal(i, list.length);
  w.checkInvariants();
  return rows;
}
if (import.meta.main) {
  const j = Number(argv[2]), r = check(j);
  save('checks-' + j, r);
  console.log(j, r.length, r.filter((v) => v.kept).length, r.filter((v) => v.payoff).map((v) => v.e.id));
}
