/**
 * Engulf (drain and seal without kinds) and sheltered wear (`wearShelter`): contract sections 4.7 and 4.8.
 *
 * For the GPU twin's golden (tests/deno/softroam3d_golden.ts), the exact configs and pins below, all with the `small`
 * config of this file (32 x 32 x 16, cap 1024, matter 40000, patchFood 800, startPatches 6):
 *   - ENGULF_ONE_STEP: `small(3, { drain: 1, seal: 0, startPatches: 0, life: undefined })`, three founders at
 *     (10000, 6000, 10000) family 1, (8976, 6000, 10000) family 1 and (11100, 6000, 10000) family 2 (plan R3_PLANS.speck,
 *     chase 0, drive 0, turn -512, lift 0), mother[second] = first, one stepOnce: drained 1, digest ENGULF_ONE_STEP.
 *   - ENGULF_FREE: `foundRoam3d(small(1, { drain: 1, seal: 150 }))`, 600 steps: drained 383, shells 0, digest ENGULF_FREE.
 *   - SHELTER_FREE: `foundRoam3d(small(1, { life: 40, wearShelter: 3 }))`, 300 steps: worn 31, digest SHELTER_FREE.
 *   - BOTH: `foundRoam3d(small(1, { drain: 1, seal: 150, life: 200, wearShelter: 3 }))`, 800 steps: digest BOTH (957bd48c1532b6dd).
 *     (At life 40 the drain does not start before the population dies out, so life 200 is used.)
 */
import { describe, expect, it } from 'vitest';
import {
  defaultRoam3dConfig, foundRoam3d, r3WearThreshold, R3_PLANS, roam3dParams, roam3dParamsKey, roam3dPlan, Roam3dWorld,
  type Roam3dConfig,
} from '../src/index.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });

const still = { chase: 0, drive: 0, turn: -512, lift: 0 } as const;

/** Params keys captured before wearShelter existed, as literals: they must never be recomputed. */
const KEY_SMALL1 = 'seed=1,matter=40000,patchFood=800,patchRadius=2,patchEvery=6,snowLo=4,sinkQ10=32,recycleQ16=256,bite=3,birthStore=100,minStore=16,cap4=400,leakSideQ16=1024,leakCellQ16=256,shellSideQ16=1024,moveCostQ16=2048,swimCostQ16=4096,turnMaxQ16=1024,mutQ16=1311,mutStep=64,planMutQ16=3277,flowQ10=16,wearQ32=2147483,scentIters=4,scentDecayShift=9,scentGain=8,substeps=4,keep=192,kBond=96,kBrace=64,kRep=256,kWall=64,vMax=1024,thrustMax=240,liftK=4,liftMax=48,pitchMax=220,ccRounds=24,kinds=0,drain=0,seal=0,sight=0,shellBiteQ16=65536,planFields=3,thrustOn=1';
const KEY_DEFAULT = 'seed=1,matter=600000,patchFood=3000,patchRadius=2,patchEvery=6,snowLo=8,sinkQ10=32,recycleQ16=256,bite=3,birthStore=100,minStore=16,cap4=400,leakSideQ16=1024,leakCellQ16=256,shellSideQ16=1024,moveCostQ16=2048,swimCostQ16=4096,turnMaxQ16=1024,mutQ16=1311,mutStep=64,planMutQ16=3277,flowQ10=16,wearQ32=2147483,scentIters=4,scentDecayShift=9,scentGain=8,substeps=4,keep=192,kBond=96,kBrace=64,kRep=256,kWall=64,vMax=1024,thrustMax=240,liftK=4,liftMax=48,pitchMax=220,ccRounds=24,kinds=0,drain=0,seal=0,sight=0,shellBiteQ16=65536,planFields=3,thrustOn=1';
const KEY_LIFE40 = 'seed=1,matter=40000,patchFood=800,patchRadius=2,patchEvery=6,snowLo=4,sinkQ10=32,recycleQ16=256,bite=3,birthStore=100,minStore=16,cap4=400,leakSideQ16=1024,leakCellQ16=256,shellSideQ16=1024,moveCostQ16=2048,swimCostQ16=4096,turnMaxQ16=1024,mutQ16=1311,mutStep=64,planMutQ16=3277,flowQ10=16,wearQ32=107374182,scentIters=4,scentDecayShift=9,scentGain=8,substeps=4,keep=192,kBond=96,kBrace=64,kRep=256,kWall=64,vMax=1024,thrustMax=240,liftK=4,liftMax=48,pitchMax=220,ccRounds=24,kinds=0,drain=0,seal=0,sight=0,shellBiteQ16=65536,planFields=3,thrustOn=1';

const ENGULF_ONE_STEP = '8dd4a15322aa8952';
const ENGULF_FREE = 'dfc2e978bc5a476d';
const SHELTER_FREE = 'ed5cd89704658f33';
const BOTH = '957bd48c1532b6dd';

/** A two-cell body (mother, tail) beside a lone cell 1100 units ahead of the mother, no kinds. */
function engulfWorld(drain: number, seal = 0): { w: Roam3dWorld; m: number; tail: number; prey: number; far: number } {
  const w = new Roam3dWorld(small(3, { drain, seal, startPatches: 0, life: undefined }));
  const [m, tail, prey] = w.found([
    { ...still, x: 10000, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1 },
    { ...still, x: 8976, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1 },
    { ...still, x: 11100, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 2 },
  ]);
  w.cells.mother[tail] = m;
  return { w, m, tail, prey, far: -1 };
}

describe('engulf and sheltered wear', () => {
  describe('engulf: drain without kinds', () => {
    it('an exact touch transfer: a body takes min(drain, store) from a lone cell, kinds off', () => {
      for (const drain of [1, 3]) {
        const { w, m, tail, prey } = engulfWorld(drain);
        expect(w.params.kinds).toBe(0);
        const c = w.cells;
        w.labelBodies();
        w.bodyStats();
        w.buildHash();
        const before = [c.store[m], c.store[tail], c.store[prey]];
        w.touch();
        expect([c.store[m] - before[0], c.store[tail] - before[1], c.store[prey] - before[2]]).toEqual([drain, 0, -drain]);
        expect(w.drained).toBe(drain);
        expect(c.kind[m]).toBe(0);
        expect(w.residual()).toBe(0);
      }
    });

    it('equal bodies do not act, and neither do sealed ones', () => {
      // Two lone cells: sizes 1 and 1, 1 < 2 * 1.
      const eq = new Roam3dWorld(small(3, { drain: 1, seal: 0, startPatches: 0, life: undefined }));
      eq.found([
        { ...still, x: 10000, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1 },
        { ...still, x: 11100, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 2 },
      ]);
      eq.labelBodies(); eq.bodyStats(); eq.buildHash(); eq.touch();
      expect(eq.drained).toBe(0);
      // The unequal pair with a seal of 150 steps: sealed at step 0 (since = 0), so no transfer yet.
      const { w } = engulfWorld(1, 150);
      w.labelBodies(); w.bodyStats(); w.buildHash(); w.touch();
      expect(w.drained).toBe(0);
      w.advance(1);
      expect(w.drained).toBe(0);
    });

    it('a full step with a touch transfer, pinned', () => {
      const { w } = engulfWorld(1);
      w.stepOnce();
      expect(w.census().drained).toBe(1);
      expect(w.census().shells).toBe(0);
      expect(w.residual()).toBe(0);
      expect(w.digest()).toBe(ENGULF_ONE_STEP);
    });

    it('a free-running engulf world moves matter by touch with no shells, pinned', () => {
      const w = foundRoam3d(small(1, { drain: 1, seal: 150 }));
      for (let i = 0; i < 600; i++) {
        w.stepOnce();
        if (i % 50 === 0) expect(w.residual()).toBe(0);
      }
      expect(w.residual()).toBe(0);
      expect(w.census().drained).toBeGreaterThan(0);
      expect(w.census().shells).toBe(0);
      expect(w.digest()).toBe(ENGULF_FREE);
    });

    it('the default config is untouched: params keys as captured, and a pinned digest', () => {
      expect(roam3dParamsKey(roam3dParams(small(1)))).toBe(KEY_SMALL1);
      expect(roam3dParamsKey(roam3dParams(defaultRoam3dConfig()))).toBe(KEY_DEFAULT);
      expect(roam3dParamsKey(roam3dParams(small(1, { life: 40 })))).toBe(KEY_LIFE40);
      const w = foundRoam3d(small(1));
      w.advance(100);
      expect(w.digest()).toBe('de0d9e1c078da10b');
    });
  });

  describe('sheltered wear: the threshold', () => {
    it('equals base + floor(span * e / 4) in exact arithmetic, for every shift and e, at the largest q too', () => {
      const qs = [1, 2, 3, 5, 107374182, 2147483, 2147482, 0x7fffffff, 0x80000000];
      for (const q of qs) {
        for (let sh = 1; sh <= 4; sh++) {
          const base = BigInt(q) >> BigInt(sh);
          const span = BigInt(q) - base;
          for (let e = 0; e <= 4; e++) {
            const want = base + (span * BigInt(e)) / 4n;
            const got = r3WearThreshold(q, sh, e);
            expect(BigInt(got), `q=${q} sh=${sh} e=${e}`).toBe(want);
            expect(got).toBeGreaterThanOrEqual(0);
            expect(got).toBeLessThan(2 ** 32);
          }
        }
      }
    });

    it('a one-cell body (e = 4) wears at q, a covered cell (e = 0) at q >> shelter, and it grows with e', () => {
      for (const q of [3, 2147483, 0x7fffffff, 0x80000000]) {
        for (let sh = 1; sh <= 4; sh++) {
          expect(r3WearThreshold(q, sh, 4)).toBe(q);
          expect(r3WearThreshold(q, sh, 0)).toBe(q >>> sh);
          for (let e = 1; e <= 4; e++) expect(r3WearThreshold(q, sh, e)).toBeGreaterThanOrEqual(r3WearThreshold(q, sh, e - 1));
        }
      }
    });
  });

  describe('sheltered wear: the key and the params', () => {
    it('on, the key ends with wearShelter; absent or undefined it has no such entry but the params carry it as 0', () => {
      expect(roam3dParamsKey(roam3dParams(small(1, { life: 40, wearShelter: 3 })))).toBe(`${KEY_LIFE40},wearShelter=3`);
      for (const cfg of [small(1, { life: 40 }), small(1, { life: 40, wearShelter: undefined })]) {
        const p = roam3dParams(cfg);
        expect(roam3dParamsKey(p)).toBe(KEY_LIFE40);
        expect(roam3dParamsKey(p)).not.toContain('wearShelter');
        expect(Object.keys(p).slice(-4)).toEqual(['wearShelter', 'grounds', 'groundsHold', 'groundsDrift']);
        expect(p.wearShelter).toBe(0);
      }
    });

    it('is refused out of range, not whole, as a string, or without life', () => {
      for (const v of [0, 5, 1.5, -1, '3', null, NaN]) {
        expect(() => roam3dParams(small(1, { life: 40, wearShelter: v as number }))).toThrow(/wearShelter/);
      }
      expect(() => roam3dParams(small(1, { life: undefined, wearShelter: 3 }))).toThrow(/wearShelter needs life/);
      for (const v of [1, 2, 3, 4]) expect(() => roam3dParams(small(1, { life: 40, wearShelter: v }))).not.toThrow();
    });
  });

  describe('sheltered wear: the dynamics', () => {
    it('lone cells wear exactly as before (e = 4 for a one-cell body)', () => {
      const run = (extra: Partial<Roam3dConfig>): { digests: string[]; worn: number } => {
        const w = new Roam3dWorld(small(5, { startPatches: 0, life: 4, ...extra }));
        w.found([0, 1, 2, 3, 4, 5].map((i) => ({ ...still, x: 4000 + 3000 * i, y: 6000, z: 12000, plan: roam3dPlan({}), family: i + 1 })));
        const digests: string[] = [];
        for (let i = 0; i < 20; i++) { w.stepOnce(); digests.push(w.digest()); }
        return { digests, worn: w.census().worn };
      };
      const plain = run({});
      const sheltered = run({ wearShelter: 4 });
      expect(plain.worn).toBeGreaterThan(0);
      expect(sheltered.digests).toEqual(plain.digests);
      expect(sheltered.worn).toBe(plain.worn);
    });

    it('covered cells of a 3 x 3 block wear less than the same block unsheltered', () => {
      const block = (extra: Partial<Roam3dConfig>): number[] => {
        const w = new Roam3dWorld(small(5, { startPatches: 0, life: 8, ...extra }));
        const fs = [];
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) fs.push({ ...still, x: 10000 + 1024 * i, y: 6000, z: 10000 + 1024 * j, plan: roam3dPlan({}), family: 1 });
        const slots = w.found(fs);
        slots.forEach((s, k) => {
          w.cells.gx[s] = k % 3; w.cells.gy[s] = Math.floor(k / 3);
          if (k > 0) w.cells.mother[s] = slots[k - 1];
          w.reservoir += w.cells.store[s] - 300;
          w.cells.store[s] = 300;
        });
        const worn: number[] = [];
        for (let i = 0; i < 7; i++) { w.stepOnce(); worn.push(w.census().worn); expect(w.residual()).toBe(0); }
        return worn;
      };
      const plain = block({});
      const sheltered = block({ wearShelter: 3 });
      expect(sheltered.at(-1)!).toBeLessThan(plain.at(-1)!);
      expect(sheltered).not.toEqual(plain);
    });

    it('absent (or undefined) wearShelter is the world without the key, by digest, over 200 steps', () => {
      const a = foundRoam3d(small(1, { life: 40 }));
      const b = foundRoam3d(small(1, { life: 40, wearShelter: undefined }));
      for (let i = 0; i < 200; i++) { a.stepOnce(); b.stepOnce(); }
      expect(b.digest()).toBe(a.digest());
    });

    it('a shelter world with deaths: wear moved the history, matter is exact, pinned', () => {
      const w = foundRoam3d(small(1, { life: 40, wearShelter: 3 }));
      const plain = foundRoam3d(small(1, { life: 40 }));
      for (let i = 0; i < 300; i++) {
        w.stepOnce(); plain.stepOnce();
        if (i % 25 === 0) expect(w.residual()).toBe(0);
      }
      expect(w.residual()).toBe(0);
      expect(w.census().worn).toBeGreaterThan(0);
      expect(w.digest()).not.toBe(plain.digest());
      expect(w.digest()).toBe(SHELTER_FREE);
    });

    it('both rules together: touch moves matter, wear is sheltered, matter is exact, pinned', () => {
      const w = foundRoam3d(small(1, { drain: 1, seal: 150, life: 200, wearShelter: 3 }));
      for (let i = 0; i < 800; i++) {
        w.stepOnce();
        if (i % 25 === 0) expect(w.residual()).toBe(0);
      }
      expect(w.residual()).toBe(0);
      expect(w.census().drained).toBeGreaterThan(0);
      expect(w.census().worn).toBeGreaterThan(0);
      expect(w.census().shells).toBe(0);
      expect(w.digest()).toBe(BOTH);
    });
  });
});
