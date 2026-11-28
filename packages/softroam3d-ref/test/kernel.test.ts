import { describe, expect, it } from 'vitest';
import {
  angle10, CELL_FIELDS, defaultRoam3dConfig, foundRoam3d, R3_CORE_FIELDS, R3_PLANS, R3_U, roam3dParams, Roam3dWorld,
  type Roam3dConfig, type Roam3dFounder,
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
    expect(() => roam3dParams({ ...defaultRoam3dConfig(), matter: 1 << 20 })).toThrow();
    expect(() => roam3dParams({ ...defaultRoam3dConfig(), sight: 4 })).toThrow();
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
