/** The vanished-cue assay used in RETURN.md. Keep the development and confirmation readouts identical. */
import { SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { ROAM_PLANS } from '../../apps/lab/src/softroam/view.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';

const cfg = steeringWorld(1, 48, 0).cfg;
const plan = ROAM_PLANS.speck;

// Give a newborn four steps with the same strip as the earlier swim check. Return the strip to the reservoir.
// Measure signed heading change after removal, with or without a one-time reset of the two internal signals.
export function bend(net: number[], side: number, clear: boolean, path?: number[][]) {
  const w = new SoftRoamWorld({ ...cfg, size: 16, maxCells: 8, startPatches: 0, life: undefined, turnMax: 0 });
  const c = w.found(6.5 * SOFT_U, 6.5 * SOFT_U, [384, 64, -256, 0, 0], 0, 60, w.addPlan(plan));
  w.setPulse(c, net);
  w.heading[c] = 0;
  const strip = (6 + side) * w.size + 7;
  if (side) {
    w.food.fill(34, strip, strip + 4);
    w.reservoir -= 136;
  }
  for (let step = 0; step < 4; step++) {
    path?.push([w.x[c], w.y[c]]);
    w.stepOnce();
  }
  if (side) {
    if (w.food.subarray(strip, strip + 4).some(n => n !== 34)) throw Error('swimmer ate during cue');
    w.food.fill(0, strip, strip + 4);
    w.reservoir += 136;
  }
  if (clear) w.sigA[c] = w.sigB[c] = 0;
  w.checkInvariants();
  let total = 0;
  path?.push([w.x[c], w.y[c]]);
  for (let i = 0; i < 36; i++) {
    const previous = w.heading[c];
    w.stepOnce();
    path?.push([w.x[c], w.y[c]]);
    total += ((w.heading[c] - previous + 1536) & 1023) - 512;
  }
  w.checkInvariants();
  if (w.bodyCount !== 1 || !w.alive[c] || w.food.some(Boolean)) throw Error('disturbed swim');
  return total;
}

const cache = new Map<string, boolean>();
export function carried(net: number[]) {
  const key = net.join();
  if (!cache.has(key)) {
    const empty = bend(net, 0, false);
    const result = [-1, 1].every(side => {
      const movement = side * bend(net, side, false);
      return movement >= 256 + Math.max(0, side * empty, side * bend(net, side, true));
    });
    cache.set(key, result);
  }
  return cache.get(key)!;
}
