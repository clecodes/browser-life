/** Traveling portions. The standalone CLI uses development seeds. */
import { strict as assert } from 'node:assert';
import { argv } from 'node:process';
import { readFileSync, writeFileSync } from 'node:fs';
import type { SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { explore } from './steering.ts';
import { disk, traits } from './steering-refills.ts';
import { chains } from './steering-retention-score.ts';
import { continuity } from './steering-patches-score.ts';
import { tileOf } from './steering-two-meals.ts';
import { find } from './steering-two-meals-encounters.ts';
import prior from './steering-refills-results.json' with { type: 'json' };

export const dir = 'runs/softroam/travel/';
export const read = (name: string) => JSON.parse(readFileSync(dir + name + '.json', 'utf8'));
export const save = (name: string, v: unknown) => writeFileSync(dir + name + '.json', JSON.stringify(v) + '\n');
export const missions = [0, 1, -1, 2, -2, 3, -3].flatMap((d) => [1, 2].map((seed) => ({ d, seed })));
export const name = (seed: number, d: number) => 's' + seed + '-' + (d < 0 ? 'mixed' : 'line') + Math.abs(d);
export const schedule = (d: number) =>
  d ? { interval: 60, drift: Math.abs(d), reorder: d < 0 } : { interval: 60, scatter: false };
type Drop = { x: number; y: number; part: number; born: number; step: number };
type Visit = { id: number; child: number; step: number; drop: number; tile: number; arrived: boolean; fresh: boolean };
export function run(seed: number, d: number, observer?: (w: SoftRoamWorld) => void) {
  const deaths: [number, number, number][] = [], drops: Drop[] = [], meals: Visit[] = [];
  const near = new Map<number, { drop: number; present: Set<number>; max: number }>();
  // Track the last unambiguous deposit on each tile. Bites precede deaths and deposits.
  const source = new Int32Array(4096).fill(-1);
  let max = 30, delivered = 0, funded = 0, prepaid = 0, initial = 0;
  const observe = (w: SoftRoamWorld) => {
    observer?.(w);
    if (!w.step) initial = w.digest();
    for (const e of w.events.deaths) deaths.push([e.cid, w.step, e.store]);
    w.events.births.forEach((c, j) => {
      const id = w.events.birthParents[j], p = find(w, id), child = w.cid[c];
      max = child;
      if (!w.ateFromGround(p)) return;
      const tile = tileOf(w, p), q = near.get(tile);
      if (!q || w.step - drops[q.drop].step > 60) return;
      meals.push({
        id,
        child,
        step: w.step,
        drop: q.drop,
        tile,
        arrived: id <= q.max && !q.present.has(id),
        fresh: source[tile] === q.drop,
      });
    });
    for (const e of w.events.deaths) source[(e.x >>> 10) + 64 * (e.y >>> 10)] = -1;
    for (const p of w.events.portions) {
      assert.equal(p.units, 200);
      delivered += p.units;
      if (p.radius !== 1) {
        assert.equal(p.radius, 8);
        for (let j = -8; j <= 8; j++) {
          for (let k = -8; k <= 8; k++) {
            if (j * j + k * k <= 64) source[((p.x + j) & 63) + 64 * ((p.y + k) & 63)] = -1;
          }
        }
        continue;
      }
      const { x, y, part, born } = p;
      assert.equal(w.step, born + 1 + 60 * part);
      const area = disk(x, y), present = new Set<number>();
      for (let c = 0; c < w.cap; c++) if (w.alive[c] && area.includes(tileOf(w, c))) present.add(w.cid[c]);
      const drop = drops.length;
      drops.push({ x, y, part, born, step: w.step });
      for (const tile of area) {
        near.set(tile, { drop, present, max });
        source[tile] = w.food[tile] === 40 ? drop : -1;
      }
    }
    funded += w.events.patches.length;
    if (w.step % 1000 === 0) {
      prepaid = w.census().prepaid ?? 0;
      assert.equal(funded * 1000, prepaid + delivered);
    }
  };
  const t = explore(seed, 48, .3, 96000, true, observe, false, 2000, 'short', 1, schedule(d));
  const fixed = prior.panel.find((r) => r.seed === seed && r.gap === 60)!;
  assert.equal(t.residual, 0);
  if (seed === 1 || seed === 2) {
    assert.equal(initial, fixed.initial);
    if (!d) assert.equal(t.digest, fixed.digest);
  }
  return { ...t, d, deaths, drops, meals, funded, delivered, prepaid, initial };
}
export type Travel = ReturnType<typeof run>;
export function rate(t: Travel) {
  const { masks } = traits(t), last = t.samples.at(-1)!.live;
  const family = new Uint32Array(t.births.length);
  for (const id of last) family[id]++;
  for (let i = family.length - 1; i > 0; i--) family[t.births[i].parent] += family[i];
  const inheritance = (limit: number) => {
    const good = masks.map((m) => m >= limit);
    const recent = continuity(t, good, 12000, t.steps);
    const { root, depth } = chains(t, good);
    const kept = last.filter((id) => recent[id] === 7);
    const oldest = kept.sort((a, b) => depth[b] - depth[a] || a - b)[0];
    return {
      retained: kept.length,
      end: last.filter((id) => good[id]).length,
      oldest: oldest || 0,
      from: root[oldest] || 0,
      depth: oldest ? depth[oldest] - 1 : 0,
    };
  };
  const births = new Map(t.meals.map((m) => [m.child, m]));
  const sequences = [];
  for (const b of t.meals) {
    const a = births.get(b.id);
    if (!a || !b.arrived) continue;
    const u = t.drops[a.drop], v = t.drops[b.drop];
    if (u.born !== v.born || v.part !== u.part + 1 || v.born + 301 > t.steps) continue;
    sequences.push({
      a,
      b,
      ability: Math.min(masks[a.id], masks[b.id], masks[b.child]),
      living: family[b.child],
      changed: !disk(u.x, u.y).includes(b.tile),
    });
  }
  const verified = sequences.filter((s) => s.a.fresh && s.b.fresh);
  const useful = verified.filter((s) => s.ability >= 1);
  return {
    seed: t.seed,
    d: t.d,
    initial: t.initial,
    digest: t.digest,
    residual: t.residual,
    delivered: t.delivered,
    prepaid: t.prepaid,
    funded: t.funded,
    total: last.length,
    openings: t.drops.filter((p) => !p.part && p.born + 301 <= t.steps).length,
    memory: inheritance(1),
    both: inheritance(2),
    pairs: sequences.length,
    verified: verified.length,
    distinct: verified.filter((s) => s.changed).length,
    active: useful.length,
    dual: useful.filter((s) => s.ability === 2).length,
    survive: useful.filter((s) => s.living > 0).length,
    sequences,
  };
}
if (import.meta.main) {
  if (argv[2] === 'summary') {
    const rows = missions.map(({ seed, d }) => {
      const { sequences, ...r } = read(name(seed, d) + '-score');
      assert.equal(r.seed, seed);
      assert.equal(r.d, d);
      assert.equal(r.residual, 0);
      assert.equal(r.pairs, sequences.length);
      console.log(seed, d, r.memory.retained, r.both.retained, r.verified, r.active, r.dual, r.survive);
      return r;
    });
    save('panel', rows);
  } else {
    const { seed, d } = missions[Number(argv[2])];
    const t = argv[3] === 'rescore' ? read(name(seed, d)) as Travel : run(seed, d);
    assert.equal(t.seed, seed);
    assert.equal(t.d, d);
    if (argv[3] !== 'rescore') save(name(seed, d), t);
    save(name(seed, d) + '-score', rate(t));
    console.log('Completed', seed, d);
  }
}
