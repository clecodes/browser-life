import { SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { ROAM_PLANS } from '../../apps/lab/src/softroam/view.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';

const base = steeringWorld(1, 48, 0).cfg;

// A short swim in identical conditions. Start every controller facing east with a newborn's store and
// no signal history. Mirror a strip of food one tile off the path. The observer cannot affect evolution.
export function displacement(net: number[], side: number, turn: number) {
  const w = new SoftRoamWorld({ ...base, size: 16, maxCells: 8, startPatches: 0, life: undefined, turnMax: 0, pulseTurn: turn });
  const origin = 6.5 * SOFT_U;
  const c = w.found(origin, origin, [384, 64, -256, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
  w.heading[c] = 0;
  w.setPulse(c, net);
  if (side) for (let x = 7; x <= 10; x++) {
    w.food[(6 + side) * w.size + x] = 34;
    w.reservoir -= 34;
  }
  w.advance(12);
  w.checkInvariants();
  if (w.bodyCount !== 1 || !w.alive[c]) throw Error('assay disturbed by a birth or death');
  return w.y[c] - origin;
}
const measured = new Map<string, boolean>();
export function responds(net: number[], turn: number) {
  const key = [turn, ...net].join(',');
  if (!measured.has(key)) {
    const [left, empty, right] = [-1, 0, 1].map(side => displacement(net, side, turn));
    measured.set(key, left < Math.min(0, empty) && right > Math.max(0, empty));
  }
  return measured.get(key)!;
}
