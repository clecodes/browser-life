import { describe, expect, it } from 'vitest';
import { defaultRoam3dConfig, div12, foundRoam3d, isqrt32, isqrtFast, R3_RULE_VERSION, roamHash, type Roam3dConfig } from '../src/index.ts';

/**
 * State digests pinned at R3_RULE_VERSION 2. Any change to the dynamics moves them: an intended rule change bumps
 * R3_RULE_VERSION and re-pins deliberately (CONTRACT-3D.md); a change that is not meant to alter dynamics leaves them.
 * Re-pinned 2026-11-28 without a version bump (nothing had shipped): the sinking share now rounds by a draw (channel SINK)
 * and the default founders no longer include the one-cell plan. Founding, flow, the u32 step, restore and the HUNT key
 * checks were fixed in the same change and left every earlier pin as it was.
 * Re-pinned 2026-11-28 for rule version 2 (short vectors take their length at 64 times the scale). With the new rule and
 * the version word still 1, every pin here came out as at version 1, so each moved only by the version word in the digest.
 * The GPU twin's golden test asserts the same digests.
 */
const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });

const PINS: Record<number, Record<number, string>> = {
  1: { 0: 'ca45015cfeb9808d', 100: 'de0d9e1c078da10b', 400: 'abcac8746640caa6' },
  2: { 0: '9062f66aebdc9922', 100: '5f1ada0bda1f6199', 400: '839baadc569994cc' },
};

describe('softroam3d pinned digests', () => {
  it('is rule version 2', () => {
    expect(R3_RULE_VERSION).toBe(2);
  });

  for (const seed of [1, 2]) {
    it(`small aquarium, seed ${seed}`, () => {
      const w = foundRoam3d(small(seed));
      expect(w.digest()).toBe(PINS[seed][0]);
      w.advance(100);
      expect(w.digest()).toBe(PINS[seed][100]);
      w.advance(300);
      expect(w.digest()).toBe(PINS[seed][400]);
    });
  }

  it('the hunt keys set to off run the core path exactly', () => {
    const w = foundRoam3d(small(1, { kinds: false }));
    w.advance(100);
    expect(w.digest()).toBe(PINS[1][100]);
  });

  it('steer: false runs the core path exactly; steer: true is pinned (2026-11-29)', () => {
    const off = foundRoam3d(small(1, { steer: false }));
    off.advance(100);
    expect(off.digest()).toBe(PINS[1][100]);
    const on = foundRoam3d(small(1, { steer: true }));
    on.advance(400);
    // The GPU twin's golden test reached the same digest (case "steer: a body chases by its mean scent slope, seed 1").
    expect(on.digest()).toBe('8bbc61a03d086347');
  });

  it('steer with chase 0, positive and negative in one body is pinned (golden case "steer with mixed chase genes")', () => {
    // Catches a sum that takes in chase-0 cells or divides by the body's size instead of its chasers.
    const w = foundRoam3d(small(6, { steer: true }));
    w.advance(300);
    for (let s = 0; s < w.dims.cap; s++) if (w.cells.alive[s]) w.cells.gChase[s] = [0, 200, -200][s % 3];
    w.advance(400);
    expect(w.digest()).toBe('b9d8ad9d4a3c8f25');
  });

  it('the default aquarium, seed 1, step 50', () => {
    const w = foundRoam3d(defaultRoam3dConfig());
    w.advance(50);
    expect(w.digest()).toBe('c23b215dcf54acbf');
  });

  it('the hunt rules (with half-bite shells), seed 1, step 600', () => {
    // shellBite 1/2: lone shells take half a bite by a draw (channel BITE).
    const w = foundRoam3d(small(1, { kinds: true, drain: 4, sight: 5, shellBite: 0.5 }));
    w.advance(600);
    // The pin must cover touch and shells: matter has moved by touch by now (it had not at the first pinning).
    expect(w.census().drained).toBeGreaterThan(0);
    expect(w.census().shells).toBeGreaterThan(0);
    expect(w.digest()).toBe('219f18d1c2f96ffe');
  });

  it('the kernel square root is isqrt32 bit for bit', () => {
    const edge = [0, 1, 2, 3, 4, 15, 16, 17, 0x3fffffff, 0x40000000, 0x7fffffff, 0x80000000, 0xfffe0001, 0xffffffff];
    for (const n of edge) expect(isqrtFast(n)).toBe(isqrt32(n));
    // Every perfect square and the number just below it: where a rounded root could go wrong.
    for (let k = 1; k <= 65536; k++) {
      const sq = k * k;
      if (sq <= 0xffffffff && isqrtFast(sq) !== k) throw new Error(`isqrtFast(${k}^2)`);
      if (isqrtFast(sq - 1) !== k - 1) throw new Error(`isqrtFast(${k}^2 - 1)`);
    }
    let h = 1;
    for (let i = 0; i < 20000; i++) {
      h = roamHash(3, i, h, 9);
      expect(isqrtFast(h)).toBe(isqrt32(h));
      expect(isqrtFast(h >>> (i % 32))).toBe(isqrt32(h >>> (i % 32)));
    }
  });

  it('the scent stencil division is the exact floor of s / 12 for every s below 2^24', () => {
    for (let x = 0; x < 1 << 24; x++) if (div12(x) !== Math.floor(x / 12)) throw new Error(`div12(${x})`);
  });
});
