/** Recreate the selected whole world, then make local interventions from the same physical histories. */
import { argv } from 'node:process';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { PULSE_W, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { bend, carried } from './steering-memory.ts';
import { mute } from './steering-interruptions.ts';
import { disk, read, rule, save, type Tank, traits } from './steering-refills.ts';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const root = 7979;
export const picks = [[1219, 14598], [1358, 16255], [937, 11248], [876, 10138], [1165, 13867]] as const;
const length = 320;
export function snapshot(w: SoftRoamWorld, x: number, y: number, kin: Map<number, number>, width = 8, height = 7) {
  const cells: number[][] = [], food: number[][] = [];
  const rel = (q: number, b: number) => ((q - b * 1024 + 32768) & 65535) / 1024 - 32.5;
  for (let c = 0; c < w.cap; c++) {
    if (w.alive[c]) {
      const a = rel(w.x[c], x), b = rel(w.y[c], y);
      if (Math.abs(a) < width && Math.abs(b) < height) cells.push([w.cid[c], a, b, kin.get(w.cid[c]) ?? 0]);
    }
  }
  for (let j = -height; j <= height; j++) {
    for (let i = -width; i <= width; i++) {
      const amt = w.food[((x + i) & 63) + 64 * ((y + j) & 63)];
      if (amt) food.push([i, j, amt]);
    }
  }
  return { step: w.step, cells, food };
}
type Mode = 'kept' | 'away' | 'lost' | 'brief' | 'restored';
function branch(start: SoftRoamWorld, t: Tank, site: number, id: number, n: number[], mode: Mode) {
  const { x, y, step } = t.sites[site], w = copy(start), c = find(w, id);
  if (w.step !== step || !same(n, Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W))) || !n[13]) {
    throw Error('wrong approach');
  }
  if (mode === 'lost' || mode === 'restored') w.setPulse(c, n.with(13, 0));
  if (mode === 'restored') w.setPulse(c, n);
  if (mode === 'brief') w.setPulse(c, n.with(1, 0).with(12, 0));
  const kin = new Map([[id, 1]]),
    births: { step: number; child: number; parent: number; generation: number; amount: number; atSite: boolean }[] = [];
  const tiles = disk(x, y), other = disk(x + 32, y);
  const frames = [snapshot(w, x, y, kin)], pulses = [step];
  const bites = new Map<number, number>(), byPulse = [0, 0, 0, 0, 0], foreign: number[] = [];
  for (let j = 1; j <= length; j++) {
    w.stepOnce();
    // Delivery follows feeding. Move only the four later portions of the focal patch, before anyone can use them.
    for (const p of w.events.portions) {
      if (p.born === step - 1) {
        if (p.radius !== 1 || p.units !== 200 || p.x !== x || p.y !== y || p.part !== pulses.length) {
          throw Error('wrong delivery');
        }
        pulses.push(w.step);
        if (mode === 'away') {
          for (let k = 0; k < tiles.length; k++) {
            if (w.food[tiles[k]] < 40) throw Error('missing portion');
            w.food[tiles[k]] -= 40;
            w.food[other[k]] += 40;
          }
        }
      } else if (
        tiles.some((tile) => {
          const dx = Math.abs((tile & 63) - p.x), dy = Math.abs((tile >>> 6) - p.y);
          return Math.min(dx, 64 - dx) ** 2 + Math.min(dy, 64 - dy) ** 2 <= p.radius ** 2;
        })
      ) foreign.push(w.step);
    }
    for (const d of w.events.deaths) if (tiles.includes((d.y >>> 10) * 64 + (d.x >>> 10))) foreign.push(w.step);
    for (let slot = 0; slot < w.cap; slot++) {
      if (w.alive[slot] && kin.has(w.cid[slot])) {
        if (tiles.includes((w.y[slot] >>> 10) * 64 + (w.x[slot] >>> 10))) {
          const got = w.ateFromGround(slot), who = w.cid[slot];
          bites.set(who, (bites.get(who) ?? 0) + got);
          byPulse[Math.min(4, Math.floor((j - 1) / 60))] += got;
        }
      }
    }
    w.events.births.forEach((slot, i) => {
      const parent = w.events.birthParents[i], g = kin.get(parent);
      if (!g) return;
      const child = w.cid[slot], p = find(w, parent);
      kin.set(child, g + 1);
      births.push({
        step: w.step,
        child,
        parent,
        generation: g + 1,
        amount: w.ateFromGround(p),
        atSite: tiles.includes((w.y[p] >>> 10) * 64 + (w.x[p] >>> 10)),
      });
    });
    if (j % 16 === 0) w.checkInvariants();
    frames.push(snapshot(w, x, y, kin));
  }
  w.checkInvariants();
  if (w.census().residual || pulses.length !== 5) throw Error('bad branch');
  return { frames, result: { digest: w.digest(), births, pulses, bites: Object.fromEntries(bites), byPulse, foreign } };
}
function atBirth(w: SoftRoamWorld, t: Tank, nets: number[][]) {
  const parent = t.births[root].parent, slot = find(w, root);
  if (parent !== 7815 || !same(nets[root].with(13, 0), nets[parent]) || !w.events.births.includes(slot)) {
    throw Error('wrong innovation');
  }
  const v = copy(w);
  v.setPulse(slot, nets[parent]);
  const family = new Set([root]);
  const curve = [];
  while (v.step < t.steps) {
    v.stepOnce();
    v.events.births.forEach((c, k) => {
      if (family.has(v.events.birthParents[k])) family.add(v.cid[c]);
    });
    if (v.step % 128 === 0) v.checkInvariants();
    if (v.step % 4000 === 0) {
      let living = 0;
      for (let c = 0; c < v.cap; c++) if (v.alive[c] && family.has(v.cid[c])) living++;
      curve.push([v.step, living, v.bodyCount]);
    }
  }
  v.checkInvariants();
  return { births: family.size - 1, curve, digest: v.digest(), residual: v.census().residual };
}
export function replay() {
  const t: Tank = read('s1-local60'), { nets, masks } = traits(t);
  const w = steeringWorld(1, 48, .3, true, false, 2000, 'short', 1, rule(60));
  if (w.digest() !== t.initial) throw Error('changed start');
  const lineage = (id: number) => {
    const ids = [];
    for (let i = id; i; i = t.births[i].parent) ids.unshift(i);
    return ids;
  };
  const descendants = (id: number) => {
    const all = new Set([id]), kept = new Set([id]);
    for (let i = id + 1; i < nets.length; i++) {
      const p = t.births[i].parent;
      if (all.has(p)) all.add(i);
      if (kept.has(p) && masks[i] === 2) kept.add(i);
    }
    const curve = t.samples.filter((s) => s.step >= t.births[id].step && s.step % 4000 === 0).map(
      (s) => [s.step, s.live.filter((i) => all.has(i)).length, s.live.length, s.live.filter((i) => kept.has(i)).length],
    );
    return { births: all.size - 1, curve, final: curve.at(-1) };
  };
  const network = (id: number) => {
    const n = nets[id], paths = [];
    for (
      const [title, net] of [['normal', n], ['onlyB', mute(n, 0)], ['onlyA', mute(n, 1)], [
        'lost',
        mute(n.with(13, 0), 0),
      ]] as const
    ) {
      const path: number[][] = [];
      const turn = bend(net, -1, false, path);
      paths.push({ title, turn, path, passed: carried(net) });
    }
    return { id, birth: t.births[id], net: n, paths };
  };
  const expected = new Map<number, number>(), selected = [];
  let bi = 31, di = 0, pi = 0, removed;
  while (w.step < t.steps) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    for (const d of w.events.deaths) if (!same(t.deaths[di++], [d.cid, w.step, d.store])) throw Error('wrong death');
    for (const p of w.events.portions) if (!same(t.portions[pi++], p)) throw Error('wrong portion');
    w.events.births.forEach((c, k) => {
      const id = w.cid[c];
      if (
        id !== bi++ || t.births[id].step !== w.step || t.births[id].parent !== w.events.birthParents[k] ||
        nets[id].some((v, j) => v !== w.pulseW[c * PULSE_W + j])
      ) throw Error('wrong birth');
    });
    if (w.step === t.births[root].step) {
      removed = atBirth(w, t, nets);
      // Repair this actual newborn before taking another step. Check all subsequent births in the loop.
      const c = find(w, root), before = w.digest();
      w.setPulse(c, nets[7815]);
      w.setPulse(c, nets[root]);
      if (w.digest() !== before) throw Error('failed repair');
    }
    if (expected.has(w.step) && expected.get(w.step) !== w.digest()) throw Error('altered tank');
    for (const [site, id] of picks) {
      if (w.step !== t.sites[site].step) continue;
      const fork = (mode: Mode) => branch(w, t, site, id, nets[id], mode);
      const kept = fork('kept'), restored = fork('restored');
      if (!same(kept, restored)) throw Error('bad repair');
      expected.set(w.step + length, kept.result.digest);
      const modes = { kept, away: fork('away'), lost: fork('lost'), brief: fork('brief') };
      const results = Object.fromEntries(Object.entries(modes).map(([k, v]) => [k, v.result]));
      const later = kept.result.births.map((b) => ({
        id: b.child,
        mutation: t.births[b.child],
        ability: masks[b.child],
        final: descendants(b.child).final,
      }));
      selected.push({ site, id, fromRoot: lineage(id).includes(root), point: t.sites[site], results, later });
      save('frames-' + site, modes);
    }
  }
  w.checkInvariants();
  if (
    w.digest() !== t.digest || !removed || removed.residual || w.census().residual || bi !== nets.length ||
    di !== t.deaths.length || pi !== t.portions.length || selected.length !== picks.length
  ) throw Error('bad history');
  const path = lineage(16589);
  if (!path.includes(root) || !path.slice(path.indexOf(root)).every((i) => masks[i] === 2)) throw Error('broken chain');
  const evolution = path.map((id) => ({ id, ...t.births[id], ability: masks[id] }));
  const networks = [path[0], 7815, 7979, 14598, 14688, 14710, 14736, 16589].map(network);
  save('family', {
    selected,
    networks,
    evolution,
    removed,
    kept: descendants(root),
    digest: w.digest(),
    residual: w.census().residual,
  });
  console.log('Replayed', w.step, bi - 31, 'births', di, 'deaths', pi, 'portions');
}
if (import.meta.main && argv[2] === 'replay') replay();
