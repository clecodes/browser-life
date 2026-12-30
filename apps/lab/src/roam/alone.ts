import { defaultRoamConfig, type RoamConfig, RoamWorld } from './kernel.ts';
import { roamConfig, type RoamOptions, roamShapes } from './view.ts';

export interface GrowthFrame { step: number; cells: number[][] }
type Setting = Omit<RoamOptions, 'seed'>;

/** `capped`: it only stopped growing at the size limit. */
export interface Form { cells: number[][]; released: number; settled: boolean; capped: boolean }

/** Most cells a plan is grown to alone; also how far apart two plans that never stop are compared. */
const ALONE_MAX = 64;
const FED = 50;

/**
 * Grow one founder of a plan by itself, fed everywhere and never moving, every body it lets go taken away. A body that
 * ends exactly at the limit is grown again with room for one more cell: only if it takes it did the limit stop it.
 */
export function alone(s: Setting, plan: ArrayLike<number>, trace?: GrowthFrame[]): Form {
  const max = Math.min(ALONE_MAX, s.overrides?.maxBody ?? 32);
  const f = growAlone(s, plan, max, trace);
  return { ...f, capped: f.cells.length >= max && growAlone(s, plan, max + 1).cells.length > max };
}

function growAlone(s: Setting, plan: ArrayLike<number>, maxBody: number, trace?: GrowthFrame[]): Omit<Form, 'capped'> {
  const base: RoamConfig = { ...roamConfig({ ...s, seed: 1, size: undefined }) };
  // Bodies of a seeping world grow by other rules and breed by breaking, and kinds change what a plan may say.
  if (base.flow !== undefined || base.kinds) throw new Error('the score is only right for worlds without flow or kinds');
  for (const k of ['drain', 'ahead', 'openBite', 'seal', 'flow', 'life', 'compost', 'kinds', 'crack', 'toughness', 'shellBite', 'shellLeak'] as const) delete base[k];
  const cfg: RoamConfig = { ...base, size: 80, matter: 1_000_000, patchFood: 1_000_000, startPatches: 0, bite: FED, birthStore: defaultRoamConfig().birthStore, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveMax: 0, moveCost: 0, scentIters: 0, maxBody };
  const w = new RoamWorld(cfg);
  if (!w.found(40 * 80 + 40, [0, 0, -512, 0, 0], 1, undefined, w.addPlan(plan))) throw new Error('founder not placed');
  const bodyOf = new Int32Array(w.n);
  // Keep the founder at (0, 0) for comparisons. The final score uses a canonical pose instead.
  trace?.push({ step: 0, cells: [[0, 0]] });
  let last = '';
  let quiet = 0;
  let steps = 0;
  for (; steps < 3000 && quiet < 40; steps++) {
    for (let i = 0; i < w.n; i++) { const add = FED - w.food[i]; if (add > 0 && w.reservoir >= add) { w.food[i] += add; w.reservoir -= add; } }
    w.stepOnce();
    w.bodySizes(bodyOf);
    let mine = 0;
    for (let i = 0; i < w.n; i++) if (w.cid[i] === 1) mine = bodyOf[i];
    let now = '';
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i]) continue;
      if (bodyOf[i] === mine) { now += `${i}:${w.mode[i]} `; continue; }
      w.reservoir += w.store[i];
      w.alive[i] = 0; w.store[i] = 0; w.cid[i] = 0; w.pid[i] = 0; w.mode[i] = 0; w.orient[i] = 0; w.grew[i] = 0; w.fam[i] = 0; w.heading[i] = 0; w.since[i] = 0; w.made[i] = 0; w.mom[i] = 0;
    }
    if (trace && w.divisions && now !== last) {
      const cells = [];
      for (let i = 0; i < w.n; i++) if (w.alive[i]) cells.push([i % w.size - 40, Math.floor(i / w.size) - 40]);
      if (cells.length !== trace[trace.length - 1].cells.length) trace.push({ step: w.step, cells });
    }
    quiet = now === last ? quiet + 1 : 0;
    last = now;
  }
  if (w.census().residual !== 0) throw new Error('matter not conserved while growing alone');
  const cells = roamShapes(w, 1).shapes[0].cells;
  return { cells, released: w.releases, settled: quiet >= 40 };
}
