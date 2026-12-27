/** Reproduce a bend, now retaining the samples that drive it. The isolated assay starts from zero signals.
 * The sole experimental treatment here is removal of the food earlier than the standard four ticks. */
import { SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { ROAM_PLANS } from '../../apps/lab/src/softroam/view.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { bend } from './steering-memory.ts';

const cfg = steeringWorld(1, 48, 0).cfg;
export function observe(net: number[], side: number, exposure = 4, clear = false, xOffset = 0, yOffset = 0) {
  const w = new SoftRoamWorld({ ...cfg, size: 16, maxCells: 8, startPatches: 0, life: undefined, turnMax: 0 });
  const origin = 6.5 * SOFT_U;
  const c = w.found(origin + xOffset, origin + yOffset, [384, 64, -256, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
  w.setPulse(c, net);
  w.heading[c] = 0;
  const strip = (6 + side) * w.size + 7;
  if (side) {
    w.food.fill(34, strip, strip + 4);
    w.reservoir -= 136;
  }
  const frames = [];
  let turn = 0;
  const delta = (a: number) => (((a - origin + 8192) & 16383) - 8192) / SOFT_U;
  for (let t = 0; t <= 40; t++) {
    if (t === exposure && side) {
      if (w.food.subarray(strip, strip + 4).some((n) => n !== 34)) throw Error('unexpected meal');
      w.food.fill(0, strip, strip + 4);
      w.reservoir += 136;
    }
    if (t === 4 && clear) w.sigA[c] = w.sigB[c] = 0;
    const h = w.heading[c], left = w.foodSampleTile(c, (h - 128) & 1023), right = w.foodSampleTile(c, (h + 128) & 1023);
    frames.push({
      x: delta(w.x[c]),
      y: delta(w.y[c]),
      h,
      a: w.sigA[c],
      b: w.sigB[c],
      left: w.food[left],
      right: w.food[right],
    });
    w.checkInvariants();
    if (t === 40) break;
    w.stepOnce();
    if (t >= 4) turn += ((w.heading[c] - h + 1536) & 1023) - 512;
  }
  if (w.bodyCount !== 1 || !w.alive[c] || w.food.some(Boolean)) throw Error('invalid replay');
  if (exposure === 4 && !xOffset && !yOffset) {
    const path: number[][] = [];
    if (
      turn !== bend(net, side, clear, path) ||
      frames.some((f, i) => f.x !== delta(path[i][0]) || f.y !== delta(path[i][1]))
    ) {
      throw Error('cue replay mismatch');
    }
  }
  return { frames, turn, exposure, side };
}
