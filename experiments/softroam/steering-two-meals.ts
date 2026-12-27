/** Revisit the existing seed-2 history. Eligibility is decided before observing the next step. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { PULSE_W, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { pedigree } from './steering-retention-score.ts';
import type { Trial } from './steering-interruptions.ts';

export const horizon = 36;
export const base = 'runs/softroam/interruptions';
export const out = 'runs/softroam/two-meals';
export const read = (p: string) => JSON.parse(readFileSync(p + '.json', 'utf8'));
export const save = (p: string, obj: unknown) => writeFileSync(p + '.json', JSON.stringify(obj) + '\n');
export const tileOf = (w: SoftRoamWorld, c: number) => (w.y[c] >>> 10) * w.size + (w.x[c] >>> 10);
export function samples(w: SoftRoamWorld, c: number) {
  const h = w.heading[c];
  return [w.foodSampleTile(c, (h - 128) & 1023), w.foodSampleTile(c, (h + 128) & 1023)];
}
export function history() {
  const r: Trial = read(base + '/s2-m0.3-l1');
  const n = pedigree(r);
  if (
    r.digest !== 1484367357 || r.seed !== 2 || r.steps !== 96000 || r.residual !== 0 ||
    r.births[12293].parent !== 11121 || n[12293].with(32, 0).join() !== n[11121].join() ||
    n[15082].with(33, -16).join() !== n[14817].join()
  ) throw Error('wrong family');
  const kin = new Int32Array(n.length);
  for (let i = 12293; i < n.length; i++) {
    kin[i] = i === 12293 || i === 15082 ? i : kin[r.births[i].parent];
  }
  if (kin[14817] !== 12293 || kin[17926] !== 15082) throw Error('wrong line');
  return { r, n, kin };
}
export function replay(h: ReturnType<typeof history>, see: (w: SoftRoamWorld) => void) {
  const { r, n } = h;
  const w = steeringWorld(2, 48, .3, true, false, 2000, 'short', 1);
  let next = 31, death = 0;
  while (w.step < r.steps) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    for (const d of w.events.deaths) {
      const old = r.deaths[death++];
      if (!old || old[0] !== d.cid || old[1] !== w.step || old[2] !== d.store) throw Error('death mismatch');
    }
    w.events.births.forEach((c, k) => {
      const i = w.cid[c];
      if (
        i !== next++ || w.step !== r.births[i].step || w.events.birthParents[k] !== r.births[i].parent ||
        n[i].some((v, j) => v !== w.pulseW[c * PULSE_W + j])
      ) throw Error('birth mismatch');
    });
    if (w.step >= r.births[12293].step) see(w);
  }
  w.checkInvariants();
  if (w.digest() !== r.digest || w.census().residual !== 0 || next !== r.births.length || death !== r.deaths.length) {
    throw Error('tank changed');
  }
}
export type Cue = {
  id: number;
  start: number;
  step: number;
  tile: number;
  side: number;
  route: 0 | 1;
  signal: number;
  origin: number;
};
export function scan() {
  const h = history(), { kin, n, r } = h;
  const cues: Cue[] = [];
  const usable = kin.map((k, id) =>
    k && [0, 1, 2, 3, 4, 7, 10, 11, 12, 13, 14, 17, 31, 32].every((j) => n[id][j] === n[12293][j]) ? k : 0
  );
  // The first step in a contact must have two empty signals. Only a single, unchanged tile on one side can supply the cue.
  const current = new Map<number, { start: number; tile: number; side: number }>();
  replay(h, (w) => {
    if (w.step + horizon > r.steps) return;
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      const id = w.cid[c], origin = usable[id];
      if (!origin) continue;
      const [l, t] = samples(w, c), a = w.sigA[c], b = w.sigB[c];
      const tile = w.food[l] ? l : t, side = tile === l ? -1 : 1;
      const last = current.get(id);
      if (!w.food[l] && !w.food[t] && last && !!a !== !!b && w.food[last.tile] && tileOf(w, c) !== last.tile) {
        cues.push({ ...last, id, origin, step: w.step, route: a ? 0 : 1, signal: a || b });
      }
      if (!!w.food[l] !== !!w.food[t] && tileOf(w, c) !== tile) {
        if (last && last.tile === tile && last.side === side) continue;
        if (!a && !b) {
          current.set(id, { start: w.step, tile, side });
          continue;
        }
      }
      current.delete(id);
    }
  });
  const first = new Set<string>();
  const unique = cues.filter((c) => {
    const key = c.id + ':' + c.route;
    if (first.has(key)) return false;
    first.add(key);
    return true;
  });
  for (const pop of [12293, 15082]) {
    const group = unique.filter((c) => c.origin === pop);
    console.log(
      pop,
      usable.filter((k) => k === pop).length,
      'carriers',
      cues.filter((c) => c.origin === pop).length,
      'cues',
      group.length,
      'first',
      group.length - new Set(group.map((c) => c.id)).size,
      'both',
    );
  }
  save(out + '/cues', cues);
  save(out + '/first', unique);
}
if (import.meta.main && argv[2] === 'scan') scan();
