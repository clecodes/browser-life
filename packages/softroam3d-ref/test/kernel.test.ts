import { describe, expect, it } from 'vitest';
import {
  angle10, CELL_FIELDS, defaultRoam3dConfig, foundRoam3d, R3_CORE_FIELDS, R3_D, R3_MATTER_MAX, R3_ONE, R3_PLANS, R3_U,
  roam3dParams, roam3dPlan, Roam3dWorld, unitQ14, type Roam3dConfig, type Roam3dFounder,
} from '../src/index.ts';

/** A small aquarium (32 x 32 x 16, 1024 slots) for fast tests: the default rules with less matter. */
export function smallConfig(seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig {
  return { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra };
}

const SLOT_FIELDS = new Set(['mother', 'root', 'brace0', 'brace1', 'brace2', 'brace3', 'braceRest0', 'braceRest1', 'braceRest2', 'braceRest3']);

/** Everything about the live cells that does not name a slot, in cid order, with links given as cids. */
function perCid(w: Roam3dWorld): unknown[] {
  const c = w.cells;
  const out: unknown[] = [w.step, w.nextCid, w.reservoir];
  for (const s of w.liveSlots()) {
    const row: number[] = [];
    for (const f of CELL_FIELDS) if (!SLOT_FIELDS.has(f)) row.push(c[f][s]);
    row.push(c.mother[s] >= 0 ? c.cid[c.mother[s]] : -1, c.cid[c.root[s]]);
    // Braces by position: the digest hashes brace0..3 as they lie, and which place a brace takes must not follow the slots.
    const br: string[] = [];
    for (let k = 0; k < 4; k++) { const p = c[`brace${k}`][s]; br.push(p >= 0 ? `${c.cid[p]}:${c[`braceRest${k}`][s]}` : '-'); }
    out.push(row.join(','), br.join(' '));
  }
  out.push(Array.from(w.fields.floorFood).join(','), Array.from(w.fields.waterFood).join(','), Array.from(w.fields.scent).join(','));
  return out;
}

function deadSlotsZero(w: Roam3dWorld): boolean {
  const c = w.cells;
  const alive = c.alive;
  for (const f of CELL_FIELDS) {
    const a = c[f];
    for (let s = 0; s < w.dims.cap; s++) if (alive[s] === 0 && a[s] !== 0) return false;
  }
  return true;
}

function founders(w: Roam3dWorld, n: number): Roam3dFounder[] {
  const out: Roam3dFounder[] = [];
  const types = Object.values(R3_PLANS);
  for (let i = 0; i < n; i++) {
    out.push({
      x: (i * 7919 * 131) % w.dims.spanXZ, y: 2048 + ((i * 3001) % (w.dims.spanY - 4096)), z: (i * 104729) % w.dims.spanXZ,
      chase: 384, drive: 64 + 8 * (i % 5), turn: -256, lift: ((i * 97) % 1025) - 512, plan: types[i % types.length], family: (i % 6) + 1,
    });
  }
  return out;
}

describe('softroam3d kernel', () => {
  it('turns every fraction of the config into integers once', () => {
    const p = roam3dParams(defaultRoam3dConfig());
    for (const [k, v] of Object.entries(p)) expect(Number.isSafeInteger(v), k).toBe(true);
    expect(p.sinkQ10).toBe(32);
    expect(p.cap4).toBe(400);
    expect(() => roam3dParams({ ...defaultRoam3dConfig(), sight: 4 })).toThrow();
  });

  it('takes matter up to 2^30 while each product that takes an amount of matter stays a u32', () => {
    const base = defaultRoam3dConfig();
    // Out of the way: the lowest sink and flow shares, so one line trips one check.
    const quiet = { sink: 1 / 1024, flow: 1 / 1024 };
    expect(R3_MATTER_MAX).toBe(2 ** 30);
    // 2^20 was refused while the bound was 2^20 - 1.
    expect(() => roam3dParams({ ...base, matter: 1 << 20 })).not.toThrow();
    expect(roam3dParams({ ...base, ...quiet, matter: R3_MATTER_MAX }).matter).toBe(2 ** 30);
    expect(() => roam3dParams({ ...base, ...quiet, matter: R3_MATTER_MAX + 1 })).toThrow(/invalid matter: 1073741825/);
    for (const bad of [0, -1, 600_000.5, NaN, Infinity, '600000' as unknown as number]) {
      expect(() => roam3dParams({ ...base, matter: bad }), String(bad)).toThrow(/invalid matter/);
    }
    // matter * sinkQ10 <= 2^32 - 1. The default sink is 32/1024: 134,217,727 is the most.
    expect(() => roam3dParams({ ...base, matter: 134_217_727 })).not.toThrow();
    expect(() => roam3dParams({ ...base, matter: 134_217_728 })).toThrow(/invalid matter: 134217728 .*sink share, 32\/1024.*at most 134217727/);
    // sink 1 is 1024/1024: 4,194,303.
    expect(() => roam3dParams({ ...base, sink: 1, matter: 4_194_303 })).not.toThrow();
    expect(() => roam3dParams({ ...base, sink: 1, matter: 4_194_304 })).toThrow(/invalid matter.*sink share, 1024\/1024/);
    // matter * flowQ10 <= 2^32 - 1. flow 1/8 is 128/1024: 33,554,431.
    expect(() => roam3dParams({ ...base, sink: 1 / 1024, flow: 1 / 8, matter: 33_554_431 })).not.toThrow();
    expect(() => roam3dParams({ ...base, sink: 1 / 1024, flow: 1 / 8, matter: 33_554_432 })).toThrow(/invalid matter: 33554432 .*flow share, 128\/1024.*at most 33554431/);
    // bite * min(matter, cap * bite) <= 2^32 - 1. The largest bite is 1024 (4 * birthStore 256).
    const big = { ...base, ...quiet, birthStore: 256, bite: 1024 };
    // cap 8192: cap * bite = 2^23, so matter binds first: 1024 * 4,194,303 fits, 1024 * 4,194,304 = 2^32 does not.
    expect(() => roam3dParams({ ...big, matter: 4_194_303 })).not.toThrow();
    expect(() => roam3dParams({ ...big, matter: 4_194_304 })).toThrow(/invalid matter: 4194304 .*bite, 1024, with cap 8192.*at most 4194303/);
    expect(() => roam3dParams({ ...big, cap: 131072, matter: 4_194_304 })).toThrow(/invalid matter.*bite, 1024, with cap 131072/);
    // cap 256: one place's askers ask at most 256 * 1024 = 2^18, times the bite is 2^28, whatever the matter.
    expect(() => roam3dParams({ ...big, cap: 256, matter: R3_MATTER_MAX })).not.toThrow();
    // The default bite of 3 never binds: 3 * min(matter, 131072 * 3).
    expect(() => roam3dParams({ ...base, ...quiet, cap: 131072, matter: R3_MATTER_MAX })).not.toThrow();
    // Every config that was legal under the old bound still is: its worst products are (2^20 - 1) * 1024, under 2^30.
    expect(() => roam3dParams({ ...base, cap: 65536, sink: 1, flow: 1 / 8, birthStore: 256, bite: 1024, matter: (1 << 20) - 1 })).not.toThrow();
  });

  it('cell fields start with the shared core', () => {
    expect(CELL_FIELDS.slice(0, R3_CORE_FIELDS.length)).toEqual([...R3_CORE_FIELDS]);
    expect(new Set(CELL_FIELDS).size).toBe(CELL_FIELDS.length);
  });

  it('conserves matter exactly and keeps dead slots zero at every step on seed 1, and every 10 steps on seeds 2 and 3', () => {
    for (const seed of [1, 2, 3]) {
      const w = foundRoam3d(smallConfig(seed));
      expect(w.residual()).toBe(0);
      for (let i = 0; i < 1200; i++) {
        w.stepOnce();
        if (seed === 1 || i % 10 === 0) {
          expect(w.residual(), `seed ${seed} step ${w.step}`).toBe(0);
          if (!deadSlotsZero(w)) throw new Error(`seed ${seed} step ${w.step}: a dead slot is not zero`);
        }
      }
      expect(w.residual()).toBe(0);
      expect(w.census().ccUnconverged).toBe(0);
      expect(deadSlotsZero(w)).toBe(true);
      expect(w.census().cells).toBeGreaterThan(20);
    }
  });

  it('one seed gives one history', () => {
    const a = foundRoam3d(smallConfig(7));
    const b = foundRoam3d(smallConfig(7));
    for (let i = 0; i < 300; i++) { a.stepOnce(); b.stepOnce(); }
    expect(a.digest()).toBe(b.digest());
    const c = foundRoam3d(smallConfig(8));
    c.advance(300);
    expect(c.digest()).not.toBe(a.digest());
  });

  it('carries no state outside the digest: a world restored from another steps the same', () => {
    const a = foundRoam3d(smallConfig(4));
    a.advance(250);
    const b = new Roam3dWorld(smallConfig(4));
    b.restore(a.snapshot());
    expect(b.digest()).toBe(a.digest());
    for (let i = 0; i < 150; i++) { a.stepOnce(); b.stepOnce(); }
    expect(b.digest()).toBe(a.digest());
  });

  it('does not depend on slot order or on the order founders are handed over in', () => {
    const cfg = smallConfig(5);
    const a = new Roam3dWorld(cfg);
    const fa = founders(a, 12);
    a.found(fa);
    const b = new Roam3dWorld(cfg);
    const fb = [...fa].reverse();
    // Founder i of the reversed list goes to slot 1000 - 37 i: far from the slots `a` used, and in another order.
    b.found(fb, fb.map((_, i) => 1000 - 37 * i));
    expect(perCid(b)).toEqual(perCid(a));
    expect(b.digest()).not.toBe(a.digest()); // the slots differ, so the raw state does
    for (let k = 0; k < 8; k++) {
      a.advance(60);
      b.advance(60);
      expect(perCid(b), `step ${a.step}`).toEqual(perCid(a));
    }
    expect(a.census().divisions).toBeGreaterThan(10);
    // Slots were freed and taken again, so the free-slot rule was exercised.
    expect(a.census().deaths).toBeGreaterThan(0);
  });

  it('a seeing mouth gives its body an aim and the body turns toward the prey in yaw and pitch', () => {
    const w = new Roam3dWorld(smallConfig(3, { kinds: true, drain: 4, sight: 5, seal: 0, startPatches: 0 }));
    const base = { chase: 384, drive: 0, turn: -512, lift: 0, plan: R3_PLANS.speck };
    const [m, tail, prey] = w.found([
      { ...base, x: 10000, y: 6000, z: 10000, family: 1 },
      { ...base, x: 8976, y: 6000, z: 10000, family: 1 },
      { ...base, chase: 0, x: 12048, y: 7400, z: 11300, family: 2 },
    ]);
    expect([m, tail, prey].every((s) => s >= 0)).toBe(true);
    const c = w.cells;
    // m and tail are one body (tail is m's daughter); m is a mouth. The prey is a lone plain cell about 2.8 tiles away, above.
    c.mother[tail] = m;
    c.kind[m] = 2;
    c.yaw[m] = c.yaw[tail] = 512; // facing -x, away from the prey
    const want = Math.atan2(11300 - 10000, 12048 - 10000) / (2 * Math.PI) * 1024;
    const yawGap = (y: number): number => Math.abs((((y - want) % 1024) + 1536) % 1024 - 512);
    const gap0 = yawGap(512);
    w.stepOnce();
    expect(w.census().aiming).toBe(1);
    expect(yawGap(c.yaw[m])).toBeLessThan(gap0);
    expect(c.yaw[tail]).toBe(c.yaw[m]);
    expect(c.pitch[m]).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) w.stepOnce();
    // Turned round (at most 16 a step) to face the prey where it is now, still pitched up, and feeding on it by touch.
    expect(w.census().aiming).toBe(1);
    const now = angle10(c.x[prey] - c.x[m], c.z[prey] - c.z[m]);
    expect(Math.abs((((c.yaw[m] - now) % 1024) + 1536) % 1024 - 512)).toBeLessThan(24);
    expect(c.pitch[m]).toBeGreaterThan(0);
    expect(c.store[prey]).toBeLessThan(150);
    expect(w.census().drained).toBeGreaterThan(50);
  });

  it('handles a pair across the wrap at half the torus and a bond stretched past 16 tiles', () => {
    const w = new Roam3dWorld(smallConfig(1, { startPatches: 0, size: 128, height: 32, cap: 256 }));
    const span = w.dims.spanXZ;
    const [m, d, e, f] = w.found([
      { x: 0, y: 8192, z: 0, chase: 0, drive: 0, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 1 },
      { x: span / 2, y: 8192, z: 0, chase: 0, drive: 0, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 1 },
      { x: span - 300, y: 4000, z: span - 300, chase: 0, drive: 0, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 2 },
      { x: 300, y: 4000, z: 300, chase: 0, drive: 0, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 3 },
    ]);
    expect([m, d, e, f].every((s) => s >= 0)).toBe(true);
    // d is m's daughter at 65536 units across the wrap (64 tiles): the longest delta the torus holds.
    w.cells.mother[d] = m;
    w.cells.y[d] = 8192 + 20 * R3_U;
    w.cells.gx[d] = 1;
    const len0 = Math.hypot(span / 2, 20 * R3_U);
    w.advance(200);
    const c = w.cells;
    for (const s of [m, d, e, f]) {
      for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) expect(Number.isInteger(c[k][s])).toBe(true);
      expect(c.x[s] >= 0 && c.x[s] < span && c.y[s] >= 0 && c.y[s] <= w.dims.spanY).toBe(true);
      expect(Math.hypot(c.vx[s], c.vy[s], c.vz[s])).toBeLessThanOrEqual(w.params.vMax + 2);
    }
    const dx = Math.min(Math.abs(c.x[d] - c.x[m]), span - Math.abs(c.x[d] - c.x[m]));
    expect(Math.hypot(dx, c.y[d] - c.y[m], c.z[d] - c.z[m])).toBeLessThan(len0);
    // e and f sit 600 units apart across the corner of the wrap: they push apart.
    const ex = Math.min(Math.abs(c.x[e] - c.x[f]), span - Math.abs(c.x[e] - c.x[f]));
    const ez = Math.min(Math.abs(c.z[e] - c.z[f]), span - Math.abs(c.z[e] - c.z[f]));
    expect(Math.hypot(ex, c.y[e] - c.y[f], ez)).toBeGreaterThan(1000);
    expect(w.residual()).toBe(0);
  });

  it('settles a 64-cell pile in one bucket without overflow', () => {
    const w = new Roam3dWorld(smallConfig(2, { startPatches: 0 }));
    const fs: Roam3dFounder[] = [];
    for (let i = 0; i < 64; i++) fs.push({ x: (i % 8) * 1024, y: 2048 + (i >> 3) * 1024, z: 4096, chase: 0, drive: 100, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 1 });
    const slots = w.found(fs);
    expect(slots.every((s) => s >= 0)).toBe(true);
    // Squeeze them all into one coarse voxel (2 tiles a side), in pairs exactly on top of each other.
    for (let i = 0; i < 64; i++) {
      const s = slots[i];
      const j = i % 32;
      w.cells.x[s] = 20480 + (j % 4) * 300;
      w.cells.y[s] = 6144 + ((j >> 2) % 4) * 300;
      w.cells.z[s] = 20480 + (j >> 4) * 300;
    }
    w.advance(60);
    const c = w.cells;
    for (const s of slots) {
      if (!c.alive[s]) continue;
      expect(Math.hypot(c.vx[s], c.vy[s], c.vz[s])).toBeLessThanOrEqual(w.params.vMax + 2);
      expect(c.y[s] >= 0 && c.y[s] <= w.dims.spanY).toBe(true);
    }
    expect(w.residual()).toBe(0);
    // The pile has spread out: the cells no longer share one voxel.
    const vox = new Set(slots.filter((s) => c.alive[s]).map((s) => `${c.x[s] >> 11},${c.y[s] >> 11},${c.z[s] >> 11}`));
    expect(vox.size).toBeGreaterThan(8);
  });

  it('runs the hunt rules exactly conserving, with mouths that feed by touch', () => {
    const w = foundRoam3d(smallConfig(1, { kinds: true, drain: 4, sight: 5, startPatches: 10, matter: 60000 }));
    for (let i = 0; i < 1500; i++) {
      w.stepOnce();
      if (i % 25 === 0) expect(w.residual()).toBe(0);
    }
    const c = w.census();
    expect(c.residual).toBe(0);
    expect(c.mouths).toBeGreaterThan(0);
    expect(c.drained).toBeGreaterThan(0);
    expect(deadSlotsZero(w)).toBe(true);
  });

  it('keeps the default aquarium populated and up in the water for 2,000 steps', () => {
    const w = foundRoam3d(defaultRoam3dConfig());
    w.advance(2000);
    const c = w.census();
    expect(c.residual).toBe(0);
    expect(c.ccUnconverged).toBe(0);
    expect(c.cells).toBeGreaterThan(1000);
    expect(c.offFloorShare).toBeGreaterThan(0.3);
  });
});

// ---------------------------------------------------------------------------------------------- short vectors (rule 2)

/** The unit's bound (CONTRACT-3D.md section 1, "Short vectors"): never more than 1/128 too long, under 2 units short. */
const U_MIN = R3_ONE - 2;
const U_MAX = R3_ONE * (1 + 1 / 128);

function checkUnit(dx: number, dy: number, dz: number): void {
  const u = new Int32Array(3);
  const tag = `(${dx}, ${dy}, ${dz})`;
  if (dx === 0 && dy === 0 && dz === 0) { expect(unitQ14(0, 0, 0, u), tag).toBe(false); return; }
  expect(unitQ14(dx, dy, dz, u), tag).toBe(true);
  const len = Math.hypot(u[0], u[1], u[2]);
  expect(len, tag).toBeGreaterThanOrEqual(U_MIN);
  expect(len, tag).toBeLessThanOrEqual(U_MAX);
  // Direction against exact arithmetic: within 2^-11 of the true unit (the shift of a long delta costs under sqrt(3) / 8191).
  const L = Math.hypot(dx, dy, dz);
  const err = Math.hypot(u[0] / len - dx / L, u[1] / len - dy / L, u[2] / len - dz / L);
  expect(err, tag).toBeLessThan(1 / 2048);
}

describe('short vectors (rule version 2)', () => {
  it('unitQ14 is a unit to within its bound on short and long deltas, axes and diagonals', () => {
    const u = new Int32Array(3);
    expect(unitQ14(1, 1, 0, u)).toBe(true);
    expect([...u]).toEqual([11650, 11650, 0]); // 64 * 16384 / isqrt(8192 = 90.5^2); before rule 2: (16384, 16384, 0)
    unitQ14(1, 0, 0, u); expect([...u]).toEqual([16384, 0, 0]);
    unitQ14(0, 0, 1, u); expect([...u]).toEqual([0, 0, 16384]);
    unitQ14(0, -1, 0, u); expect([...u]).toEqual([0, -16384, 0]);
    unitQ14(3, 4, 0, u); expect([...u]).toEqual([9830, 13107, 0]);
    checkUnit(0, 0, 0);
    // Every delta within 12 units per axis, both signs.
    for (let x = -12; x <= 12; x++) for (let y = -12; y <= 12; y++) for (let z = -12; z <= 12; z++) checkUnit(x, y, z);
    // Axes, face and body diagonals, from 1 unit to the largest i32 a caller can hand over.
    const L: number[] = [];
    for (let k = 0; k <= 30; k++) L.push(1 << k, (1 << k) + 1, (1 << k) - 1 || 1);
    L.push(127, 128, 129, 1023, 1024, 1025, 16382, 16383, 16384, 0x7fffffff);
    for (const n of L) {
      for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, -1], [0, -1, 1], [1, 1, 1], [-1, 1, -1], [2, 1, 0], [3, 4, 0]]) {
        const big = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
        const m = Math.floor(n / big) || 1;
        checkUnit(a * m, b * m, c * m);
        if (n < 1 << 30) checkUnit(a * m + 1, b * m, c * m - 1); // off the exact diagonal, staying inside i32
      }
    }
  });

  it('the short tier is never more than 1/128 too long, for every delta under 128 units', () => {
    // Exhaustive over the first octant (truncation toward zero makes the length the same for every sign).
    const u = new Int32Array(3);
    let worst = 0;
    for (let x = 0; x < 128; x++) for (let y = 0; y < 128; y++) for (let z = 0; z < 128; z++) {
      const n = x * x + y * y + z * z;
      if (n === 0 || n >= 16384) continue;
      unitQ14(x, y, z, u);
      const r = Math.hypot(u[0], u[1], u[2]) / R3_ONE;
      if (r > worst) worst = r;
      if (r < U_MIN / R3_ONE) throw new Error(`(${x}, ${y}, ${z}) short: ${r}`);
    }
    expect(worst).toBeLessThan(1 + 1 / 128);
    expect(worst).toBeGreaterThan(1.007); // |d|^2 = 3 at 0.77%
  });

  it('a daughter born from a mother a few units away lands one diameter from her (it landed 1,448 away before)', () => {
    const w = shortFrameWorld();
    const before = w.nextCid;
    w.stepOnce();
    const c = w.cells;
    const born = w.liveSlots().filter((s) => c.cid[s] >= before);
    expect(born.length).toBe(2);
    const [d1, d2] = [shortFrameSlots.d1, shortFrameSlots.d2];
    // The pair is still a few units apart when it divides (no bond force, no thrust, the same height).
    expect([c.x[d1] - c.x[shortFrameSlots.m1], c.y[d1] - c.y[shortFrameSlots.m1], c.z[d1] - c.z[shortFrameSlots.m1]]).toEqual([1, 0, 1]);
    const k1 = born.find((s) => c.mother[s] === d1)!;
    const k2 = born.find((s) => c.mother[s] === d2)!;
    const r1 = Math.hypot(c.x[k1] - c.x[d1], c.y[k1] - c.y[d1], c.z[k1] - c.z[d1]);
    expect(r1).toBeGreaterThanOrEqual(R3_D - 8);
    expect(r1).toBeLessThanOrEqual(R3_D * (1 + 1 / 128));
    // The turned daughter of the nearly vertical pair goes along the horizontal perpendicular, one diameter out.
    expect(c.y[k2]).toBe(c.y[d2]);
    const r2 = Math.hypot(c.x[k2] - c.x[d2], c.z[k2] - c.z[d2]);
    expect(r2).toBeGreaterThanOrEqual(R3_D - 8);
    expect(r2).toBeLessThanOrEqual(R3_D * (1 + 1 / 128));
  });

  it('a spring between cells a few units apart pushes along a unit direction (1,447 too strong at (1, 1, 0) before)', () => {
    const w = shortFrameWorld();
    const { a3, b3 } = shortFrameSlots;
    const k = w as unknown as { fX: Int32Array; fY: Int32Array; fZ: Int32Array; applySpring(...args: number[]): void };
    k.fX.fill(0); k.fY.fill(0); k.fZ.fill(0);
    // dd = floor(sqrt 2) = 1, rest D, stiffness 256 (the force is n itself).
    k.applySpring(a3, b3, 1, 1, 0, 1, R3_D, 256, 0);
    expect([k.fX[a3], k.fY[a3], k.fZ[a3]]).toEqual([-727, -727, 0]); // (1 - 1024) * 64 / 90; before: (-1023, -1023, 0)
    expect([k.fX[b3], k.fY[b3], k.fZ[b3]]).toEqual([727, 727, 0]);
    const n = Math.hypot(k.fX[a3], k.fY[a3]);
    expect(n).toBeGreaterThan(R3_D - 1 - 2);
    expect(n).toBeLessThan((R3_D - 1) * (1 + 1 / 128));
  });
});

/** Slots of shortFrameWorld's cells. */
const shortFrameSlots = { m1: -1, d1: -1, m2: -1, d2: -1, a3: -1, b3: -1 };

/**
 * Two mother-daughter pairs ready to divide, with no bond force (kBond 0), no thrust and lift genes 0: pair 1 a delta
 * of (1, 0, 1), its daughter keeping one ahead; pair 2 nearly vertical, (1, 1000, 1), its daughter keeping one to the
 * right (the horizontal perpendicular of a frame of about (16, 16383, 16)). And two lone cells (1, 0, 1) apart.
 */
export function shortFrameWorld(): Roam3dWorld {
  const cfg = smallConfig(9, { startPatches: 0, life: undefined, kBond: 0, thrust: false });
  const w = new Roam3dWorld(cfg);
  const still = { chase: 0, drive: 0, turn: -512, lift: 0, family: 1 };
  const rest = roam3dPlan({});
  const y = w.dims.spanY >> 1;
  // Founding keeps cells R3_SENSE apart, so each second cell is founded 2,000 units off and then moved into place.
  const at: [number, number, number][] = [[5000, y, 5000], [5001, y, 5001], [15000, y - 500, 5000], [15001, y + 500, 5001], [25000, y, 25000], [25001, y, 25001]];
  const plans = [rest, roam3dPlan({ 0: [0, 2, 1] }), rest, roam3dPlan({ 0: [1, 2, 1] }), rest, rest];
  const slots = w.found(at.map(([x, yy, z], i) => ({ ...still, x: x + (i & 1) * 2000, y: yy, z, plan: plans[i] })));
  expect(slots.every((s) => s >= 0)).toBe(true);
  const [m1, d1, m2, d2, a3, b3] = slots;
  Object.assign(shortFrameSlots, { m1, d1, m2, d2, a3, b3 });
  const c = w.cells;
  slots.forEach((s, i) => { [c.x[s], c.y[s], c.z[s]] = at[i]; });
  for (const [m, d] of [[m1, d1], [m2, d2]]) {
    c.mother[d] = m;
    c.gx[d] = 1;
    c.orient[d] = 0;
    w.reservoir += c.store[d] - (2 * w.params.birthStore + 40);
    c.store[d] = 2 * w.params.birthStore + 40;
  }
  w.labelBodies();
  expect(w.residual()).toBe(0);
  return w;
}
