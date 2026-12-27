/**
 * Fallow, first watch (docs/builder-game-brainstorm-2026-12-26.md): clear half a living tank and see who grows back.
 *
 *   deno run -A --no-lock experiments/softroam/fallow.ts --seed 3 [--clear 6000] [--after 3000] [--report 500]
 *
 * The tank is the /jars/ page's rich jar (the Soft Roam 3D page defaults: engulf, sheltered wear, eight feeding grounds).
 * At step --clear every body whose root stands in the left half (x < spanXZ / 2) is cleared: each cell's store goes
 * into the water voxel under it, as a death leaves it, so the tank's matter is unchanged. An untouched copy from the
 * same snapshot runs alongside. Rows every --report steps for --after steps: each half of both tanks.
 *
 * Go rule (fixed before the run): the cleared half's first 1,000 steps are led by another family than the one holding
 * the old water (the top family of the control's left half at the same step), or by bodies under half the control's
 * mean size. Read on seen seeds only.
 */

import { CELL_FIELDS, foundRoam3d, roam3dWorldPreset, type Roam3dWorld } from '@bl/softroam3d-ref';
import { bodiesOf } from '../../apps/lab/src/jars/pipe.ts';
import { jarConfig } from '../../apps/lab/src/jars/setup.ts';
import { fmtFamilies, fmtHalf, halves, rootOf } from './halves.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const num = (k: string, d: number): number => (args[k] === undefined ? d : Number(args[k]));
const seed = num('seed', 3), clearAt = num('clear', 6000), after = num('after', 3000), report = num('report', 500);

const cfg = jarConfig('rich', seed);
const W = foundRoam3d(cfg, { founders: roam3dWorldPreset('tank').founders });
const span = W.dims.spanXZ;
const check = (w: Roam3dWorld, who: string): void => {
  const r = w.residual();
  if (r !== 0) throw new Error(`${who} residual ${r} at step ${w.step}`);
};

const t0 = performance.now();
W.advance(clearAt);
check(W, 'tank');
const C = foundRoam3d(cfg, { founders: 0 });
C.restore(W.snapshot());

/** Clear every body rooted in the left half; stores go to the water voxel under each cell. Returns cells cleared. */
function clearLeft(w: Roam3dWorld): { cells: number; bodies: number; matter: number } {
  const snap = w.snapshot();
  const c = snap.cells, d = w.dims, FS = d.fieldShift;
  const water = snap.fields.waterFood;
  const gone = new Uint8Array(snap.cap);
  let cells = 0, bodies = 0, matter = 0;
  for (const slots of bodiesOf(snap)) {
    if (c.x[rootOf(snap, slots)] >= span / 2) continue;
    bodies++;
    for (const s of slots) {
      const vx = (c.x[s] >> FS) & (d.fx - 1), vz = (c.z[s] >> FS) & (d.fz - 1);
      const vy = Math.min(d.fy - 1, Math.max(0, c.y[s] >> FS));
      water[(vy * d.fz + vz) * d.fx + vx] += c.store[s];
      matter += c.store[s];
      cells++;
      gone[s] = 1;
      for (const f of CELL_FIELDS) c[f][s] = 0;
    }
  }
  for (const slots of bodiesOf(snap)) for (const s of slots) if (gone[c.root[s]]) c.root[s] = slots[0];
  w.restore(snap);
  return { cells, bodies, matter };
}

const before = halves(W.snapshot(), span, W.nextCid);
const cut = clearLeft(W);
check(W, 'cleared tank');
console.log(`fallow seed ${seed}: at step ${clearAt} cleared ${cut.bodies} bodies, ${cut.cells} cells, ${cut.matter} matter into the water`);
console.log(`before: left ${fmtHalf(before[0])} | ${fmtFamilies(before[0])}`);
console.log(`before: right ${fmtHalf(before[1])} | ${fmtFamilies(before[1])}`);
console.log('step\tcleared left\tcleared right\tcontrol left\tcontrol right');

let bornW = W.nextCid - 1, bornC = C.nextCid - 1;
const rows: { step: number; wl: ReturnType<typeof halves>[0]; cl: ReturnType<typeof halves>[0] }[] = [];
for (let t = report; t <= after; t += report) {
  W.advance(report);
  C.advance(report);
  check(W, 'cleared tank');
  check(C, 'control');
  const [wl, wr] = halves(W.snapshot(), span, bornW);
  const [cl, cr] = halves(C.snapshot(), span, bornC);
  bornW = W.nextCid - 1;
  bornC = C.nextCid - 1;
  rows.push({ step: W.step, wl, cl });
  console.log([W.step, fmtHalf(wl), fmtHalf(wr), fmtHalf(cl), fmtHalf(cr)].join('\t'));
  console.log(`\t  families: cleared left ${fmtFamilies(wl)} | control left ${fmtFamilies(cl)}`);
}

// Go rule, on the readings inside the first 1,000 steps after the clear.
const early = rows.filter((r) => r.step <= clearAt + 1000);
const otherFamily = early.some((r) => r.wl.cells > 0 && r.wl.top !== r.cl.top);
const smaller = early.some((r) => r.wl.cells > 0 && r.cl.meanSize > 0 && r.wl.meanSize < r.cl.meanSize / 2);
console.log(`go: other family leads ${otherFamily}, bodies under half the size ${smaller} => ${otherFamily || smaller ? 'GO' : 'NO'}`);
console.log(`digests: cleared ${W.digest()} control ${C.digest()}; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
