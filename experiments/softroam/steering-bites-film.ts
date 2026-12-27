/** Regenerate a family in its original neighborhood. Each take begins before the edit. */
import { strict as assert } from 'node:assert';
import { argv } from 'node:process';
import { read, type Record, save, type Score, tank } from './steering-bites.ts';
import { type Arm, change, type Experiment, stepOf } from './steering-bites-checks.ts';
import { camera } from './steering-window.ts';
import { find } from './steering-two-meals-encounters.ts';
import { recover } from './steering-contest.ts';
import { bend } from './steering-memory.ts';

export function swim(id: number, n: number[], side: number) {
  const path: number[][] = [];
  const units = bend(n, side, false, path);
  const x0 = 8.4, y0 = 6.5 + side * 1.5;
  return {
    units,
    births: [],
    frames: path.map(([x, y], step) => ({
      step,
      cells: [[id, x / 1024 - x0, y / 1024 - y0, 1]],
      food: step < 4 ? [7, 8, 9, 10].map((u) => [u + .5 - x0, 6.5 + side - y0, 34]) : [],
    })),
  };
}
export function take(j: number, events: Experiment[], key: string) {
  const t: Record = read('tank-' + j);
  const w = tank(t.seed, t.bite);
  const output = [];
  const keys = new Set<string>();
  const check = new Map<number, number>();
  function advance(end: number) {
    while (w.step < end) {
      w.stepOnce();
      if (w.step % 128 === 0) w.checkInvariants();
      if (check.has(w.step)) assert.equal(w.digest(), check.get(w.step));
    }
  }
  for (const e of events.sort((a, b) => stepOf(a) - stepOf(b))) {
    const at = stepOf(e), n = recover(t, e.id), m = t.births[e.root], old = recover(t, m.parent);
    assert.deepEqual(n, recover(t, e.root));
    assert.deepEqual(n.with(m.index, old[m.index]), old);
    const begin = Math.max(at - 18, t.births[e.id].step);
    advance(begin);
    assert.equal(w.step, begin);
    const c = find(w, e.id);
    const mid = { x: w.x[c] >>> 10, y: w.y[c] >>> 10, wide: true, follow: true };
    const lane = (mode: Arm) => {
      let last = 0, turn = 0, max = 0;
      const bites: number[][] = [];
      const clip = camera(w, mid, e.id, at + 170 - begin, (a) => {
        if (a.step === at) {
          change(a, e, mode, n, old);
          last = a.heading[c];
        }
        if (a.step <= at || !a.alive[c] || a.cid[c] !== e.id) return;
        const ate = a.ateFromGround(c);
        if (ate) bites.push([a.step, (a.x[c] >>> 10) + 64 * (a.y[c] >>> 10), ate]);
        if ('side' in e && a.step <= at + 60) {
          turn += e.side * (((a.heading[c] - last + 1536) & 1023) - 512);
          max = Math.max(max, turn);
          if (mode === 'intact' && a.step === e.finish) assert.equal(turn, e.turn);
          last = a.heading[c];
        }
      });
      return { ...clip, bites, max };
    };
    const intact = lane('intact'), undo = lane('undo'), clear = lane('clear'), repair = lane('repair');
    assert.deepEqual(intact, repair);
    const moved = 'tile' in e ? lane('moved') : null;
    const fixed = lane('fixed'), fixedUndo = lane('fixedUndo');
    check.set(at + 170, intact.digest);
    const id = e.id;
    const summary = [intact, undo, clear, fixed, fixedUndo, ...(moved ? [moved] : [])].map((a) => ({
      max: a.max,
      ate: a.bites.reduce((v, b) => v + b[2], 0),
      kids: a.births.filter((b) => b.step > at && b.parent === id).map((b) => b.child),
      digest: a.digest,
    }));
    const file = key + '-' + at + '-' + id + ('tile' in e ? '-return' : '-turn');
    assert(!keys.has(file));
    keys.add(file);
    output.push({ file, j, id, seed: t.seed, bite: t.bite, at, begin, n, old, m, e, summary });
    save(file, { intact, undo, clear, moved });
    console.log(j, id, at, summary.map((q) => [q.max, q.ate, q.kids.length].join('/')).join(' '));
  }
  advance(t.steps);
  w.checkInvariants();
  assert.equal(w.digest(), t.digest);
  save(key, output);
  return output;
}
export type Take = ReturnType<typeof take>[number];

if (import.meta.main) {
  const j = Number(argv[2]), t: Record = read('tank-' + j), s: Score = read('score-' + j);
  const root = Number(argv[3]), ids = argv.slice(4).map(Number);
  const events: Experiment[] = [];
  for (const id of ids) {
    let p = id;
    while (p !== root) {
      assert(t.births[p].index === -1 && p > root);
      p = t.births[p].parent;
    }
    const turn = t.turns.find((e) => e.id === id);
    if (turn) events.push({ ...turn, root });
    for (const e of s.returns.filter((e) => e.id === id && e.children.length).slice(0, 1)) events.push(e);
  }
  assert(events.length);
  take(j, events, 'shots-' + j + '-' + root);
}
