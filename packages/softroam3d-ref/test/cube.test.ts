/**
 * Cube worlds (2026-11-29): the geometry up to 512 tiles on a side and 131,072 slots, field voxels of 2, 4 or 8 tiles
 * (`fieldTiles`), matter up to 2^30, and the three bounds that only a large world reaches (the spring cap on a bond the
 * height of a 512-tile column, the founders' gap in a wide world, the u32 products that take an amount of matter).
 *
 * Nothing here pins a digest of a 4- or 8-tile world: `pins.test.ts` holds the pinned digests, all of 2-tile worlds, and
 * they did not move. The guard tests were each watched failing with their fix taken out.
 */
import { describe, expect, it } from 'vitest';
import {
  coarseIndex, defaultRoam3dConfig, fieldIndex, floorIndex, foundRoam3d, lerp10, makeFields, R3_CAP_MAX, R3_CH, R3_D,
  R3_FIELD_VOXELS_MAX, R3_GAP_MAX, R3_PLANS, R3_SCENT_SCALE, R3_SIZE_MAX, R3_U, r3Spaced, roam3dDims, roam3dLabelFault,
  roam3dParams, roam3dParamsKey, roamHash, Roam3dWorld, validateRoam3dConfig, wrapDelta, type Roam3dConfig,
  type Roam3dFounder, type Roam3dGeometry,
} from '../src/index.ts';

type Tiles = 2 | 4 | 8;
const TILES: readonly Tiles[] = [2, 4, 8];

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });

/** 64 x 64 x 32, the smallest world that takes every fieldTiles (8 x 4 x 8 field voxels at 8 tiles). */
const mid = (seed: number, T: Tiles, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 64, height: 32, cap: 4096, matter: 160000, patchFood: 800, startPatches: 24, seed, fieldTiles: T, ...extra });

const still = { chase: 0, drive: 0, turn: -512, lift: 0, plan: R3_PLANS.speck, family: 1 } as const;

/** Set a live cell's store, paying the difference to or from the reservoir so matter stays exact. */
function setStore(w: Roam3dWorld, s: number, v: number): void {
  w.reservoir += w.cells.store[s] - v;
  w.cells.store[s] = v;
}

/** Put food in a field voxel of water, paid from the reservoir. */
function setWater(w: Roam3dWorld, v: number, amount: number): void {
  w.reservoir += w.fields.waterFood[v] - amount;
  w.fields.waterFood[v] = amount;
}

/** The kernel's private parts a test reaches for. */
type Inner = {
  fX: Int32Array; fY: Int32Array; fZ: Int32Array;
  tX: Int32Array; tY: Int32Array; tZ: Int32Array;
  spring(a: number, b: number, rest: number, k: number, sub: number): void;
  scentAt(px: number, py: number, pz: number): number;
  relaxScent(): void;
};
const inner = (w: Roam3dWorld): Inner => w as unknown as Inner;

// ------------------------------------------------------------------------------------------------------------ geometry

describe('cube geometry', () => {
  it('128, 256 and 512 cubes have the dims the twins and the renderer read', () => {
    const a = roam3dDims({ size: 128, height: 128, cap: 32768 });
    expect([a.spanXZ, a.spanY, a.floorCount]).toEqual([131072, 131072, 16384]);
    expect([a.cx, a.cy, a.cz, a.coarseCount]).toEqual([64, 64, 64, 262144]);
    expect([a.sx, a.sy, a.sz, a.superCount]).toEqual([32, 32, 32, 32768]);
    expect([a.fieldTiles, a.fieldLog, a.fieldShift, a.fx, a.fy, a.fz, a.fieldCount]).toEqual([2, 1, 11, 64, 64, 64, 262144]);

    const b = roam3dDims({ size: 256, height: 256, cap: 131072, fieldTiles: 4 });
    expect([b.spanXZ, b.spanY, b.floorCount]).toEqual([262144, 262144, 65536]);
    // The buckets stay 2 tiles: 128 a side. The field is 64 a side.
    expect([b.cx, b.cy, b.cz, b.coarseCount]).toEqual([128, 128, 128, 2097152]);
    expect([b.sx, b.sy, b.sz, b.superCount]).toEqual([64, 64, 64, 262144]);
    expect([b.fieldTiles, b.fieldLog, b.fieldShift, b.fx, b.fy, b.fz, b.fieldCount]).toEqual([4, 2, 12, 64, 64, 64, 262144]);

    const c = roam3dDims({ size: 512, height: 512, cap: 131072, fieldTiles: 8 });
    expect([c.spanXZ, c.spanY, c.floorCount]).toEqual([524288, 524288, 262144]);
    expect([c.cx, c.cy, c.cz, c.coarseCount]).toEqual([256, 256, 256, 16777216]);
    expect([c.sx, c.sy, c.sz, c.superCount]).toEqual([128, 128, 128, 2097152]);
    expect([c.fieldTiles, c.fieldLog, c.fieldShift, c.fx, c.fy, c.fz, c.fieldCount]).toEqual([8, 3, 13, 64, 64, 64, 262144]);
    expect(c.cap).toBe(131072);
  });

  it('fieldTiles absent is 2, and at 2 the field grid is the bucket grid', () => {
    for (const g of [{ size: 128, height: 32, cap: 8192 }, { size: 16, height: 8, cap: 256 }, { size: 256, height: 64, cap: 1024 }]) {
      const d = roam3dDims(g);
      expect(roam3dDims({ ...g, fieldTiles: 2 })).toEqual(d);
      expect(roam3dDims({ ...g, fieldTiles: undefined })).toEqual(d);
      expect([d.fieldTiles, d.fieldLog, d.fieldShift]).toEqual([2, 1, 11]);
      expect([d.fx, d.fy, d.fz, d.fieldCount]).toEqual([d.cx, d.cy, d.cz, d.coarseCount]);
    }
  });

  it('takes sizes and heights from 16 and 8 to 512 and caps from 256 to 131,072, and nothing past them', () => {
    expect([R3_SIZE_MAX, R3_CAP_MAX, R3_FIELD_VOXELS_MAX]).toEqual([512, 131072, 2097152]);
    const ok: Roam3dGeometry[] = [
      { size: 16, height: 8, cap: 256 }, { size: 512, height: 8, cap: 256 }, { size: 16, height: 512, cap: 131072 },
      { size: 256, height: 256, cap: 131072 }, { size: 512, height: 512, cap: 131072, fieldTiles: 4 },
    ];
    for (const g of ok) expect(() => roam3dDims(g), JSON.stringify(g)).not.toThrow();
    const bad: [Roam3dGeometry, RegExp][] = [
      [{ size: 1024, height: 32, cap: 8192, fieldTiles: 8 }, /size must be a power of two from 16 to 512/],
      [{ size: 8, height: 32, cap: 8192 }, /size/],
      [{ size: 384, height: 32, cap: 8192 }, /size/],
      [{ size: 128, height: 1024, cap: 8192, fieldTiles: 8 }, /height must be a power of two from 8 to 512/],
      [{ size: 128, height: 4, cap: 8192 }, /height/],
      [{ size: 128, height: 32, cap: 262144 }, /cap must be a power of two from 256 to 131072/],
      [{ size: 128, height: 32, cap: 128 }, /cap/],
      [{ size: 128, height: 32, cap: 100000 }, /cap/],
    ];
    for (const [g, why] of bad) expect(() => roam3dDims(g), JSON.stringify(g)).toThrow(why);
  });

  it('fieldTiles is 2, 4 or 8, on a world at least 8 voxels wide and 4 high', () => {
    const g = { size: 128, height: 128, cap: 8192 };
    for (const T of [0, 1, 3, 6, 16, -2, 2.5, NaN, null, '4', true]) {
      expect(() => roam3dDims({ ...g, fieldTiles: T as unknown as Tiles }), String(T)).toThrow(/fieldTiles must be 2, 4 or 8/);
    }
    for (const T of TILES) expect(roam3dDims({ ...g, fieldTiles: T }).fieldCount).toBe((128 / T) ** 3);
    // The smallest world of each: 8 x 4 x 8 field voxels, as the smallest 2-tile world (16 x 8) always was.
    for (const T of TILES) {
      const d = roam3dDims({ size: 8 * T, height: 4 * T, cap: 256, fieldTiles: T });
      expect([d.fx, d.fy, d.fz, d.fieldCount]).toEqual([8, 4, 8, 256]);
    }
    expect(() => roam3dDims({ size: 16, height: 16, cap: 256, fieldTiles: 4 })).toThrow(/fieldTiles 4 needs a size of at least 32 and a height of at least 16/);
    expect(() => roam3dDims({ size: 32, height: 8, cap: 256, fieldTiles: 4 })).toThrow(/fieldTiles 4 needs/);
    expect(() => roam3dDims({ size: 32, height: 32, cap: 256, fieldTiles: 8 })).toThrow(/fieldTiles 8 needs a size of at least 64 and a height of at least 32/);
    expect(() => roam3dDims({ size: 64, height: 16, cap: 256, fieldTiles: 8 })).toThrow(/fieldTiles 8 needs/);
  });

  it('refuses more than 2,097,152 field voxels: a 512 cube needs fieldTiles 4 or 8', () => {
    const cube = { size: 512, height: 512, cap: 131072 };
    expect(() => roam3dDims(cube)).toThrow(/16777216 field voxels, over 2097152/);
    expect(() => roam3dDims({ ...cube, fieldTiles: 2 })).toThrow(/field voxels/);
    // Exactly at the limit: a 512 cube at 4 tiles, a 256 cube at 2, and a 512-wide world 64 high at 2.
    expect(roam3dDims({ ...cube, fieldTiles: 4 }).fieldCount).toBe(2097152);
    expect(roam3dDims({ size: 256, height: 256, cap: 131072 }).fieldCount).toBe(2097152);
    expect(roam3dDims({ size: 512, height: 64, cap: 131072 }).fieldCount).toBe(2097152);
    expect(() => roam3dDims({ size: 512, height: 128, cap: 131072 })).toThrow(/field voxels/);
    expect(roam3dDims({ ...cube, fieldTiles: 8 }).fieldCount).toBe(262144);
  });

  it('a config takes fieldTiles as geometry: validated, an unknown neighbour still refused, and no part of the params', () => {
    const cfg = mid(1, 4);
    expect(() => validateRoam3dConfig(cfg)).not.toThrow();
    expect(() => validateRoam3dConfig({ ...cfg, fieldTiles: 3 as unknown as Tiles })).toThrow(/fieldTiles must be 2, 4 or 8/);
    expect(() => validateRoam3dConfig({ ...cfg, fieldTile: 4 } as unknown as Roam3dConfig)).toThrow(/unknown config key fieldTile/);
    expect(Object.hasOwn(defaultRoam3dConfig(), 'fieldTiles')).toBe(false);
    // The params (the GPU's uniforms, a snapshot's key) do not carry it. snowLo counts field layers, so it follows the
    // field's height, as it follows the world's.
    const p2 = roam3dParams(mid(1, 2)), p4 = roam3dParams(mid(1, 4)), p8 = roam3dParams(mid(1, 8));
    expect(Object.keys(p4)).toEqual(Object.keys(roam3dParams(defaultRoam3dConfig())));
    expect(Object.hasOwn(p4, 'fieldTiles')).toBe(false);
    expect([p2.snowLo, p4.snowLo, p8.snowLo]).toEqual([8, 4, 2]);
    expect({ ...p4, snowLo: 0 }).toEqual({ ...p2, snowLo: 0 });
    expect({ ...p8, snowLo: 0 }).toEqual({ ...p2, snowLo: 0 });
    // 2 and absent: the same params key.
    const absent = { ...mid(1, 2) };
    delete absent.fieldTiles;
    expect(roam3dParamsKey(roam3dParams(absent))).toBe(roam3dParamsKey(p2));
  });

  it('fieldIndex is coarseIndex at 2 tiles, and a field voxel holds exactly its (fieldTiles / 2)^3 buckets', () => {
    for (const T of TILES) {
      const d = roam3dDims({ size: 64, height: 32, cap: 256, fieldTiles: T });
      const k = d.fieldLog - 1;
      const fields = makeFields(d);
      expect([fields.floorFood.length, fields.waterFood.length, fields.scent.length]).toEqual([d.floorCount, d.fieldCount, d.fieldCount]);
      const seen = new Map<number, Set<number>>();
      const probe = (x: number, y: number, z: number): void => {
        const f = fieldIndex(d, x, y, z);
        const b = coarseIndex(d, x, y, z);
        if (T === 2) expect(f).toBe(b);
        // Bucket (bx, by, bz) lies in field voxel (bx >> k, by >> k, bz >> k).
        const bx = b % d.cx, bz = ((b - bx) / d.cx) % d.cz, by = (b - bx - bz * d.cx) / (d.cx * d.cz);
        expect(f, `${x} ${y} ${z}`).toBe(((by >> k) * d.fz + (bz >> k)) * d.fx + (bx >> k));
        expect(f >= 0 && f < d.fieldCount).toBe(true);
        let set = seen.get(f);
        if (!set) seen.set(f, (set = new Set()));
        set.add(b);
      };
      // Every bucket once, by its centre.
      for (let by = 0; by < d.cy; by++) for (let bz = 0; bz < d.cz; bz++) for (let bx = 0; bx < d.cx; bx++) probe(bx * 2048 + 1024, by * 2048 + 1024, bz * 2048 + 1024);
      expect(seen.size).toBe(d.fieldCount);
      for (const set of seen.values()) expect(set.size).toBe((T / 2) ** 3);
      // The edges: the floor, the surface itself (y = spanY is a legal height, held in the top layer), the last unit
      // of the ring, and positions off the ring, which wrap as the bucket index does.
      for (const [x, y, z] of [[0, 0, 0], [d.spanXZ - 1, d.spanY, d.spanXZ - 1], [5000, d.spanY + 3000, 7000], [5000, -1, 7000], [-1, 100, d.spanXZ], [d.spanXZ + 4097, 9000, -8193]]) probe(x, y, z);
      expect(fieldIndex(d, 0, d.spanY, 0)).toBe((d.fy - 1) * d.fx * d.fz);
    }
  });
});

// ------------------------------------------------------------------------------------------------------------ fieldTiles 2 is the old world

describe('fieldTiles 2 equals absent', () => {
  it('by digest at every step, by params key, and by snapshot', () => {
    const a = foundRoam3d(small(1));
    const b = foundRoam3d(small(1, { fieldTiles: 2 }));
    expect(b.paramsKey).toBe(a.paramsKey);
    expect(b.digest()).toBe(a.digest());
    expect(a.digest()).toBe('ca45015cfeb9808d'); // pins.test.ts, seed 1, step 0
    for (let i = 0; i < 100; i++) {
      a.stepOnce();
      b.stepOnce();
      expect(b.digest(), `step ${a.step}`).toBe(a.digest());
    }
    expect(a.digest()).toBe('de0d9e1c078da10b'); // pins.test.ts, seed 1, step 100
    // Neither snapshot carries the key, so each is the other's, key for key.
    expect(b.snapshot()).toEqual(a.snapshot());
    expect(Object.keys(b.snapshot())).toEqual(['size', 'height', 'cap', 'paramsKey', 'step', 'nextCid', 'reservoir', 'cells', 'fields']);
    const c = new Roam3dWorld(small(1));
    c.restore(b.snapshot());
    expect(c.digest()).toBe(a.digest());
  });

  it('the hunt rules too', () => {
    const hunt = { kinds: true, drain: 4, sight: 5, shellBite: 0.5 };
    const a = foundRoam3d(small(1, hunt));
    const b = foundRoam3d(small(1, { ...hunt, fieldTiles: 2 }));
    a.advance(200);
    b.advance(200);
    expect(b.digest()).toBe(a.digest());
  });
});

// ------------------------------------------------------------------------------------------------------------ worlds at 4 and 8 tiles

describe('worlds with field voxels of 4 and 8 tiles', () => {
  for (const T of [4, 8] as const) {
    it(`64 x 64 x 32 at fieldTiles ${T}: the conservation residual is exactly 0 at every step, on two seeds`, () => {
      for (const seed of [1, 2]) {
        const w = foundRoam3d(mid(seed, T));
        expect(w.residual()).toBe(0);
        expect(w.fields.waterFood.length).toBe((64 / T) * (32 / T) * (64 / T));
        let floorMost = 0;
        for (let i = 0; i < 600; i++) {
          w.stepOnce();
          if (w.residual() !== 0) throw new Error(`fieldTiles ${T} seed ${seed} step ${w.step}: residual ${w.residual()}`);
          if (i % 20 === 0) {
            expect(roam3dLabelFault(w.cells, w.dims.cap), `step ${w.step}`).toBeNull();
            let f = 0;
            for (const v of w.fields.floorFood) f += v;
            if (f > floorMost) floorMost = f;
          }
        }
        const c = w.census();
        expect(c.residual).toBe(0);
        expect(c.ccUnconverged).toBe(0);
        // The run exercised every path that moves matter: snow fell and sank to the floor, cells ate, divided and died.
        expect(c.patches).toBeGreaterThan(100);
        expect(floorMost).toBeGreaterThan(1000);
        expect(c.divisions).toBeGreaterThan(100);
        expect(c.deaths).toBeGreaterThan(20);
        expect(c.cells).toBeGreaterThan(100);
        for (const v of w.fields.scent) if (v > (1 << 20) - 1) throw new Error('scent past R3_SCENT_MAX');
      }
    }, 60_000);

    it(`fieldTiles ${T}: one seed gives one history, and the hunt rules conserve too`, () => {
      const a = foundRoam3d(mid(7, T));
      const b = foundRoam3d(mid(7, T));
      a.advance(200);
      b.advance(200);
      expect(b.digest()).toBe(a.digest());
      // Not the 2-tile world's history: the field is another grid.
      const two = foundRoam3d(mid(7, 2));
      two.advance(200);
      expect(two.digest()).not.toBe(a.digest());
      const h = foundRoam3d(mid(1, T, { kinds: true, drain: 4, sight: 5, shellBite: 0.5 }));
      for (let i = 0; i < 400; i++) {
        h.stepOnce();
        if (h.residual() !== 0) throw new Error(`hunt, fieldTiles ${T}, step ${h.step}: residual ${h.residual()}`);
      }
      expect(h.census().ccUnconverged).toBe(0);
    }, 60_000);
  }

  for (const T of TILES) {
    it(`fieldTiles ${T}: what sinks from a bottom voxel settles on the ${T * T} tiles under it, exactly`, () => {
      // sink 1: all of a voxel's food goes down a layer each step. No recycling, so the floor keeps what lands.
      const w = new Roam3dWorld(mid(5, T, { startPatches: 0, sink: 1, recycle: 0, scentIters: 0, cap: 256 }));
      const d = w.dims;
      const T2 = T * T;
      const layer = d.fx * d.fz;
      // Six bottom voxels, each with an amount that is not a multiple of T2: the remainder goes one unit each to that
      // many tiles, counted from a hashed start in the order z then x within the voxel.
      const voxels: [number, number, number][] = [[3, 5, 1007], [0, 0, 3], [7, 7, 64 * 9 + 63], [1, 6, 130], [6, 1, 77], [4, 4, 12345]];
      for (const [vx, vz, amount] of voxels) setWater(w, vz * d.fx + vx, amount);
      // And a voxel one layer up, whose food must reach the bottom voxel and not the floor this step.
      setWater(w, layer + 5 * d.fx + 3, 55);
      const step = w.step;
      w.fieldsStep();
      const starts = new Set<number>();
      let landed = 0;
      for (const [vx, vz, amount] of voxels) {
        const v0 = vz * d.fx + vx;
        const k0 = roamHash(w.params.seed, step, v0, R3_CH.SETTLE) % T2;
        starts.add(k0);
        const base = Math.floor(amount / T2), extra = amount % T2;
        let sum = 0;
        for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
          // The tile's place in the voxel, and how far past the start it comes round.
          const place = j * T + i;
          const after = (place - k0 + T2) % T2;
          const f = w.fields.floorFood[(vz * T + j) * d.size + vx * T + i];
          expect(f, `voxel ${vx},${vz} tile ${i},${j}`).toBe(base + (after < extra ? 1 : 0));
          sum += f;
        }
        expect(sum).toBe(amount);
        landed += amount;
      }
      // The start is drawn over all T2 places: past the first four wherever there are more (or this proves nothing of it).
      if (T > 2) expect([...starts].some((k) => k >= 4)).toBe(true);
      // Nothing on any other tile.
      let floor = 0;
      for (const f of w.fields.floorFood) floor += f;
      expect(floor).toBe(landed);
      expect(w.fields.waterFood[5 * d.fx + 3]).toBe(55);
      expect(w.fields.waterFood[layer + 5 * d.fx + 3]).toBe(0);
      expect(w.residual()).toBe(0);
    });

    it(`fieldTiles ${T}: the scent source of a bottom voxel counts the food on every tile under it`, () => {
      const w = new Roam3dWorld(mid(5, T, { startPatches: 0, scentIters: 1, cap: 256 }));
      const d = w.dims;
      const vx = 6, vz = 2;
      const v0 = vz * d.fx + vx;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        w.fields.floorFood.fill(0);
        w.fields.scent.fill(0);
        w.fields.floorFood[(vz * T + j) * d.size + vx * T + i] = 5;
        inner(w).relaxScent();
        // One pass from an empty field: each voxel's scent is its own source.
        let lit = 0;
        for (let v = 0; v < d.fieldCount; v++) if (w.fields.scent[v] !== 0) lit++;
        expect(lit, `tile ${i},${j}`).toBe(1);
        expect(w.fields.scent[v0], `tile ${i},${j}`).toBe(5 * R3_SCENT_SCALE);
        // And the tile's own voxel, by the index the eating code uses.
        expect(fieldIndex(d, (vx * T + i) * R3_U + 500, 100, (vz * T + j) * R3_U + 500)).toBe(v0);
        expect(floorIndex(d, (vx * T + i) * R3_U + 500, (vz * T + j) * R3_U + 500)).toBe((vz * T + j) * d.size + vx * T + i);
      }
    });

    it(`fieldTiles ${T}: the scent is read between voxel centres, a quarter of the way being a quarter of the difference`, () => {
      const w = new Roam3dWorld(mid(5, T, { startPatches: 0, cap: 256 }));
      const d = w.dims;
      const side = T * R3_U;
      const at = (vx: number, vy: number, vz: number): number => (vy * d.fz + vz) * d.fx + vx;
      const centre = (v: number): number => v * side + side / 2;
      const s = w.fields.scent;
      const k = inner(w);
      s[at(3, 1, 5)] = 1000;
      const [cx, cy, cz] = [centre(3), centre(1), centre(5)];
      expect(k.scentAt(cx, cy, cz)).toBe(1000);
      for (const [ox, oy, oz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        expect(k.scentAt(cx + ox * side / 4, cy + oy * side / 4, cz + oz * side / 4)).toBe(750);
        expect(k.scentAt(cx + ox * side / 2, cy + oy * side / 2, cz + oz * side / 2)).toBe(500);
        expect(k.scentAt(cx + ox * side, cy + oy * side, cz + oz * side)).toBe(0);
      }
      // The weight keeps 10 bits whatever the voxel's size: one step of it is fieldTiles units (1024 steps a voxel).
      expect(k.scentAt(cx + T - 1, cy, cz)).toBe(1000);
      expect(k.scentAt(cx + T, cy, cz)).toBe(lerp10(1000, 0, 1));
      expect(k.scentAt(cx + 2 * T, cy, cz)).toBe(lerp10(1000, 0, 2));
      expect([lerp10(1000, 0, 1), lerp10(1000, 0, 2)]).toEqual([999, 998]);
      // Across the wrap in x and z, and held at the floor and the surface in y.
      s.fill(0);
      s[at(0, 0, d.fz - 1)] = 800;
      s[at(d.fx - 1, 0, d.fz - 1)] = 400;
      expect(k.scentAt(0, centre(0), centre(d.fz - 1))).toBe(600);
      expect(k.scentAt(d.spanXZ, centre(0), centre(d.fz - 1))).toBe(600);
      expect(k.scentAt(centre(0), 0, centre(d.fz - 1))).toBe(800);
      expect(k.scentAt(centre(0), -side, centre(d.fz - 1))).toBe(800);
      s[at(0, d.fy - 1, 0)] = 900;
      expect(k.scentAt(centre(0), d.spanY, centre(0))).toBe(900);
      expect(k.scentAt(centre(0), d.spanY + side, centre(0))).toBe(900);
      expect(k.scentAt(centre(0), centre(0), d.spanXZ - side / 2 + side / 4)).toBe(lerp10(800, 0, 256));
    });

    it(`fieldTiles ${T}: a chaser reads the slope one field voxel either side, past its own voxel`, () => {
      // scentGain 1 keeps the slopes off their limit, so the numbers show where the scent was read.
      const w = new Roam3dWorld(mid(5, T, { startPatches: 0, life: undefined, scentGain: 1, cap: 256 }));
      const d = w.dims;
      const side = T * R3_U;
      const at = (vx: number, vy: number, vz: number): number => (vy * d.fz + vz) * d.fx + vx;
      const centre = (v: number): number => v * side + side / 2;
      const [s] = w.found([{ ...still, chase: 256, x: centre(3), y: centre(1), z: centre(4) }]);
      const sc = w.fields.scent;
      // Its own voxel is the strongest of all, and tells it nothing: the slope is the two voxels either side.
      sc[at(3, 1, 4)] = 1000;
      sc[at(4, 1, 4)] = 300; sc[at(2, 1, 4)] = 100;
      sc[at(3, 2, 4)] = 40; sc[at(3, 0, 4)] = 10;
      sc[at(3, 1, 5)] = 0; sc[at(3, 1, 3)] = 80;
      w.labelBodies();
      w.bodyStats();
      w.commands();
      // slope1 at gain 1: (e - w) 1024 / (e + w + 1), cut toward zero; then chase 256 of 512.
      const slope = (e: number, o: number): number => Math.trunc(((e - o) * 1024) / (e + o + 1));
      const want = [slope(300, 100), slope(40, 10), slope(0, 80)].map((g) => Math.trunc((256 * g) / 512));
      expect(want).toEqual([255, 301, -505]);
      const k = inner(w);
      expect([k.tX[s], k.tY[s], k.tZ[s]]).toEqual(want);
    });

    it(`fieldTiles ${T}: a chaser swims up the scent toward food two voxels away`, () => {
      const w = new Roam3dWorld(mid(5, T, { startPatches: 0, life: undefined, sink: 1 / 1024, cap: 256 }));
      const d = w.dims;
      const side = T * R3_U;
      const y = d.spanY >> 1;
      const [s] = w.found([{ ...still, chase: 512, lift: 0, x: 3 * side + side / 2, y, z: 3 * side + side / 2 }]);
      // Food two voxels along +x and two along -z, at the cell's height.
      const v = (fieldIndex(d, 5 * side + 10, y, 1 * side + 10));
      setWater(w, v, 5000);
      const x0 = w.cells.x[s], z0 = w.cells.z[s];
      w.advance(25);
      expect(w.cells.x[s]).toBeGreaterThan(x0 + 200);
      expect(w.cells.z[s]).toBeLessThan(z0 - 200);
      expect(w.residual()).toBe(0);
    });

    it(`fieldTiles ${T}: a patch of snow spreads over the field voxels within its radius, and a dead cell's store joins its field voxel`, () => {
      const w = new Roam3dWorld(mid(11, T, { startPatches: 3, patchFood: 801, patchRadius: 2, cap: 256, life: undefined }));
      const d = w.dims;
      const water = w.fields.waterFood;
      let sum = 0, lit = 0;
      for (const f of water) { sum += f; if (f > 0) lit++; }
      expect(sum).toBe(3 * 801);
      // A radius-2 ball holds 33 voxels; three patches light at most 99, and at least one ball's worth (clipped at the top).
      expect(lit).toBeGreaterThan(15);
      expect(lit).toBeLessThanOrEqual(99);
      // No patch centre below snowLo (the upper half): with radius 2 nothing lies more than 2 layers under it.
      const lo = w.params.snowLo - 2;
      for (let v = 0; v < d.fieldCount; v++) if (water[v] > 0) expect(Math.floor(v / (d.fx * d.fz))).toBeGreaterThanOrEqual(lo);
      // A starving cell: its store goes to the field voxel it is in, and nowhere else.
      const [s] = w.found([{ ...still, x: 20000, y: 9000, z: 41000, store: 16 }]);
      setStore(w, s, 7);
      const v = fieldIndex(d, 20000, 9000, 41000);
      const before = water[v];
      w.die();
      expect(w.cells.alive[s]).toBe(0);
      expect(water[v]).toBe(before + 7);
      expect(w.residual()).toBe(0);
    });
  }
});

// ------------------------------------------------------------------------------------------------------------ the crowded voxel

describe('a crowded field voxel', () => {
  for (const T of TILES) {
    it(`fieldTiles ${T}: the askers of one field voxel share its food once, whichever of its buckets they sit in`, () => {
      const w = new Roam3dWorld(mid(3, T, { startPatches: 0, life: undefined, cap: 256 }));
      const d = w.dims;
      const c = w.cells;
      const side = T * R3_U;
      const vox: [number, number, number] = [3, 1, 2];
      const corner = vox.map((v) => v * side);
      // Eight askers, a non-asker (full) and an outsider just across the voxel's +x face, founded apart and then moved.
      const fs: Roam3dFounder[] = [];
      for (let i = 0; i < 10; i++) fs.push({ ...still, x: 3000 + i * 3000, y: 20000, z: 50000 });
      const slots = w.found(fs);
      expect(slots.every((s) => s >= 0)).toBe(true);
      const askers = slots.slice(0, 8);
      const [full, outsider] = [slots[8], slots[9]];
      // Askers 0..6 sit in seven of the voxel's eight octants (half a voxel apart per axis), so at 4 and 8 tiles each is
      // in a bucket of its own (at 2 tiles the voxel is one bucket). Asker 7 shares asker 0's bucket; the full cell
      // sits in the eighth octant.
      askers.forEach((s, i) => {
        const j = i === 7 ? 0 : i;
        c.x[s] = corner[0] + (j & 1) * (side / 2) + 100 + 40 * i;
        c.y[s] = corner[1] + ((j >> 1) & 1) * (side / 2) + 100 + 40 * i;
        c.z[s] = corner[2] + ((j >> 2) & 1) * (side / 2) + 100 + 40 * i;
      });
      [c.x[full], c.y[full], c.z[full]] = [corner[0] + side - 50, corner[1] + side - 50, corner[2] + side - 50];
      [c.x[outsider], c.y[outsider], c.z[outsider]] = [corner[0] + side + 50, corner[1] + 100, corner[2] + 100];
      const V = fieldIndex(d, c.x[askers[0]], c.y[askers[0]], c.z[askers[0]]);
      for (const s of [...askers, full]) expect(fieldIndex(d, c.x[s], c.y[s], c.z[s])).toBe(V);
      const VO = fieldIndex(d, c.x[outsider], c.y[outsider], c.z[outsider]);
      expect(VO).not.toBe(V);
      const buckets = new Set(askers.map((s) => coarseIndex(d, c.x[s], c.y[s], c.z[s])));
      expect(buckets.size).toBe(T === 2 ? 1 : 7);
      // The outsider's bucket touches the askers' voxel: it is a neighbour bucket, but not one of the voxel's own.
      expect(Math.abs(c.x[outsider] - (corner[0] + side))).toBeLessThan(2048);
      setStore(w, full, w.params.cap4);
      // 8 askers ask 3 each, 24 in all, of 13: each takes floor(3 * 13 / 24) = 1, and 5 units are left for the 5 askers
      // of lowest (draw, cid). Ranked bucket by bucket instead, every asker alone in its bucket would be first and take
      // one: 8 extra units of the 5 left.
      const bite = w.params.bite;
      expect(bite).toBe(3);
      setWater(w, V, 13);
      setWater(w, VO, 50);
      const before = askers.map((s) => c.store[s]);
      const fullBefore = c.store[full], outBefore = c.store[outsider];
      w.buildHash();
      w.eatWater();
      const draw = (s: number): number => roamHash(w.params.seed, w.step, c.cid[s], R3_CH.EAT_WATER);
      const ranked = [...askers].sort((a, b) => draw(a) - draw(b) || c.cid[a] - c.cid[b]);
      const lucky = new Set(ranked.slice(0, 5));
      askers.forEach((s, i) => expect(c.store[s] - before[i], `asker ${i}`).toBe(lucky.has(s) ? 2 : 1));
      expect(w.fields.waterFood[V]).toBe(0);
      expect(c.store[full]).toBe(fullBefore);
      // The outsider's voxel had plenty: its whole bite, and no part in the ranking next door.
      expect(c.store[outsider]).toBe(outBefore + bite);
      expect(w.fields.waterFood[VO]).toBe(50 - bite);
      expect(w.residual()).toBe(0);
    });
  }

  it('fieldTiles 8: the same with an asker in each of the 64 buckets, at every remainder from 1 to 63', () => {
    const w = new Roam3dWorld(mid(9, 8, { startPatches: 0, life: undefined, cap: 256 }));
    const d = w.dims;
    const c = w.cells;
    const fs: Roam3dFounder[] = [];
    for (let i = 0; i < 64; i++) fs.push({ ...still, x: (i % 8) * 2048 + 1024, y: 8192 + 1024, z: Math.floor(i / 8) * 2048 + 1024 });
    const slots = w.found(fs);
    expect(slots.every((s) => s >= 0)).toBe(true);
    // Field voxel (1, 2, 6): its 4 x 4 x 4 buckets, one asker in the middle of each.
    slots.forEach((s, i) => {
      c.x[s] = 1 * 8192 + (i & 3) * 2048 + 1024;
      c.y[s] = 2 * 8192 + ((i >> 2) & 3) * 2048 + 1024;
      c.z[s] = 6 * 8192 + ((i >> 4) & 3) * 2048 + 1024;
    });
    const V = fieldIndex(d, c.x[slots[0]], c.y[slots[0]], c.z[slots[0]]);
    expect(new Set(slots.map((s) => fieldIndex(d, c.x[s], c.y[s], c.z[s]))).size).toBe(1);
    expect(new Set(slots.map((s) => coarseIndex(d, c.x[s], c.y[s], c.z[s]))).size).toBe(64);
    const start = slots.map((s) => c.store[s]);
    const reset = (): void => slots.forEach((s, i) => setStore(w, s, start[i]));
    // 64 askers of 3: 192 asked. food = 64 + r gives each floor(3 (64 + r) / 192) = 1 and leaves r.
    for (let r = 1; r < 64; r++) {
      reset();
      setWater(w, V, 64 + r);
      w.buildHash();
      w.eatWater();
      const draw = (s: number): number => roamHash(w.params.seed, w.step, c.cid[s], R3_CH.EAT_WATER);
      const lucky = new Set([...slots].sort((a, b) => draw(a) - draw(b) || c.cid[a] - c.cid[b]).slice(0, r));
      let wrong = 0;
      slots.forEach((s, i) => { if (c.store[s] - start[i] !== (lucky.has(s) ? 2 : 1)) wrong++; });
      expect(wrong, `remainder ${r}`).toBe(0);
      expect(w.fields.waterFood[V], `remainder ${r}`).toBe(0);
      expect(w.residual(), `remainder ${r}`).toBe(0);
    }
  });
});

// ------------------------------------------------------------------------------------------------------------ the tall bond

describe('a bond the height of the column', () => {
  /** A column 16 tiles wide: cheap at any height (8 x height/2 x 8 buckets). */
  const column = (height: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
    ({ ...defaultRoam3dConfig(), size: 16, height, cap: 256, matter: 40000, patchFood: 800, startPatches: 0, life: undefined, seed: 1, ...extra });

  for (const height of [128, 256, 512]) {
    it(`${height} tiles: the spring between a cell on the floor and one at the surface pulls each toward the other`, () => {
      const w = new Roam3dWorld(column(height));
      const top = w.dims.spanY;
      const [lo, hi] = w.found([{ ...still, x: 8000, y: 0, z: 8000 }, { ...still, x: 8000, y: top, z: 8000 }]);
      expect(lo >= 0 && hi >= 0).toBe(true);
      const k = inner(w);
      const clear = (): void => { k.fX.fill(0); k.fY.fill(0); k.fZ.fill(0); };
      // spring(a, b) takes the delta from a to b. From the floor to the surface of a 512-tile column it is +2^19, the
      // one delta whose product with 4096 is 2^31: it wrapped to -2^31 and the bond pushed its ends apart.
      clear();
      k.spring(lo, hi, R3_D, 256, 0);
      // Capped at four bond lengths: (4096 - 1024) along the delta, at stiffness 256 the force itself.
      expect([k.fX[lo], k.fY[lo], k.fZ[lo]]).toEqual([0, 3072, 0]);
      expect([k.fX[hi], k.fY[hi], k.fZ[hi]]).toEqual([0, -3072, 0]);
      // The other way round (-2^19 times 4096 is -2^31, which an i32 holds) gave the right answer already.
      clear();
      k.spring(hi, lo, R3_D, 256, 0);
      expect([k.fX[hi], k.fY[hi], k.fZ[hi]]).toEqual([0, -3072, 0]);
      expect([k.fX[lo], k.fY[lo], k.fZ[lo]]).toEqual([0, 3072, 0]);
      // Off the vertical: the capped delta keeps its direction (3000 and -5000 across, the whole column up).
      w.cells.x[hi] = 8000 + 3000;
      w.cells.z[hi] = 8000 - 5000;
      clear();
      k.spring(lo, hi, R3_D, 256, 0);
      const f = [k.fX[lo], k.fY[lo], k.fZ[lo]];
      expect(f[1]).toBe(3072);
      // Each cross component is cut toward zero twice (the cap, then the force): within 2 of the exact share.
      expect(f[0]).toBeGreaterThan(0);
      expect(Math.abs(f[0] - (3072 * 3000) / top)).toBeLessThan(2);
      expect(f[2]).toBeLessThan(0);
      expect(Math.abs(f[2] - (3072 * -5000) / top)).toBeLessThan(2);
      expect([k.fX[hi], k.fY[hi], k.fZ[hi]]).toEqual(f.map((v) => -v));
    });
  }

  it('512 tiles: a daughter on the floor and her mother at the surface close on each other, step after step', () => {
    // No walls and no buoyancy: the bond is the only force, so any closing is its doing.
    const w = new Roam3dWorld(column(512, { kWall: 0, lift: 0 }));
    const top = w.dims.spanY;
    expect(top).toBe(524288);
    const [lo, hi] = w.found([{ ...still, x: 8000, y: 0, z: 8000 }, { ...still, x: 8000, y: top, z: 8000 }]);
    const c = w.cells;
    // The spring runs from the daughter to the mother: the delta is +2^19.
    c.mother[lo] = hi;
    c.gx[lo] = 1;
    let gap = top;
    for (let i = 0; i < 100; i++) {
      w.stepOnce();
      const now = c.y[hi] - c.y[lo];
      expect(now, `step ${w.step}`).toBeLessThan(gap);
      gap = now;
    }
    // At the speed limit (64 units a substep) each end covers 256 units a step.
    expect(gap).toBeLessThan(top - 45000);
    expect(c.y[lo]).toBeGreaterThan(20000);
    expect(c.y[hi]).toBeLessThan(top - 20000);
    expect(w.residual()).toBe(0);
    expect(roam3dLabelFault(c, w.dims.cap)).toBeNull();
  });

  it('512 tiles, with walls and buoyancy as they come: still closing', () => {
    const w = new Roam3dWorld(column(512));
    const top = w.dims.spanY;
    const [lo, hi] = w.found([{ ...still, x: 8000, y: 0, z: 8000 }, { ...still, x: 8000, y: top, z: 8000 }]);
    w.cells.mother[lo] = hi;
    w.cells.gx[lo] = 1;
    w.advance(100);
    expect(w.cells.y[hi] - w.cells.y[lo]).toBeLessThan(top - 45000);
  });
});

// ------------------------------------------------------------------------------------------------------------ founders in wide worlds

describe('founder spacing in wide worlds', () => {
  it('r3Spaced is exact for every gap up to R3_GAP_MAX and every delta a 512-tile torus holds', () => {
    // floor(sqrt(2^31)): the gap's square is under 2^31, and 2 * 46339^2, the largest square sum formed, under 2^32.
    expect(R3_GAP_MAX).toBe(46340);
    expect(R3_GAP_MAX).toBe(Math.floor(Math.sqrt(2 ** 31)));
    expect(46340 * 46340).toBeLessThan(2 ** 31);
    expect(46341 * 46341).toBeGreaterThan(2 ** 31);
    expect(2 * 46339 * 46339).toBeLessThan(2 ** 32);
    expect(r3Spaced(46339, 46339, 46340)).toBe(true);
    expect(r3Spaced(32767, 32767, 46340)).toBe(false); // 2,147,352,578 < 46340^2 = 2,147,395,600
    expect(r3Spaced(32768, 32768, 46340)).toBe(true); // 2^31 exactly
    expect(r3Spaced(46339, 0, 46340)).toBe(false);
    expect(r3Spaced(-46340, 0, 46340)).toBe(true);
    expect(r3Spaced(262144, -262144, 46340)).toBe(true);
    let h = 11;
    for (let i = 0; i < 40000; i++) {
      h = (Math.imul(h, 0x2c1b3c6d) + 0x297a2d39) >>> 0;
      const h2 = roamHash(5, i, h, 1);
      // Deltas over [-2^18, 2^18), a third of them inside the gap's own range, where the squares are compared.
      const wide = i % 3 !== 0;
      const dx = wide ? ((h & 0x7ffff) - 262144) | 0 : ((h % 131072) - 65536) | 0;
      const dz = wide ? ((h2 & 0x7ffff) - 262144) | 0 : ((h2 % 131072) - 65536) | 0;
      const gap = 1 + (roamHash(6, i, h, 2) % R3_GAP_MAX);
      if (r3Spaced(dx, dz, gap) !== (dx * dx + dz * dz >= gap * gap)) throw new Error(`r3Spaced(${dx}, ${dz}, ${gap})`);
    }
  });

  it('a few founders in a 256- or 512-tile world keep the held gap from each other, exactly', () => {
    // Half the side over sqrt(n) is past 46,340 units under 8 founders at 256 tiles and under 32 at 512: there the gap
    // is held to 46,340 (45 tiles). Unheld, its square and the deltas' squares wrapped, and founders were let in at
    // under 46,340 from each other (and others refused that were far apart).
    const cases: [number, number[]][] = [[256, [2, 3, 4, 5, 6, 7, 8, 12]], [512, [2, 3, 5, 8, 13, 21, 31, 32, 40]]];
    let pairs = 0, held = 0;
    for (const [size, counts] of cases) for (const n of counts) for (let seed = 1; seed <= 25; seed++) {
      // (No scent passes: founding does not read the scent, and 425 worlds half a million tiles wide add up.)
      const w = foundRoam3d({ ...defaultRoam3dConfig(), size, height: 8, cap: 256, matter: 40000, patchFood: 800, startPatches: 0, scentIters: 0, seed }, { founders: n });
      const d = w.dims;
      const c = w.cells;
      const want = Math.floor((0.5 * d.spanXZ) / Math.sqrt(n));
      const gap = Math.min(want, R3_GAP_MAX);
      if (want > R3_GAP_MAX) held++;
      const live = w.liveSlots();
      expect(live.length, `size ${size} founders ${n} seed ${seed}`).toBe(n);
      for (let i = 0; i < live.length; i++) for (let j = 0; j < i; j++) {
        const dx = wrapDelta(c.x[live[i]], c.x[live[j]], d.spanXZ);
        const dz = wrapDelta(c.z[live[i]], c.z[live[j]], d.spanXZ);
        pairs++;
        // In doubles: at most 2 * 2^36, exact.
        if (dx * dx + dz * dz < gap * gap) throw new Error(`size ${size} founders ${n} seed ${seed}: two founders ${Math.hypot(dx, dz)} apart, under ${gap}`);
      }
      expect(w.residual()).toBe(0);
    }
    expect(held).toBeGreaterThan(200);
    expect(pairs).toBeGreaterThan(10000);
  });

  it('the default founder count never passes the cap: a wide world with few slots founds instead of throwing', () => {
    // 160 founders per 128 x 128 tiles of floor is 640 at 256 tiles and 2,560 at 512: more than a small cap holds.
    const wide = (size: number, cap: number): Roam3dConfig =>
      ({ ...defaultRoam3dConfig(), size, height: 8, cap, matter: 1_000_000, patchFood: 800, startPatches: 0, scentIters: 0 });
    for (const [size, cap, want] of [[256, 256, 256], [256, 512, 512], [256, 1024, 640], [512, 256, 256], [512, 2048, 2048], [512, 4096, 2560]] as const) {
      expect(() => validateRoam3dConfig(wide(size, cap))).not.toThrow();
      const w = foundRoam3d(wide(size, cap));
      // Every founder asked for is placed (the world has the matter for them: 199 each).
      expect(w.liveSlots().length, `size ${size} cap ${cap}`).toBe(want);
      expect(w.residual()).toBe(0);
      w.advance(3);
      expect(w.residual()).toBe(0);
    }
    // A count asked for by name is still checked against the cap.
    expect(() => foundRoam3d(wide(256, 256), { founders: 257 })).toThrow(RangeError);
    // Up to 128 tiles the default is what it was: 160 at 128 tiles, 10 at 32.
    expect(foundRoam3d(defaultRoam3dConfig()).liveSlots().length).toBe(160);
    expect(foundRoam3d(small(1)).liveSlots().length).toBe(10);
  });

  it('the hold changes nothing at 128 tiles: 2 founders already ask for exactly 46,340, and found as they did', () => {
    expect(Math.floor((0.5 * 131072) / Math.sqrt(2))).toBe(R3_GAP_MAX);
    // The widest gaps a 128-tile world asks for, 2 and 3 founders: digests at steps 0, 50 and 200, taken from the kernel
    // as it was before the hold (51a00dfb) and equal on this one. (pins.test.ts pins the default founder counts.)
    const before: [number, string[]][] = [
      [2, ['7ed1ee88d29d30d1', '1f27198f858ff5df', '77e395405cf0d444']],
      [3, ['de2f3c82ba7feadc', '7cf2a4f59ee2b168', '36fb2a1a500cd1ed']],
    ];
    for (const [founders, want] of before) {
      const w = foundRoam3d(defaultRoam3dConfig(), { founders });
      expect(w.liveSlots().length).toBe(founders);
      const got = [w.digest()];
      w.advance(50);
      got.push(w.digest());
      w.advance(150);
      got.push(w.digest());
      expect(got, `${founders} founders`).toEqual(want);
    }
  });
});

// ------------------------------------------------------------------------------------------------------------ products at the top of their range

describe('matter products between 2^31 and 2^32', () => {
  it('sink: a voxel holding all of 134,217,727 matter sinks floor(food 32 / 1024), plus one by the draw', () => {
    const matter = 134_217_727;
    const w = new Roam3dWorld(small(1, { matter, startPatches: 0, scentIters: 0 }));
    const d = w.dims;
    const layer = d.fx * d.fz;
    const v = 5 * layer + 77;
    setWater(w, v, matter);
    expect(w.reservoir).toBe(0);
    // food * sinkQ10 = 2^32 - 32: past 2^31, where Math.imul's result is negative.
    expect(matter * w.params.sinkQ10).toBe(2 ** 32 - 32);
    expect(Math.imul(matter, w.params.sinkQ10)).toBeLessThan(0);
    const p = BigInt(matter) * BigInt(w.params.sinkQ10);
    const frac = Number(p % 1024n);
    const down = Number(p / 1024n) + ((roamHash(w.params.seed, w.step, v, R3_CH.SINK) & 1023) < frac ? 1 : 0);
    expect(Number(p / 1024n)).toBe(4_194_303);
    w.fieldsStep();
    expect(w.fields.waterFood[v - layer]).toBe(down);
    expect(w.fields.waterFood[v]).toBe(matter - down);
    expect(w.residual()).toBe(0);
  });

  it('flow: a store difference of 33 million at flow 1/8 moves an eighth of it', () => {
    const matter = 33_554_431;
    const w = new Roam3dWorld(small(1, { matter, startPatches: 0, flow: 1 / 8, life: undefined }));
    const [m, dgt] = w.found([{ ...still, x: 8000, y: 6000, z: 8000 }, { ...still, x: 12000, y: 6000, z: 8000 }]);
    const c = w.cells;
    c.mother[dgt] = m;
    setStore(w, m, 33_000_000);
    setStore(w, dgt, 100);
    const diff = 33_000_000 - 100;
    expect(diff * 128).toBeGreaterThan(2 ** 31);
    expect(diff * 128).toBeLessThan(2 ** 32);
    w.flow();
    const moved = Math.floor((diff * 128) / 1024);
    expect(moved).toBe(4_124_987);
    expect(c.store[m]).toBe(33_000_000 - moved);
    expect(c.store[dgt]).toBe(100 + moved);
    expect(w.residual()).toBe(0);
  });

  it('a crowded split: 2,200 askers of 1,008 each share 2,200,123 exactly', () => {
    // The largest bite (1024, at birthStore 256) and as much matter as cap 4096 then allows: 1024 * 4,194,303 < 2^32.
    const matter = 4_194_303;
    const N = 2200, food = 2_200_123;
    const w = new Roam3dWorld(small(1, { matter, cap: 4096, startPatches: 0, birthStore: 256, bite: 1024, life: undefined }));
    const c = w.cells;
    const fs: Roam3dFounder[] = [];
    for (let i = 0; i < N; i++) fs.push({ ...still, x: (i % 32) * 1024, y: 512 + Math.floor(i / 1024) * 1024, z: (Math.floor(i / 32) % 32) * 1024, store: 16 });
    const slots = w.found(fs);
    expect(slots.every((s) => s >= 0)).toBe(true);
    // All into one voxel (they need not keep apart for the eating stage).
    for (const s of slots) { c.x[s] = 5000; c.y[s] = 5000; c.z[s] = 5000; }
    const V = fieldIndex(w.dims, 5000, 5000, 5000);
    setWater(w, V, food);
    // Each has room for 1024 - 16 = 1008, under the bite. ask * food = 1008 * 2,200,123: between 2^31 and 2^32.
    const ask = 1008;
    expect(ask * food).toBeGreaterThan(2 ** 31);
    expect(ask * food).toBeLessThan(2 ** 32);
    const each = Math.floor((ask * food) / (N * ask));
    const left = food - N * each;
    expect([each, left]).toEqual([1000, 123]);
    w.buildHash();
    w.eatWater();
    const draw = (s: number): number => roamHash(w.params.seed, w.step, c.cid[s], R3_CH.EAT_WATER);
    const lucky = new Set([...slots].sort((a, b) => draw(a) - draw(b) || c.cid[a] - c.cid[b]).slice(0, left));
    let wrong = 0;
    for (const s of slots) if (c.store[s] !== 16 + each + (lucky.has(s) ? 1 : 0)) wrong++;
    expect(wrong).toBe(0);
    expect(w.fields.waterFood[V]).toBe(0);
    expect(w.residual()).toBe(0);
  });

  it('a world of 9.6 million matter (the large cubes\' amount) conserves it exactly while it lives', () => {
    const w = foundRoam3d(small(3, { matter: 9_600_000, patchFood: 12000, startPatches: 6 }));
    for (let i = 0; i < 300; i++) {
      w.stepOnce();
      if (w.residual() !== 0) throw new Error(`step ${w.step}: residual ${w.residual()}`);
    }
    const c = w.census();
    expect(c.ccUnconverged).toBe(0);
    expect(c.divisions).toBeGreaterThan(50);
    expect(c.floorFood + c.waterFood + c.held + c.reservoir).toBe(9_600_000);
  });
});
