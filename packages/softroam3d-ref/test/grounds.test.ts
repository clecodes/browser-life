/**
 * Feeding grounds (`grounds`, `groundsHold`): contract section 4.9. The scheduled snow patches fall on a few field
 * columns that move every `groundsHold` steps; nothing else about a patch changes.
 */
import { describe, expect, it } from 'vitest';
import { defaultRoam3dConfig, foundRoam3d, R3_CH, roam3dParams, roam3dParamsKey, roamHash, type Roam3dConfig, type Roam3dWorld } from '../src/index.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, seed, ...extra });

/**
 * Steps an empty world one step at a time and returns, per step, the (x, z) field columns whose water food rose: where
 * snow actually landed. With no cells nothing eats, and sinking only moves food straight down, so a column's total rises
 * only when a patch falls on it.
 */
function observedDrops(w: Roam3dWorld, steps: number): { step: number; vx: number; vz: number; amount: number }[] {
  const d = w.dims, out: { step: number; vx: number; vz: number; amount: number }[] = [];
  const columns = (): Float64Array => {
    const c = new Float64Array(d.fx * d.fz);
    w.fields.waterFood.forEach((v, i) => { c[i % (d.fx * d.fz)]! += v; });
    w.fields.floorFood.forEach((v, i) => { const T = d.fieldTiles, tx = i % d.size, tz = Math.floor(i / d.size); c[Math.floor(tz / T) * d.fx + Math.floor(tx / T)]! += v; });
    return c;
  };
  let before = columns();
  for (let i = 0; i < steps; i++) {
    const t = w.step;
    w.advance(1);
    const after = columns();
    after.forEach((v, k) => { if (v > before[k]!) out.push({ step: t, vx: k % d.fx, vz: Math.floor(k / d.fx), amount: v - before[k]! }); });
    before = after;
  }
  return out;
}

describe('softroam3d feeding grounds', () => {
  it('is off by default: the params carry 0 and the key has no entry, with or without the keys set to undefined', () => {
    for (const cfg of [small(1), small(1, { grounds: undefined, groundsHold: undefined })]) {
      const p = roam3dParams(cfg);
      expect([p.grounds, p.groundsHold]).toEqual([0, 0]);
      expect(roam3dParamsKey(p)).not.toContain('grounds');
    }
    expect(roam3dParamsKey(roam3dParams(small(1, { grounds: 4, groundsHold: 2000 })))).toMatch(/,grounds=4,groundsHold=2000$/);
    expect(roam3dParamsKey(roam3dParams(small(1, { life: 40, wearShelter: 3, grounds: 4, groundsHold: 2000 })))).toMatch(/,wearShelter=3,grounds=4,groundsHold=2000$/);
  });

  it('refuses one key without the other and values out of range', () => {
    expect(() => roam3dParams(small(1, { grounds: 4 }))).toThrow(/go together/);
    expect(() => roam3dParams(small(1, { groundsHold: 100 }))).toThrow(/go together/);
    for (const v of [0, 17, 1.5, -1]) expect(() => roam3dParams(small(1, { grounds: v, groundsHold: 100 }))).toThrow(/grounds/);
    for (const v of [0, 1_000_001, 2.5]) expect(() => roam3dParams(small(1, { grounds: 4, groundsHold: v }))).toThrow(/groundsHold/);
  });

  it('absent keys leave the world as it was, by digest, over 200 steps', () => {
    const a = foundRoam3d(small(2)), b = foundRoam3d(small(2, { grounds: undefined, groundsHold: undefined }));
    a.advance(200); b.advance(200);
    expect(b.digest()).toBe(a.digest());
  });

  it('with one ground every patch of a hold lands within one field voxel of that hold\'s column, and the column moves between holds', () => {
    const cfg = small(3, { grounds: 1, groundsHold: 60, patchEvery: 8, startPatches: 0, patchRadius: 0, thrust: false });
    const w = foundRoam3d(cfg, { founders: 0 });
    const d = w.dims;
    const drops = observedDrops(w, 240);
    // Every drop is one whole patch in one column, on a scheduled step.
    expect(drops.length).toBe(29); // steps 8, 16, ... 232
    for (const p of drops) { expect(p.amount).toBe(cfg.patchFood); expect(p.step % 8).toBe(0); expect(p.step).toBeGreaterThan(0); }
    const near = (a: number, b: number, n: number): boolean => { const k = ((a - b) % n + n) % n; return k <= 1 || k === n - 1; };
    const holds = new Map<number, string>();
    for (const p of drops) {
      const hold = Math.floor(p.step / 60);
      const col = roamHash(cfg.seed, hold, 0, R3_CH.GROUND);
      expect(near(p.vx, col % d.fx, d.fx)).toBe(true);
      expect(near(p.vz, (col >>> 16) % d.fz, d.fz)).toBe(true);
      holds.set(hold, `${col % d.fx},${(col >>> 16) % d.fz}`);
    }
    expect(holds.size).toBe(4);
    expect(new Set(holds.values()).size).toBeGreaterThan(1);
    expect(w.residual()).toBe(0);
  });

  it('puts the food where the rule says: the water gained in a snow step is centred on the ground', () => {
    const cfg = small(5, { grounds: 1, groundsHold: 1000, patchEvery: 2, startPatches: 0, patchRadius: 0, sink: 1 / 1024, thrust: false });
    const w = foundRoam3d(cfg, { founders: 0 });
    const d = w.dims;
    w.advance(2); // steps 0 and 1: no patch yet (step 0 never snows, 1 is odd)
    const before = Uint32Array.from(w.fields.waterFood);
    const t = w.step;
    w.advance(1);
    const rnd = roamHash(cfg.seed, t, 0, R3_CH.PATCH);
    const col = roamHash(cfg.seed, 0, 0, R3_CH.GROUND);
    const vx = ((col % d.fx) + ((rnd >>> 8) % 3) + d.fx - 1) % d.fx, vz = (((col >>> 16) % d.fz) + ((rnd >>> 12) % 3) + d.fz - 1) % d.fz;
    // The patch may already have sunk a layer by the end of the step, but only straight down: same x and z.
    let gained = 0;
    const places = new Set<string>();
    w.fields.waterFood.forEach((v, i) => { if (v !== before[i]) { gained += v - before[i]!; places.add(`${i % d.fx},${Math.floor(i / d.fx) % d.fz}`); } });
    expect(gained).toBe(cfg.patchFood);
    expect([...places]).toEqual([`${vx},${vz}`]);
  });

  it('pins a free run with grounds and both size rules', () => {
    const w = foundRoam3d(small(1, { grounds: 2, groundsHold: 100, drain: 1, seal: 150, life: 200, wearShelter: 3 }));
    w.advance(400);
    expect(w.residual()).toBe(0);
    expect(w.digest()).toBe('d51e4b04379e4c96');
  });
});

describe('softroam3d drifting grounds', () => {
  it('is off by default, needs grounds, and refuses values out of range', () => {
    const p = roam3dParams(small(1, { grounds: 2, groundsHold: 100 }));
    expect(p.groundsDrift).toBe(0);
    expect(roam3dParamsKey(p)).not.toContain('groundsDrift');
    expect(roam3dParamsKey(roam3dParams(small(1, { grounds: 2, groundsHold: 100, groundsDrift: 7 })))).toMatch(/groundsHold=100,groundsDrift=7$/);
    expect(() => roam3dParams(small(1, { groundsDrift: 10 }))).toThrow(/needs grounds/);
    for (const v of [0, 1_000_001, 2.5, -1]) expect(() => roam3dParams(small(1, { grounds: 2, groundsHold: 100, groundsDrift: v }))).toThrow(/groundsDrift/);
  });

  it('an absent drift key leaves a world with grounds as it was, by digest', () => {
    const a = foundRoam3d(small(2, { grounds: 2, groundsHold: 100 })), b = foundRoam3d(small(2, { grounds: 2, groundsHold: 100, groundsDrift: undefined }));
    a.advance(200); b.advance(200);
    expect(b.digest()).toBe(a.digest());
  });

  it('each ground slides one column every groundsDrift steps along its own direction, right round the world', () => {
    // 16 columns across; one column every 8 steps, so 400 steps take a ground three times round. Seeds chosen below
    // cover all four directions between them.
    const dirs = new Set<number>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const cfg = small(seed, { grounds: 1, groundsHold: 1_000_000, groundsDrift: 8, patchEvery: 8, startPatches: 0, patchRadius: 0, thrust: false });
      const w = foundRoam3d(cfg, { founders: 0 });
      const d = w.dims;
      const drops = observedDrops(w, 400);
      expect(drops.length).toBe(49); // steps 8 ... 392; the reservoir holds 50 patches
      const col = roamHash(cfg.seed, 0, 0, R3_CH.GROUND), dir = roamHash(cfg.seed, 0, 0, R3_CH.GROUND_DIR) & 3;
      dirs.add(dir);
      for (const p of drops) {
        const n = Math.floor(p.step / 8), rnd = roamHash(cfg.seed, p.step, 0, R3_CH.PATCH);
        const sx = dir === 0 ? n : dir === 1 ? -n : 0, sz = dir === 2 ? n : dir === 3 ? -n : 0;
        const mod = (a: number, m: number): number => ((a % m) + m) % m;
        expect(p.vx).toBe(mod((col % d.fx) + ((rnd >>> 8) % 3) - 1 + sx, d.fx));
        expect(p.vz).toBe(mod(((col >>> 16) % d.fz) + ((rnd >>> 12) % 3) - 1 + sz, d.fz));
      }
      expect(w.residual()).toBe(0);
    }
    expect([...dirs].sort()).toEqual([0, 1, 2, 3]);
  });

  it('drift rides on top of the hold: the ground still jumps at each hold and keeps sliding', () => {
    const cfg = small(3, { grounds: 1, groundsHold: 60, groundsDrift: 16, patchEvery: 4, startPatches: 0, patchRadius: 0, thrust: false });
    const w = foundRoam3d(cfg, { founders: 0 });
    const d = w.dims, dir = roamHash(cfg.seed, 0, 0, R3_CH.GROUND_DIR) & 3;
    for (const p of observedDrops(w, 200)) {
      const col = roamHash(cfg.seed, Math.floor(p.step / 60), 0, R3_CH.GROUND), n = Math.floor(p.step / 16), rnd = roamHash(cfg.seed, p.step, 0, R3_CH.PATCH);
      const sx = dir === 0 ? n : dir === 1 ? -n : 0, sz = dir === 2 ? n : dir === 3 ? -n : 0;
      const mod = (a: number, m: number): number => ((a % m) + m) % m;
      expect([p.vx, p.vz]).toEqual([mod((col % d.fx) + ((rnd >>> 8) % 3) - 1 + sx, d.fx), mod(((col >>> 16) % d.fz) + ((rnd >>> 12) % 3) - 1 + sz, d.fz)]);
    }
  });
});
