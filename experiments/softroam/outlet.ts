/**
 * Jar Works, probe 3 (docs/builder-game-plan-2026-12-10.md): one jar fed only by an outlet, headless on the CPU reference.
 *
 *   deno run -A --no-lock experiments/softroam/outlet.ts --seed 9 --steps 8000 --move 4000
 *
 * Two copies of the same jar. In both the outlet starts at --x (64) tiles across and --high (26) tiles up. At step
 * --move one copy lowers its outlet to --low (6) tiles; the other leaves it. Rows every --report steps (500): for each
 * copy the cells in each quarter of the column (floor first, each cell counted at its own height), then the largest body
 * and the food in the water, on the floor and in cells.
 * The residual of both jars is checked after every step and pour. A probe on seen seeds, not an experiment runner.
 */

import { JAR_TILE, pourOutlet } from '../../apps/lab/src/jars/pipe.ts';
import { foundJar, OUTLET_AMOUNT, OUTLET_EVERY } from '../../apps/lab/src/jars/setup.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const num = (k: string, d: number): number => (args[k] === undefined ? d : Number(args[k]));
const seed = num('seed', 9), steps = num('steps', 8000), move = num('move', 4000), report = num('report', 500);
const x = num('x', 64), high = num('high', 26), low = num('low', 6);

const moved = foundJar('outlet', seed);
const stayed = foundJar('outlet', seed);
const line = (w: typeof moved): string => {
  const cs = w.census();
  const q = [0, 0, 0, 0];
  const c = w.cells;
  for (let s = 0; s < c.alive.length; s++) if (c.alive[s]) q[Math.min(3, Math.floor((c.y[s] * 4) / w.dims.spanY))]++;
  return `${q.join('/')}\t${cs.largest}\t${cs.waterFood}\t${cs.floorFood}\t${cs.held}`;
};
console.log(`outlet jar seed ${seed}: outlet at ${x} across, ${high} up; one copy lowers it to ${low} at step ${move}`);
console.log('step\tMOVED cells by quarter (floor first)\tlargest\twater\tfloor\tin cells\tSTAYED cells by quarter\tlargest\twater\tfloor\tin cells');
console.log(`0\t${line(moved)}\t${line(stayed)}`);
for (let t = 1; t <= steps; t++) {
  for (const [w, y] of [[moved, t >= move ? low : high], [stayed, high]] as const) {
    w.stepOnce();
    if (w.step % OUTLET_EVERY === 0) pourOutlet(w, x * JAR_TILE, y * JAR_TILE, OUTLET_AMOUNT);
    if (w.residual() !== 0) throw new Error(`residual ${w.residual()} at step ${t}`);
  }
  if (t % report === 0) console.log(`${t}\t${line(moved)}\t${line(stayed)}`);
}
console.log('residual 0 in both jars after every step and pour');
