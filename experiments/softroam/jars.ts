/**
 * Jar Works, probe 2 (docs/builder-game-plan-2026-12-10.md): two jars and one pipe on the CPU reference, headless.
 *
 *   deno run -A --no-lock experiments/softroam/jars.ts --seedA 3 --seedB 4 --steps 12000
 *
 * Jar A is rich (feeding grounds), jar B is lean (snow anywhere, half as often). Every --every steps (100) the tap takes
 * up to --max (2) bodies whose mean height is in A's band --lo..--hi (tiles from the floor; default 16..32, the upper
 * half) and founds each as one cell in B. A third jar, B alone (same seed, no pipe), runs alongside as the comparison.
 * --start (2000) is the step the pipe opens. Both edits are host edits between steps; the residual of every jar is
 * checked after every step and every edit and the run stops if one is not 0.
 *
 * Rows every --report steps (1000): each jar's cells, bodies and largest body; in B the cells and bodies descended from
 * arrivals; bodies sent, arrivals founded and refused so far. At the end: who lives at which depth in each jar.
 * A probe on seen seeds, not an experiment runner.
 */

import { bandTable, inlet, JAR_TILE, tapBodies } from '../../apps/lab/src/jars/pipe.ts';
import { ARRIVAL_FAMILY, foundJar } from '../../apps/lab/src/jars/setup.ts';
import type { Roam3dWorld } from '../../packages/softroam3d-ref/src/index.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const num = (k: string, d: number): number => (args[k] === undefined ? d : Number(args[k]));
const seedA = num('seedA', 3), seedB = num('seedB', 4);
const steps = num('steps', 12000), every = num('every', 100), max = num('max', 2), start = num('start', 2000);
const lo = num('lo', 16), hi = num('hi', 32), report = num('report', 1000), bands = num('bands', 4);

const A = foundJar('rich', seedA);
const B = foundJar('lean', seedB);
const C = foundJar('lean', seedB);
const jars: [string, Roam3dWorld][] = [['A', A], ['B', B], ['B alone', C]];
const check = (when: string): void => {
  for (const [name, w] of jars) {
    const r = w.residual();
    if (r !== 0) throw new Error(`jar ${name} residual ${r} ${when} at step ${w.step}`);
  }
};

let sent = 0, founded = 0, refused = 0, sentCells = 0;
const arrivals = (w: Roam3dWorld): { cells: number; bodies: number; largest: number } => {
  const rows = bandTable(w.snapshot(), 1);
  let cells = 0;
  for (const [fam, n] of Object.entries(rows[0].families)) if (Number(fam) > ARRIVAL_FAMILY) cells += n;
  return { cells, bodies: 0, largest: 0 };
};

console.log(`jars: A rich seed ${seedA}, B lean seed ${seedB}; tap ${lo}..${hi} tiles, ${max} bodies every ${every} steps from step ${start}`);
console.log('step\tA cells/bodies/largest\tB cells/bodies/largest\tB arrival cells\tB alone cells/bodies/largest\tsent\tfounded\trefused');
const row = (): void => {
  const a = A.census(), b = B.census(), c = C.census();
  console.log([a.step, `${a.cells}/${a.bodies}/${a.largest}`, `${b.cells}/${b.bodies}/${b.largest}`, arrivals(B).cells, `${c.cells}/${c.bodies}/${c.largest}`, sent, founded, refused].join('\t'));
};

check('at founding');
row();
const t0 = performance.now();
for (let t = 1; t <= steps; t++) {
  for (const [, w] of jars) w.stepOnce();
  check('after a step');
  if (t >= start && t % every === 0) {
    const out = tapBodies(A, { yLo: lo * JAR_TILE, yHi: hi * JAR_TILE, max });
    check('after a tap');
    for (const [k, p] of out.entries()) {
      sent++;
      sentCells += p.cells;
      if (inlet(B, p, { familyOffset: ARRIVAL_FAMILY, salt: k }) >= 0) founded++; else refused++;
    }
    check('after an inlet');
  }
  if (t % report === 0) row();
}
console.log(`${steps} steps of three jars in ${((performance.now() - t0) / 1000).toFixed(0)} s; residual 0 in every jar after every step and edit; mean cells of a tapped body ${(sentCells / Math.max(1, sent)).toFixed(1)}`);

const fmt = (n: number): string => n.toFixed(0);
for (const [name, w] of jars) {
  console.log(`\n${name}: who lives where (floor first)`);
  console.log('tiles\tcells\tbodies\tmean size\tlargest\tchase\tdrive\tturn\tlift\tfamilies (family:cells)');
  for (const r of bandTable(w.snapshot(), bands)) {
    const fams = Object.entries(r.families).sort((x, y) => y[1] - x[1]).map(([f, n]) => `${f}:${n}`).join(' ');
    console.log([`${r.yLo / JAR_TILE}-${r.yHi / JAR_TILE}`, r.cells, r.bodies, r.meanSize.toFixed(1), r.largest, fmt(r.chase), fmt(r.drive), fmt(r.turn), fmt(r.lift), fams].join('\t'));
  }
}
