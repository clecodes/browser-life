/** Recover spontaneous reversals in an isolated cell. No cue, wear, random turns or change in fullness. */
import { SoftRoamWorld, SOFT_U } from '../../apps/lab/src/softroam/kernel.ts';
import { ROAM_PLANS } from '../../apps/lab/src/softroam/view.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';

const config = steeringWorld(2, 48, 0, true, true).cfg;
export function isolated(net: number[], store = 60, meal = 0, size = 16) {
  const w = new SoftRoamWorld({ ...config, size, maxCells: 4, startPatches: 0, patchEvery: 5000,
    life: undefined, turnMax: 0, leakCell: 0, leakSide: 0, moveCost: 0 });
  const origin = size / 2;
  const c = w.found((origin - 0.75) * SOFT_U, (origin + 0.5) * SOFT_U, [384, 64, -256, 0, 0],
    0, store, w.addPlan(ROAM_PLANS.speck));
  w.heading[c] = 0;
  w.setPulse(c, net);
  const tile = origin * size + origin;
  w.food[tile] = meal;
  w.reservoir -= meal;
  w.checkInvariants();
  return { w, c, tile };
}

const delta = (next: number, previous: number) => ((next - previous + 1536) & 1023) - 512;

// In empty water at fixed fullness, A and B are the only varying inputs. A repeated pair fixes the
// subsequent turn sequence, even though positions and headings need not repeat. Verify two more laps.
export function cycle(net: number[], store = 60) {
  const { w, c } = isolated(net, store);
  const seen = new Map<number, number>();
  const turns: number[] = [];
  const next = () => {
    const heading = w.heading[c];
    w.stepOnce();
    return delta(w.heading[c], heading);
  };
  for (let i = 0; i <= 256; i++) {
    const state = 256 * w.sigA[c] + w.sigB[c];
    const first = seen.get(state);
    if (first !== undefined) {
      const lap = turns.slice(first);
      for (let j = 0; j < 2; j++) for (const t of lap) if (next() !== t) throw Error('cycle did not repeat');
      w.checkInvariants();
      if (w.bodyCount !== 1 || w.store[c] !== store || w.food.some(Boolean)) throw Error('changed environment');
      const left = lap.reduce((s, t) => s + Math.max(-t, 0), 0);
      const right = lap.reduce((s, t) => s + Math.max(t, 0), 0);
      return { first, period: lap.length, left, right, reversing: Math.min(left, right) >= 64 };
    }
    seen.set(state, i);
    turns.push(next());
  }
  w.checkInvariants();
  return null;
}

// A normal patch centre has 48 food (1000 minus 28 tiles of 34). Replay the approach with no ambient cues.
export function swim(net: number[], steps = 156, meal = 0, store = 60) {
  const { w, c, tile } = isolated(net, store, meal, 64);
  const frames = [];
  for (let i = 0; i <= steps; i++) {
    if (i) w.stepOnce();
    w.checkInvariants();
    if (w.bodyCount !== 1 || !w.alive[c] || w.store[c] + w.food[tile] !== store + meal) throw Error('disturbed swim');
    frames.push({ x: w.x[c], y: w.y[c], h: w.heading[c], go: w.pulseGo[c], a: w.sigA[c], b: w.sigB[c],
      food: w.food[tile], ate: i ? w.ateFromGround(c) : 0 });
  }
  return { frames, digest: w.digest() };
}
