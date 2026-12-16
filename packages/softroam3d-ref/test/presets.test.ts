/**
 * The world presets (`presets.ts`): the tank is the default aquarium to the bit, and each cube validates, founds every
 * founder and steps with matter exactly conserved. The only place a real 256 or 512 cube is built in this package's tests.
 */
import { describe, expect, it } from 'vitest';
import {
  defaultRoam3dConfig, foundRoam3d, foundRoam3dWorld, isRoam3dWorldId, R3_PLAN_ORDER, ROAM3D_WORLDS, roam3dConfigForWorld,
  roam3dDims, roam3dLabelFault, roam3dWorldPreset, validateRoam3dConfig, type Roam3dConfig, type Roam3dWorldId,
} from '../src/index.ts';

const IDS: readonly Roam3dWorldId[] = ['tank', 'cube128', 'cube256', 'cube512'];

describe('softroam3d world presets', () => {
  it('lists the tank and the three cubes, each with a name, a size and a sentence', () => {
    expect(ROAM3D_WORLDS.map((p) => p.id)).toEqual(IDS);
    for (const p of ROAM3D_WORLDS) {
      expect(p.label.length, p.id).toBeGreaterThan(2);
      expect(p.shortLabel.length, p.id).toBeGreaterThan(2);
      expect(p.description.length, p.id).toBeGreaterThan(40);
      expect(roam3dWorldPreset(p.id)).toBe(p);
      expect(Object.isFrozen(p)).toBe(true);
    }
    expect(new Set(ROAM3D_WORLDS.map((p) => p.label)).size).toBe(4);
    expect(new Set(ROAM3D_WORLDS.map((p) => p.shortLabel)).size).toBe(4);
    expect(Object.isFrozen(ROAM3D_WORLDS)).toBe(true);
    for (const id of IDS) expect(isRoam3dWorldId(id)).toBe(true);
    for (const no of ['classic', 'cube', 'Tank', '', 'cube1024', 'constructor', 'toString']) expect(isRoam3dWorldId(no), no).toBe(false);
    expect(() => roam3dWorldPreset('cube64' as Roam3dWorldId)).toThrow(/no world called cube64 \(tank, cube128, cube256, cube512\)/);
    expect(() => roam3dConfigForWorld('nope' as Roam3dWorldId)).toThrow(/no world called nope/);
  });

  it('the tank is the default aquarium: the same config key for key, with no fieldTiles, and the same founded world', () => {
    const tank = roam3dConfigForWorld('tank', 1);
    expect(tank).toEqual(defaultRoam3dConfig());
    expect(Object.keys(tank)).toEqual(Object.keys(defaultRoam3dConfig()));
    expect(Object.hasOwn(tank, 'fieldTiles')).toBe(false);
    expect(roam3dConfigForWorld('tank')).toEqual(defaultRoam3dConfig());
    expect(roam3dWorldPreset('tank').founders).toBe(160);
    const a = foundRoam3dWorld('tank', 1);
    const b = foundRoam3d(defaultRoam3dConfig());
    expect(a.paramsKey).toBe(b.paramsKey);
    expect(a.digest()).toBe(b.digest());
    a.advance(50);
    expect(a.digest()).toBe('c23b215dcf54acbf'); // pins.test.ts: the default aquarium, seed 1, step 50
  });

  it('every config is fresh, takes its seed, and differs from the tank only in the keys its preset names', () => {
    const base = defaultRoam3dConfig();
    const changed: Record<Roam3dWorldId, (keyof Roam3dConfig)[]> = {
      tank: [],
      cube128: ['height', 'cap', 'matter', 'patchEvery', 'startPatches'],
      cube256: ['size', 'height', 'cap', 'matter', 'patchFood', 'patchEvery', 'startPatches', 'fieldTiles'],
      cube512: ['size', 'height', 'cap', 'matter', 'patchFood', 'patchEvery', 'startPatches', 'fieldTiles'],
    };
    for (const p of ROAM3D_WORLDS) {
      const c = p.config();
      expect(c.seed, p.id).toBe(1);
      expect(p.config(77).seed, p.id).toBe(77);
      expect(roam3dConfigForWorld(p.id, 4_000_000_000).seed, p.id).toBe(4_000_000_000);
      expect({ ...p.config(77), seed: 1 }, p.id).toEqual(c);
      // A fresh object each time: a caller may change its copy.
      expect(p.config()).not.toBe(c);
      c.matter = 5;
      expect(p.config().matter, p.id).not.toBe(5);
      const fresh = p.config() as unknown as Record<string, unknown>;
      const keys = new Set([...Object.keys(base), ...Object.keys(fresh)]);
      const diff = [...keys].filter((k) => fresh[k] !== (base as unknown as Record<string, unknown>)[k]).sort();
      expect(diff, p.id).toEqual([...changed[p.id]].sort());
      expect(() => validateRoam3dConfig(p.config(3)), p.id).not.toThrow();
    }
  });

  it('the numbers of each world', () => {
    const table = ROAM3D_WORLDS.map((p) => {
      const c = p.config();
      return [p.id, c.size, c.height, c.cap, c.fieldTiles, c.matter, c.patchFood, c.patchEvery, c.startPatches, p.founders, p.allowCpu];
    });
    expect(table).toEqual([
      ['tank', 128, 32, 8192, undefined, 600_000, 3000, 6, 40, 160, true],
      ['cube128', 128, 128, 32768, undefined, 2_400_000, 3000, 2, 160, 640, true],
      ['cube256', 256, 256, 131072, 4, 9_600_000, 12000, 2, 160, 2560, false],
      ['cube512', 512, 512, 131072, 8, 9_600_000, 12000, 2, 160, 2560, false],
    ]);
    for (const p of ROAM3D_WORLDS) {
      const c = p.config();
      const d = roam3dDims(c);
      // The tank's ratios: 73.24 matter and 1/51.2 founders a slot, a fifth of the matter in the patches at step 0.
      expect(c.matter / c.cap, p.id).toBeCloseTo(600_000 / 8192, 10);
      expect(p.founders, p.id).toBe(c.cap / 51.2);
      expect(c.startPatches * c.patchFood, p.id).toBe(c.matter / 5);
      expect(p.founders % R3_PLAN_ORDER.length, p.id).toBe(0);
      // Each cube's field is 64 a side, whatever its size; the buckets stay 2 tiles.
      if (p.id !== 'tank') expect([d.fx, d.fy, d.fz, d.fieldCount], p.id).toEqual([64, 64, 64, 262144]);
      expect([d.cx, d.cy, d.cz], p.id).toEqual([c.size / 2, c.height / 2, c.size / 2]);
      // The description names the slots the config has (so the two cannot drift apart unnoticed).
      expect(p.description, p.id).toContain(c.cap.toLocaleString('en-US'));
      expect(p.shortLabel, p.id).toContain(String(c.size));
      expect(p.label === 'Tank' || p.label === `Cube ${c.size}`, p.id).toBe(true);
    }
  });

  for (const id of ['cube128', 'cube256', 'cube512'] as const) {
    it(`${id} founds every founder and steps with the residual at exactly 0`, () => {
      const p = roam3dWorldPreset(id);
      const w = foundRoam3dWorld(id, 1);
      const first = w.digest();
      const c0 = w.census();
      expect(c0.cells).toBe(p.founders);
      expect(c0.bodies).toBe(p.founders);
      expect(c0.residual).toBe(0);
      expect(w.residual()).toBe(0);
      // The patches at step 0, all of them (the reservoir could pay), and each founder's 199.
      expect(c0.patches).toBe(160);
      expect(c0.waterFood).toBe(160 * p.config().patchFood);
      expect(c0.held).toBe(p.founders * 199);
      expect(w.fields.waterFood.length).toBe(262144);
      expect(w.fields.scent.length).toBe(262144);
      expect(roam3dLabelFault(w.cells, w.dims.cap)).toBeNull();
      // Every founder inside the world, off the floor and under the surface.
      const c = w.cells;
      for (const s of w.liveSlots()) {
        if (c.x[s] < 0 || c.x[s] >= w.dims.spanXZ || c.z[s] < 0 || c.z[s] >= w.dims.spanXZ || c.y[s] < 512 || c.y[s] > w.dims.spanY - 512) throw new Error(`founder in slot ${s} is out of place`);
      }
      for (let i = 0; i < 12; i++) {
        w.stepOnce();
        expect(w.residual(), `step ${w.step}`).toBe(0);
      }
      const c1 = w.census();
      expect(c1.ccUnconverged).toBe(0);
      expect(c1.cells).toBeGreaterThanOrEqual(p.founders);
      // Snow every second step after 0: steps 2, 4, 6, 8 and 10 of the twelve.
      expect(c1.patches).toBe(160 + 5);
      expect(roam3dLabelFault(w.cells, w.dims.cap)).toBeNull();
      // A second founding of the same seed is the same world; another seed is another.
      const again = foundRoam3dWorld(id, 1);
      expect(again.digest()).toBe(first);
      again.advance(12);
      expect(again.digest()).toBe(w.digest());
      expect(foundRoam3dWorld(id, 2).digest()).not.toBe(first);
    }, 60_000);
  }
});
