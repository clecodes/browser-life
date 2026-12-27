/** Development only. Observe departures and second bites without telling the world about them. */
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { explore } from './steering.ts';
import { traits } from './steering-refills.ts';
import { refill, Track } from './steering-uturn-score.ts';
import { samples, tileOf } from './steering-two-meals.ts';
import { continuity } from './steering-patches-score.ts';
import prior from './steering-travel-results.json' with { type: 'json' };
export const jobs = [4, 2, 1, 3].flatMap((bite) => [1, 2].map((seed) => ({ seed, bite })));
export const dir = 'runs/softroam/bites/';
export const save = (key: string, v: unknown) => writeFileSync(dir + key + '.json', JSON.stringify(v) + '\n');
export const read = (key: string) => JSON.parse(readFileSync(dir + key + '.json', 'utf8'));
export const tank = (seed: number, bite: number) =>
  steeringWorld(seed, 48, .3, true, false, 2000, 'short', 1, refill, bite);
type Visit = { last: number; food: number; exit: number };
type Again = { id: number; first: number; exit: number; step: number; tile: number; amount: number; left: number };
type Reversal = NonNullable<ReturnType<Track['update']>> & { id: number };
type Monitor = { id: number; at: number; visits: Map<number, Visit>; track?: Track };
export function deposits(w: SoftRoamWorld, changed: Uint32Array) {
  for (const d of w.events.deaths) changed[(d.x >>> 10) + 64 * (d.y >>> 10)] = w.step;
  for (const { x, y, radius } of w.events.portions) {
    for (let a = -radius; a <= radius; a++) {
      for (let b = -radius; b <= radius; b++) {
        if (a * a + b * b <= radius * radius) changed[((x + a) & 63) + 64 * ((y + b) & 63)] = w.step;
      }
    }
  }
}
export function observe(seed: number, bite: number) {
  assert(jobs.some((j) => j.seed === seed && j.bite === bite));
  const deaths: [number, number, number][] = [], returns: Again[] = [], turns: Reversal[] = [];
  const active = new Map<number, Monitor>();
  const changed = new Uint32Array(4096);
  let funded = 0, delivered = 0, prepaid = 0, initial = 0;
  function add(w: SoftRoamWorld, c: number) {
    active.set(c, { id: w.cid[c], at: tileOf(w, c), visits: new Map(), track: new Track() });
  }
  function watch(w: SoftRoamWorld) {
    const step = w.step;
    if (!step) {
      initial = w.digest();
      assert.equal(w.cfg.bite, bite);
      for (let c = 0; c < w.cap; c++) if (w.alive[c]) add(w, c);
    }
    for (const c of w.events.births) add(w, c);
    // A bite precedes any deposits at the same step. Reject even possible overlap with a new source.
    for (const [c, m] of active) {
      if (!w.alive[c] || m.id !== w.cid[c]) {
        active.delete(c);
        continue;
      }
      const at = tileOf(w, c), amount = w.ateFromGround(c);
      if (at !== m.at) {
        const earlier = m.visits.get(m.at);
        if (earlier) earlier.exit = step;
        if (!amount) m.visits.delete(at);
        m.at = at;
      }
      if (amount) {
        assert(amount <= bite);
        const v = m.visits.get(at);
        if (v && v.exit > 0 && step - v.exit >= 8 && step - v.last <= 170 && v.last > changed[at] && v.food > 0) {
          returns.push({ id: m.id, tile: at, first: v.last, exit: v.exit, step, amount, left: v.food });
        }
        m.visits.set(at, { last: step, food: w.food[at], exit: 0 });
      }
      if (m.track) {
        const [l, r] = samples(w, c);
        const q = m.track.update(step, w.heading[c], w.food[l], w.food[r], w.sigA[c], w.sigB[c], 96000);
        if (q) {
          turns.push({ ...q, id: m.id });
          m.track = undefined;
        }
      }
    }
    deposits(w, changed);
    for (const d of w.events.deaths) deaths.push([d.cid, step, d.store]);
    funded += w.events.patches.length * 1000;
    for (const { units } of w.events.portions) {
      assert.equal(units, 200);
      delivered += units;
    }
    if (step % 1000 === 0) {
      prepaid = w.census().prepaid ?? 0;
      assert.equal(funded, delivered + prepaid);
    }
  }
  const t = explore(seed, 48, .3, 96000, true, watch, false, 2000, 'short', 1, refill, bite);
  assert.equal(t.residual, 0);
  const ref = prior.panel.find((r) => r.seed === seed && r.d === -2)!;
  assert.equal(initial, ref.initial);
  if (bite === 4) assert.equal(t.digest, ref.digest);
  return { ...t, bite, initial, delivered, funded, prepaid, deaths, turns, returns };
}
export type Record = ReturnType<typeof observe>;
export function score(t: Record) {
  const { nets, masks } = traits(t), end = t.samples.at(-1)!.live;
  const roots = new Uint32Array(nets.length),
    line = new Uint32Array(nets.length),
    alive = new Uint32Array(nets.length);
  const births = new Map<number, number[]>();
  for (const j of end) alive[j]++;
  for (let j = nets.length - 1; j > 0; j--) {
    const p = t.births[j].parent;
    alive[p] += alive[j];
    if (!births.has(p)) births.set(p, []);
    births.get(p)!.push(j);
  }
  const gains = [];
  for (let i = 31; i < nets.length; i++) {
    if (masks[i]) {
      const { parent, index } = t.births[i];
      if (!masks[parent]) {
        gains.push(i);
        roots[i] = line[i] = i;
      } else {
        line[i] = line[parent];
        if (index === -1) roots[i] = roots[parent];
      }
    }
  }
  function kept(limit: number) {
    const ok = continuity(t, masks.map((m) => m >= limit), 12000, t.steps);
    return end.filter((j) => ok[j] === 7);
  }
  const retained = kept(1), dual = kept(2);
  const turns = t.turns.filter((h) => roots[h.id] && roots[h.id] !== h.id).sort((a, b) =>
    a.finish - b.finish || a.id - b.id
  )
    .map((h) => ({
      ...h,
      root: roots[h.id],
      living: alive[h.id],
      children: (births.get(h.id) ?? []).filter((j) =>
        t.births[j].step > h.start && t.births[j].step <= h.start + 170
      ),
    }));
  const returns = t.returns.filter((e) => e.first + 170 <= t.steps).map((e) => {
    const children = (births.get(e.id) ?? []).filter((j) =>
      t.births[j].step >= e.step && t.births[j].step <= e.first + 170
    );
    return {
      ...e,
      children,
      root: roots[e.id],
      line: line[e.id],
      living: children.reduce((v, i) => v + alive[i], 0),
    };
  });
  const inherited = returns.filter((e) => e.root && e.root !== e.id);
  const info = {
    seed: t.seed,
    bite: t.bite,
    delivered: t.delivered,
    digest: t.digest,
    live: end.length,
    gains: gains.length,
    turns: turns.length,
    returns: returns.length,
    passed: returns.filter((e) => e.line).length,
    inherited: inherited.length,
    divided: inherited.filter((e) => e.children.length).length,
    survived: inherited.filter((e) => e.living).length,
    retained: retained.length,
    dual: dual.length,
  };
  const origins = gains.map((root) => ({
    root,
    born: t.births[root].step,
    alive: alive[root],
    retained: retained.filter((id) => line[id] === root).length,
    turns: turns.filter((q) => q.root === root).length,
    returned: inherited.filter((q) => q.root === root).length,
  })).sort((a, b) => b.retained - a.retained || b.alive - a.alive || a.root - b.root);
  return { info, turns, returns, origins };
}
export type Score = ReturnType<typeof score>;
if (import.meta.main) {
  const j = Number(argv[2]), { seed, bite } = jobs[j];
  const t: Record = argv[3] === 'score' ? read('tank-' + j) : observe(seed, bite);
  assert.equal(t.seed, seed);
  assert.equal(t.bite, bite);
  if (argv[3] !== 'score') save('tank-' + j, t);
  const r = score(t);
  save('score-' + j, r);
  console.log(j, r.info);
}
