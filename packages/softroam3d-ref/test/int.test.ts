import { describe, expect, it } from 'vitest';
import { cos10, headingVec, idiv, isqrt32, lerp10, nearSq, pairHash, R3_FAR, R3_MAX_DELTA, R3_SCENT_MAX, roam3dDims, roamHash, sin10, stretchLen, stretchShift, trilerp10, udiv, umod, wrapDelta } from '../src/index.ts';

describe('softroam3d integer helpers', () => {
  it('isqrt32 is exact at the edges and around every square it is tried on', () => {
    expect(isqrt32(0)).toBe(0);
    expect(isqrt32(1)).toBe(1);
    expect(isqrt32(3)).toBe(1);
    expect(isqrt32(4)).toBe(2);
    expect(isqrt32(0xffffffff)).toBe(65535);
    expect(isqrt32(0xfffe0001)).toBe(65535);
    expect(isqrt32(0xfffe0000)).toBe(65534);
    for (let r = 1; r < 65536; r += 97) {
      const sq = r * r;
      expect(isqrt32(sq)).toBe(r);
      expect(isqrt32(sq - 1)).toBe(r - 1);
      if (sq + 1 <= 0xffffffff) expect(isqrt32(sq + 1)).toBe(r);
    }
    let h = 12345;
    for (let i = 0; i < 5000; i++) {
      h = roamHash(7, i, h, 3);
      const r = isqrt32(h);
      expect(r * r <= h && (r + 1) * (r + 1) > h).toBe(true);
    }
  });

  it('nearSq refuses the delta whose square wraps and bounds the rest below 2^31', () => {
    expect(nearSq(65536, 0, 0)).toBe(R3_FAR);
    expect(nearSq(0, -131072, 0)).toBe(R3_FAR);
    expect(nearSq(R3_MAX_DELTA + 1, 0, 0)).toBe(R3_FAR);
    const worst = nearSq(R3_MAX_DELTA, -R3_MAX_DELTA, R3_MAX_DELTA);
    expect(worst).toBe(3 * R3_MAX_DELTA * R3_MAX_DELTA);
    expect(worst).toBeLessThan(2 ** 31);
    expect(nearSq(3, -4, 12)).toBe(169);
  });

  it('stretchLen stays close to the true length for every delta a 128-tile world can hold', () => {
    expect(stretchLen(3, 4, 0)).toBe(5);
    expect(stretchLen(65536, 0, 0)).toBe(65536);
    // The documented bound: never over the true length, short by under (1 + sqrt 3) 2^s (under 3 * 2^s), s = stretchShift.
    // (16385, 16385, 16385) is the review's case: one shift, short by 3.65, past 2^s = 2 (thread 16).
    const within = (dx: number, dy: number, dz: number): void => {
      const real = Math.hypot(dx, dy, dz);
      const got = stretchLen(dx, dy, dz);
      const s = stretchShift(dx, dy, dz);
      expect(got, `(${dx}, ${dy}, ${dz})`).toBeLessThanOrEqual(real);
      expect(real - got, `(${dx}, ${dy}, ${dz})`).toBeLessThan((1 + Math.sqrt(3)) * 2 ** s);
    };
    expect(stretchLen(16385, 16385, 16385)).toBe(28376);
    expect(stretchShift(16385, 16385, 16385)).toBe(1);
    expect(Math.hypot(16385, 16385, 16385) - 28376).toBeGreaterThan(2);
    for (const [dx, dy, dz] of [[16385, 16385, 16385], [65535, 131072, -65536], [16384, 0, 0], [-40000, 90000, 123], [131072, 131072, 131072], [173839, 173839, 173839], [16383, 16383, 16383]]) within(dx, dy, dz);
    // Hashed draws over every magnitude the shifts reach (16 R3_MAX_DELTA a component), a quarter on the diagonal.
    const lim = 16 * R3_MAX_DELTA;
    for (let k = 0; k < 20000; k++) {
      const r = (ch: number): number => (roamHash(7, k, ch, 1) % (2 * lim + 1)) - lim;
      const x = r(1);
      if (k % 4 === 0) within(x, x, -x); else within(x, r(2), r(3));
    }
  });

  it('wrapDelta takes the short way round', () => {
    const span = 128 * 1024;
    expect(wrapDelta(10, span - 10, span)).toBe(20);
    expect(wrapDelta(span - 10, 10, span)).toBe(-20);
    expect(wrapDelta(0, span / 2, span)).toBe(-span / 2);
    expect(wrapDelta(5, 5, span)).toBe(0);
  });

  it('division pins the cases WGSL leaves open', () => {
    expect(idiv(7, 0)).toBe(0);
    expect(idiv(-0x80000000, -1)).toBe(-0x80000000);
    expect(idiv(-7, 2)).toBe(-3);
    expect(udiv(0xffffffff, 2)).toBe(0x7fffffff);
    expect(udiv(5, 0)).toBe(0);
    expect(umod(0xffffffff, 10)).toBe(5);
    expect(umod(5, 0)).toBe(0);
  });

  it('staged interpolation stays inside 31 bits and hits its corners', () => {
    const M = R3_SCENT_MAX;
    expect(lerp10(0, M, 1024)).toBe(M);
    expect(lerp10(M, 0, 1024)).toBe(0);
    expect(lerp10(M, 0, 512)).toBe(M - Math.ceil(M / 2));
    expect(trilerp10(M, M, M, M, M, M, M, M, 300, 700, 1024)).toBe(M);
    expect(trilerp10(0, M, 0, M, 0, M, 0, M, 1024, 0, 0)).toBe(M);
    expect(trilerp10(0, 0, 0, 0, M, M, M, M, 0, 0, 1024)).toBe(M);
  });

  it('headings are Q14 unit vectors and hashes of a pair do not depend on order', () => {
    expect(sin10(256)).toBe(16384);
    expect(cos10(0)).toBe(16384);
    expect(headingVec(0, 0)).toEqual([16384, 0, 0]);
    expect(headingVec(256, 0)).toEqual([0, 0, 16384]);
    expect(headingVec(0, 256)).toEqual([0, 16384, 0]);
    for (let yaw = 0; yaw < 1024; yaw += 37) for (let pitch = -220; pitch <= 220; pitch += 55) {
      const [x, y, z] = headingVec(yaw, pitch);
      const len = Math.sqrt(x * x + y * y + z * z);
      expect(Math.abs(len - 16384)).toBeLessThan(8);
    }
    expect(pairHash(1, 2, 30, 40, 5)).toBe(pairHash(1, 2, 40, 30, 5));
  });

  it('dims follow the plan for the Phase A aquarium', () => {
    const d = roam3dDims({ size: 128, height: 32, cap: 8192 });
    expect([d.cx, d.cy, d.cz, d.coarseCount]).toEqual([64, 16, 64, 65536]);
    expect([d.sx, d.sy, d.sz, d.superCount]).toEqual([32, 8, 32, 8192]);
    expect(d.floorCount).toBe(16384);
    expect(() => roam3dDims({ size: 100, height: 32, cap: 8192 })).toThrow();
  });
});
