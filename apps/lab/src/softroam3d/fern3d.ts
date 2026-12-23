/**
 * A 3D fern, first look (docs/fern3d-look-2026-12-22.md): the still tank, its founders and the food. No rule is added: the
 * kernel runs with existing keys, and the food is laid from outside it, between steps.
 */
import { defaultRoam3dConfig, planEntry, PLAN_MODES, PLAN_REST, R3_PLANS, Roam3dWorld, type Roam3dConfig } from "@bl/softroam3d-ref";

const K = { ahead: 0, right: 1, left: 3, letGo: 4 };
const R = 15;
function plan(modes: Record<number, readonly [number, number, number]>): number[] {
  return Array.from({ length: PLAN_MODES }, (_, m) => (modes[m] ? planEntry(...modes[m]) : planEntry(PLAN_REST, 0, m)));
}

/** Founder plans. `bush` and `block` are the engine's own; `frond` is written here from the same acts. */
export const FERN3D_PLANS = {
  /** Every cell keeps a daughter ahead, right and left: it fills its sheet and never lets one go. */
  bush: R3_PLANS.bush,
  /** Two by four; a corner lets daughters go. */
  block: R3_PLANS.block,
  /** A stem that never stops, a leaflet of four cells to each side of every third stem cell; each leaflet's tip lets daughters go. */
  frond: plan({
    0: [K.ahead, 1, 3], 1: [K.ahead, 2, R], 2: [K.ahead, 0, R], 3: [K.right, 5, 4], 4: [K.left, 5, R],
    5: [K.ahead, 6, R], 6: [K.ahead, 7, R], 7: [K.ahead, 8, R], 8: [K.letGo, 0, 8],
  }),
} as const;
export type Fern3dPlanId = keyof typeof FERN3D_PLANS;

export interface Fern3dSettings {
  seed: number;
  plan: Fern3dPlanId | readonly number[];
  /** Food per water voxel laid on the left half (x under 64 tiles) and on the right half. */
  rich: number;
  thin: number;
  /** Steps between layings. */
  every: number;
  /** Copy errors on (the engine's own rates) or off. */
  mutate: boolean;
  /** Mean steps before a cell wears out; undefined = never. */
  life?: number;
  /** Where spores are planted, in tiles across. */
  at?: readonly number[];
  matter?: number;
}

export function fern3dConfig(s: Fern3dSettings): Roam3dConfig {
  const { life: _life, ...base } = defaultRoam3dConfig();
  return {
    ...base, seed: s.seed, thrust: false,
    matter: s.matter ?? 1_000_000,
    // No snow: a patch the reservoir can never pay for. The harness lays the food.
    startPatches: 0, patchFood: s.matter ?? 1_000_000, patchEvery: 1_000_000,
    sink: 1 / 1024, scentIters: 0,
    ...(s.mutate ? {} : { mut: 0, planMut: 0 }),
    ...(s.life === undefined ? {} : { life: s.life }),
  };
}

/**
 * Lay all the free food afresh: `rich` per voxel on the left half, `thin` on the right, the rest in the reservoir. It takes
 * what is free (water, floor, reservoir) and nothing from a cell, so matter is kept exactly. When there is too little,
 * both sides are cut by the same share.
 */
export function layFern3dFood(w: Roam3dWorld, rich: number, thin: number): void {
  if (!(rich >= 0 && thin >= 0 && rich <= 1000 && thin <= 1000)) throw new RangeError(`fern3d: food per voxel must be 0 to 1,000, not ${rich} and ${thin}`);
  const { fx, fy, fz } = w.dims;
  const water = w.fields.waterFood, floor = w.fields.floorFood;
  let free = w.reservoir;
  for (let i = 0; i < water.length; i++) free += water[i];
  for (let i = 0; i < floor.length; i++) free += floor[i];
  floor.fill(0);
  const half = fx >> 1, want = half * fy * fz * (rich + thin);
  // A voxel holds whole units: the fraction left over goes to a fixed scatter of voxels, so the asked ratio holds on average.
  const share = want > 0 ? Math.min(1, free / want) : 0;
  const lay = (v: number, per: number): number => {
    const x = per * share, n = Math.floor(x);
    return n + (((v * 0x9e3779b1) >>> 0) / 4294967296 < x - n ? 1 : 0);
  };
  for (let v = 0; v < water.length; v++) {
    const n = Math.min(lay(v, v % fx < half ? rich : thin), free);
    water[v] = n; free -= n;
  }
  w.reservoir = free;
}

/** The still tank with its feeder: the kernel as it is, and the food laid again after every `every`-th step. */
export class Fern3dWorld extends Roam3dWorld {
  constructor(readonly fern: Fern3dSettings) {
    super(fern3dConfig(fern));
    const p = typeof fern.plan === 'string' ? FERN3D_PLANS[fern.plan] : fern.plan;
    const mid = this.dims.spanXZ >> 1;
    this.found((fern.at ?? [32, 96]).map((x, i) => ({ x: x * 1024, y: this.dims.spanY >> 1, z: mid, chase: 0, drive: 0, turn: 0, lift: 0, plan: p, family: i + 1 })));
    layFern3dFood(this, fern.rich, fern.thin);
  }

  override stepOnce(): void {
    super.stepOnce();
    if (this.step % this.fern.every === 0) layFern3dFood(this, this.fern.rich, this.fern.thin);
  }
}
