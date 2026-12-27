/** Observers only. The world never sees these decisions. */
import { strict as assert } from 'node:assert';
import { type PatchRefill, PULSE_W, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { traits } from './steering-refills.ts';
import { rate, run, schedule, type Travel } from './steering-travel.ts';
import { samples } from './steering-two-meals.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { contest } from './steering-contest.ts';
import { wins } from './steering-two-meals-contest.ts';
import previous from './steering-travel-results.json' with { type: 'json' };

export const original = previous.checks.find((c) => c.root === 14729)!;
assert.equal(original.mutation.parent, 14561);
assert.deepEqual(original.innovator.with(1, 63), original.previous);
export const full = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
export const refill = schedule(-2);
export const world = (seed: number, rule: PatchRefill = refill) =>
  steeringWorld(seed, 48, .3, true, false, 2000, 'short', 1, rule);
export function race(
  seed: number,
  offset: number,
  a: number[],
  b: number[],
  rule: PatchRefill = refill,
) {
  const swim = (x: number[], y: number[]) =>
    contest(seed, x, y, offset, 4000, 48, true, false, 2000, 'short', 1, rule);
  const match = (x: number[], y: number[]) => {
    const pair = { test: swim(x, y), neutral: swim(y, y) };
    for (const r of Object.values(pair)) assert.equal(r.residual, 0);
    return { ...pair, won: wins(pair) };
  };
  const natural = match(a, b);
  const fixed = full(a).join() === a.join() && full(b).join() === b.join() ? natural : match(full(a), full(b));
  return {
    seed,
    offset,
    rule,
    a,
    b,
    natural,
    fixed,
    won: natural.won && fixed.won,
  };
}
const delta = (h: number, last: number) => ((h - last + 1536) & 1023) - 512;
type Attempt = {
  start: number;
  side: number;
  a: number;
  b: number;
  turn: number;
  quarter: number;
};
export class Track {
  private last = 0;
  private side = 0;
  private pending: Attempt[] = [];
  update(
    step: number,
    h: number,
    l: number,
    r: number,
    a: number,
    b: number,
    end: number,
  ) {
    const change = delta(h, this.last);
    this.last = h;
    for (let j = 0; j < this.pending.length;) {
      const q = this.pending[j];
      q.turn += q.side * change;
      if (!q.quarter && q.turn >= 256) q.quarter = step;
      if (q.turn >= 384) return { ...q, finish: step };
      if (step - q.start >= 60 || (!q.quarter && (l || r))) {
        this.pending.splice(j, 1);
      } else j++;
    }
    if (this.side && !l && !r && (a || b) && step + 170 <= end) {
      this.pending.push({
        start: step,
        side: this.side,
        a,
        b,
        turn: 0,
        quarter: 0,
      });
    }
    this.side = l && !r ? -1 : r && !l ? 1 : 0;
  }
}
export type Hit = NonNullable<ReturnType<Track['update']>> & {
  id: number;
  root: number;
  paired: boolean;
  child: number;
};
export function replay(t: Travel, see: (w: SoftRoamWorld) => void) {
  const w = world(t.seed, t.patchRefill);
  assert.equal(w.digest(), t.initial);
  while (w.step < t.steps) {
    w.stepOnce();
    if (!(w.step % 128)) w.checkInvariants();
    see(w);
  }
  w.checkInvariants();
  assert.equal(w.digest(), t.digest);
  assert.equal(w.census().residual, 0);
}
export function scan(t: Travel) {
  const { nets, masks } = traits(t);
  assert(!masks.slice(0, 31).some(Boolean));
  const roots = new Int32Array(nets.length),
    gains: number[] = [],
    exact: number[] = [];
  for (let i = 31; i < nets.length; i++) {
    const { parent, index, value } = t.births[i];
    if (!masks[i]) continue;
    if (!masks[parent]) {
      roots[i] = i;
      gains.push(i);
      if (
        (index === 1 || index === 12) && nets[parent][index] === 63 &&
        value === 79
      ) exact.push(i);
    } else if (index === -1) roots[i] = roots[parent];
  }
  const { sequences, ...info } = rate(t);
  const meals = sequences.filter((q) => q.a.fresh && q.b.fresh && q.changed);
  const active = new Map<number, { id: number; track: Track }>(),
    hits: Hit[] = [];
  const check = run(t.seed, t.d, (w) => {
    for (const c of w.events.births) {
      const id = w.cid[c];
      if (roots[id] && roots[id] !== id) {
        active.set(c, { id, track: new Track() });
      }
    }
    for (const [c, { id, track }] of active) {
      if (!w.alive[c] || w.cid[c] !== id) {
        active.delete(c);
        continue;
      }
      const [l, r] = samples(w, c);
      const q = track.update(
        w.step,
        w.heading[c],
        w.food[l],
        w.food[r],
        w.sigA[c],
        w.sigB[c],
        t.steps,
      );
      if (!q) continue;
      // The first birth is this swimmer’s own birth. A later completion cannot enter an earlier window.
      const meal = meals.find((m) => m.b.id === id && m.a.step < q.start && q.finish <= m.b.step);
      hits.push({ ...q, id, root: roots[id], paired: !!meal, child: meal?.b.child ?? 0 });
      active.delete(c);
    }
  });
  assert.deepEqual(check, t);
  hits.sort((a, b) => a.finish - b.finish || a.id - b.id);
  return { info, gains, exact, hits };
}
export type Mode =
  | 'intact'
  | 'undo'
  | 'repair'
  | 'clear'
  | 'fixed'
  | 'fixedUndo';
export function edit(
  w: SoftRoamWorld,
  c: number,
  mode: Mode,
  n: number[],
  old: number[],
) {
  if (mode === 'undo' || mode === 'repair') w.setPulse(c, old);
  if (mode === 'repair') w.setPulse(c, n);
  if (mode === 'clear') w.sigA[c] = w.sigB[c] = 0;
  if (mode === 'fixed' || mode === 'fixedUndo') {
    w.setPulse(c, full(mode === 'fixed' ? n : old));
  }
}
function branch(
  src: SoftRoamWorld,
  c: number,
  h: Hit,
  mode: Mode,
  n: number[],
  old: number[],
) {
  const w = copy(src), births: number[] = [], path: number[][] = [];
  edit(w, c, mode, n, old);
  let turn = 0, max = 0, dead = 0, blankMax = 0, sight = 0;
  for (let k = 1; k <= 170; k++) {
    const last = w.heading[c];
    w.stepOnce();
    if (!dead && (!w.alive[c] || w.cid[c] !== h.id)) dead = k;
    if (!dead && k <= 60) {
      turn += h.side * delta(w.heading[c], last);
      max = Math.max(max, turn);
      if (!sight) {
        blankMax = Math.max(blankMax, turn);
        if (samples(w, c).some((tile) => w.food[tile])) sight = k;
      }
      path.push([w.x[c], w.y[c], w.heading[c], turn]);
    }
    w.events.birthParents.forEach((id, j) => {
      if (id === h.id) births.push(w.cid[w.events.births[j]]);
    });
    if (!(k % 32)) w.checkInvariants();
  }
  w.checkInvariants();
  assert.equal(w.census().residual, 0);
  return { births, dead, max, blankMax, sight, path, digest: w.digest() };
}
export function forks(t: Travel, hits: Hit[]) {
  const cases = hits.filter((h, i) => i < 12 || h.paired), { nets } = traits(t);
  const checks = new Map<number, number>();
  const live = new Uint32Array(nets.length);
  for (const i of t.samples.at(-1)!.live) live[i]++;
  for (let i = nets.length - 1; i > 0; i--) live[t.births[i].parent] += live[i];
  function test(w: SoftRoamWorld, h: Hit) {
    const c = find(w, h.id),
      n = nets[h.id],
      m = t.births[h.root],
      old = nets[m.parent];
    assert.deepEqual(n, nets[h.root]);
    assert.deepEqual(n.with(m.index, old[m.index]), old);
    assert.deepEqual(
      Array.from(w.pulseW.slice(c * PULSE_W, (c + 1) * PULSE_W)),
      n,
    );
    assert(!samples(w, c).some((k) => w.food[k]));
    assert.deepEqual([w.sigA[c], w.sigB[c]], [h.a, h.b]);
    const play = (mode: Mode) => branch(w, c, h, mode, n, old);
    const intact = play('intact'),
      undo = play('undo'),
      repair = play('repair'),
      clear = play('clear');
    const fixed = play('fixed'), fixedUndo = play('fixedUndo');
    assert.deepEqual(repair, intact);
    assert.equal(intact.path[h.finish - h.start - 1][3], h.turn);
    const end = h.start + 170;
    assert.equal(checks.get(end) ?? intact.digest, intact.digest);
    checks.set(end, intact.digest);
    assert(intact.blankMax >= 256);
    if (h.paired) assert(intact.births.includes(h.child));
    const lostBlank = clear.blankMax < 256 && (!clear.dead || clear.dead > 60);
    const genetic = undo.max < 384 && (!undo.dead || undo.dead > 60);
    const causal = genetic && clear.max < 384 && (!clear.dead || clear.dead > 60);
    const benefit = genetic && fixed.max >= 384 && fixed.blankMax >= 256 && fixedUndo.max < 384 &&
      (!fixedUndo.dead || fixedUndo.dead > 60) && intact.births.length > 0 && !undo.births.length &&
      fixed.births.length > 0 && !fixedUndo.births.length;
    const survivors = intact.births.reduce((a, i) => a + live[i], 0);
    return {
      h,
      m,
      old,
      n,
      intact,
      undo,
      repair,
      clear,
      fixed,
      fixedUndo,
      genetic,
      lostBlank,
      causal,
      benefit,
      survivors,
    };
  }
  const rows: ReturnType<typeof test>[] = [];
  if (cases.length) {
    replay(t, (w) => {
      if (checks.has(w.step)) assert.equal(w.digest(), checks.get(w.step));
      for (const h of cases) if (h.start === w.step) rows.push(test(w, h));
    });
  }
  assert.equal(rows.length, cases.length);
  return rows.sort((a, b) => a.h.finish - b.h.finish || a.h.id - b.h.id);
}
