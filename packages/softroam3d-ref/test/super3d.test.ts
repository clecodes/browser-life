/**
 * The super3d scratch line's reference-only rules: hunters (with preyHi, hunterThrust, hunterLeak) and corpseOut.
 * Each is optional and absent from the default config; absent, the params key and every digest are the old ones.
 */
import { describe, expect, it } from 'vitest';
import {
  defaultRoam3dConfig, fieldIndex, foundRoam3d, KIND_MOUTH, R3_PLANS, roam3dParams, roam3dParamsKey, Roam3dWorld,
  type Roam3dConfig,
} from '../src/index.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });
const still = { chase: 0, drive: 0, turn: -512, lift: 0 } as const;
const HUNT = { kinds: true, drain: 1, seal: 0, hunters: true } as const;

describe('super3d keys: validation and the params key', () => {
  it('leaves the default key alone and names the rules only when they are on', () => {
    const base = roam3dParamsKey(roam3dParams(small(1)));
    for (const k of ['hunters', 'preyHi', 'hunterThrust', 'hunterLeak', 'corpseOut']) expect(base).not.toContain(k);
    expect(roam3dParamsKey(roam3dParams(small(1, { corpseOut: 0 })))).toBe(base);
    expect(roam3dParamsKey(roam3dParams(small(1, { corpseOut: 0.5 })))).toContain('corpseOutQ16=32768');
    const on = roam3dParamsKey(roam3dParams(small(1, { ...HUNT })));
    expect(on).toContain('hunters=1,preyHi=4,hunterThrust=2,hunterLeak=8');
    const kindsOnly = roam3dParamsKey(roam3dParams(small(1, { kinds: true, drain: 1, seal: 0 })));
    expect(kindsOnly).not.toContain('hunters');
  });

  it('refuses hunters without kinds and drain, and the hunter dials without hunters', () => {
    expect(() => roam3dParams(small(1, { hunters: true }))).toThrow(/hunters needs kinds and drain/);
    expect(() => roam3dParams(small(1, { kinds: true, hunters: true }))).toThrow(/hunters needs kinds and drain/);
    for (const k of ['preyHi', 'hunterThrust', 'hunterLeak'] as const) {
      expect(() => roam3dParams(small(1, { kinds: true, drain: 1, [k]: 2 }))).toThrow(new RegExp(`${k} needs hunters`));
    }
    expect(() => roam3dParams(small(1, { ...HUNT, preyHi: 0 }))).toThrow(/preyHi/);
    expect(() => roam3dParams(small(1, { ...HUNT, hunterThrust: 5 }))).toThrow(/hunterThrust/);
    expect(() => roam3dParams(small(1, { corpseOut: 1.5 }))).toThrow(/corpseOut/);
  });
});

/** A lone mouth beside a body of `preyCells` plain cells in a row (prey cell 0 touches the mouth). */
function pair(preyCells: number, extra: Partial<Roam3dConfig> = {}): { w: Roam3dWorld; mouth: number; prey: number[] } {
  const w = new Roam3dWorld(small(3, { ...HUNT, startPatches: 0, life: undefined, hunterLeak: 0, ...extra }));
  const mouthPlan = R3_PLANS.speck.map((e) => e | (KIND_MOUTH << 12));
  const founders = [{ ...still, x: 10000, y: 6000, z: 10000, plan: mouthPlan, family: 1 }];
  for (let i = 0; i < preyCells; i++) founders.push({ ...still, x: 11100 + 1024 * i, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 2 });
  const ids = w.found(founders);
  w.cells.kind[ids[0]] = KIND_MOUTH;
  for (let i = 2; i < ids.length; i++) w.cells.mother[ids[i]] = ids[i - 1];
  return { w, mouth: ids[0], prey: ids.slice(1) };
}

describe('hunters: the size window, and who eats what', () => {
  it('a lone mouth takes from a body up to preyHi times its size, and from none larger', () => {
    for (const [n, takes] of [[1, true], [4, true], [5, false]] as const) {
      const { w, mouth } = pair(n);
      expect(w.cells.kind[mouth]).toBe(KIND_MOUTH);
      w.stepOnce();
      expect(w.drained > 0, `prey of ${n}`).toBe(takes);
      expect(w.residual()).toBe(0);
    }
    const wide = pair(5, { preyHi: 8 });
    wide.w.stepOnce();
    expect(wide.w.drained).toBeGreaterThan(0);
  });

  it('without hunters the same lone mouth cannot take from a larger body (the old rule: at least twice the prey)', () => {
    const { w } = pair(4, { hunters: undefined, hunterLeak: undefined });
    w.stepOnce();
    expect(w.drained).toBe(0);
  });

  it('hunterLeak charges a hunter cell one unit on its own beat, to the reservoir', () => {
    const run = (hunterLeak: number): number => {
      const { w, mouth } = pair(5, { hunterLeak, leakSide: 0, leakCell: 0, thrust: false });
      const before = w.cells.store[mouth];
      w.advance(8);
      expect(w.residual()).toBe(0);
      return before - w.cells.store[mouth];
    };
    expect(run(0)).toBe(0);
    expect(run(8)).toBe(1);
    expect(run(1)).toBe(8);
  });

it('a hunter of four cells cannot take from a lone cell (under half its size), but a hunter of two can', () => {
    const build = (hunterCells: number): Roam3dWorld => {
      const w = new Roam3dWorld(small(3, { ...HUNT, startPatches: 0, life: undefined, hunterLeak: 0, thrust: false }));
      const mouthPlan = R3_PLANS.speck.map((e) => e | (KIND_MOUTH << 12));
      const f = [];
      for (let i = hunterCells - 1; i >= 0; i--) f.push({ ...still, x: 10000 - 1024 * i, y: 6000, z: 10000, plan: mouthPlan, family: 1 });
      f.push({ ...still, x: 11100, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 2 });
      const ids = w.found(f);
      for (let i = 0; i < hunterCells; i++) { w.cells.kind[ids[i]] = KIND_MOUTH; if (i > 0) w.cells.mother[ids[i]] = ids[i - 1]; }
      return w;
    };
    const four = build(4); four.stepOnce();
    expect(four.drained).toBe(0);
    const two = build(2); two.stepOnce();
    expect(two.drained).toBeGreaterThan(0);
  });

  it('a hunter body eats no loose food its plain cells sit in; the same cells without hunters do eat it', () => {
    const eaten = (hunters: boolean): number => {
      const w = new Roam3dWorld(small(5, { kinds: true, drain: 1, seal: 0, ...(hunters ? { hunters: true, hunterLeak: 0 } : {}), startPatches: 0, life: undefined, leakSide: 0, leakCell: 0, thrust: false }));
      const mouthPlan = R3_PLANS.speck.map((e) => e | (KIND_MOUTH << 12));
      const [m, p] = w.found([
        { ...still, x: 10000, y: 6000, z: 10000, plan: mouthPlan, family: 1, store: 50 },
        { ...still, x: 11024, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1, store: 50 },
      ]);
      w.cells.kind[m] = KIND_MOUTH;
      w.cells.mother[p] = m;
      // Food in the plain cell's own voxel, paid from the reservoir.
      const v = fieldIndex(w.dims, w.cells.x[p], w.cells.y[p], w.cells.z[p]);
      w.fields.waterFood[v] += 500; w.reservoir -= 500;
      w.stepOnce();
      expect(w.residual()).toBe(0);
      return w.cells.store[m] + w.cells.store[p] - 100;
    };
    expect(eaten(true)).toBe(0);
    expect(eaten(false)).toBeGreaterThan(0);
  });

  it('hunterThrust: the same lone mouth moves farther at 4 than at 1', () => {
    const moved = (hunterThrust: number): number => {
      const w = new Roam3dWorld(small(5, { ...HUNT, hunterThrust, hunterLeak: 0, startPatches: 0, life: undefined, moveCost: 0, swimCost: 0 }));
      const mouthPlan = R3_PLANS.speck.map((e) => e | (KIND_MOUTH << 12));
      const [m] = w.found([{ chase: 0, drive: 64, turn: -512, lift: 0, x: 10000, y: 6000, z: 10000, plan: mouthPlan, family: 1 }]);
      w.cells.kind[m] = KIND_MOUTH;
      const x0 = w.cells.x[m], z0 = w.cells.z[m];
      w.advance(10);
      return Math.hypot(w.cells.x[m] - x0, w.cells.z[m] - z0);
    };
    const slow = moved(1), fast = moved(4);
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(1.5 * slow);
  });
});

describe('corpseOut: where a dead cell goes', () => {
  it('sends the share to the reservoir and conserves matter exactly', () => {
    const run = (corpseOut: number | undefined): { reservoir: number; water: number; store: number } => {
      const w = new Roam3dWorld(small(7, { startPatches: 0, life: undefined, corpseOut, leakSide: 0, leakCell: 0, thrust: false }));
      const [a] = w.found([{ ...still, x: 10000, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1, store: 150 }]);
      const r0 = w.reservoir;
      w.cells.store[a] = 15; // under minStore: it dies this step
      w.reservoir += 135;
      w.stepOnce();
      expect(w.cells.alive[a]).toBe(0);
      expect(w.residual()).toBe(0);
      let water = 0;
      for (const v of w.fields.waterFood) water += v;
      for (const v of w.fields.floorFood) water += v;
      return { reservoir: w.reservoir - r0 - 135, water, store: 15 };
    };
    expect(run(undefined)).toMatchObject({ reservoir: 0, water: 15 });
    expect(run(1)).toMatchObject({ reservoir: 15, water: 0 });
    expect(run(0.5)).toMatchObject({ reservoir: 7, water: 8 });
  });
});

describe('the whole stack runs, conserves and replays', () => {
  it('grounds that drift, steer, hunters with sight, corpseOut: residual 0 and the same digest twice', () => {
    const cfg = small(2, {
      kinds: true, drain: 1, seal: 50, sight: 6, hunters: true, steer: true, corpseOut: 0.5, life: 400, wearShelter: 3,
      grounds: 4, groundsHold: 200, groundsDrift: 50,
    });
    const a = foundRoam3d(cfg), b = foundRoam3d(cfg);
    for (let i = 0; i < 6; i++) { a.advance(100); expect(a.residual()).toBe(0); }
    b.advance(600);
    expect(a.digest()).toBe(b.digest());
    const snap = a.snapshot();
    const c = new Roam3dWorld(cfg);
    c.restore(snap);
    a.advance(50); c.advance(50);
    expect(c.digest()).toBe(a.digest());
  });
});
