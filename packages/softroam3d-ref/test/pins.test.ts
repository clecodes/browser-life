import { describe, expect, it } from 'vitest';
import { defaultRoam3dConfig, foundRoam3d, isqrt32, isqrtFast, R3_RULE_VERSION, roamHash, type Roam3dConfig } from '../src/index.ts';

/**
 * State digests pinned at R3_RULE_VERSION 1. Any change to the dynamics moves them: an intended rule change bumps
 * R3_RULE_VERSION and re-pins deliberately (CONTRACT-3D.md); a change that is not meant to alter dynamics leaves them.
 * The GPU twin's golden test asserts the same digests.
 */
const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });

const PINS: Record<number, Record<number, string>> = {
  1: { 0: '8b6b190ad544db97', 100: 'bc125fa6640f1a3b', 400: '5fda0bd17aa3e803' },
  2: { 0: '7cdffe0c71e13cc0', 100: 'f1f8a27037563648', 400: '2f5066dbf8168a81' },
};

describe('softroam3d pinned digests', () => {
  it('is rule version 1', () => {
    expect(R3_RULE_VERSION).toBe(1);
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

  it('the default aquarium, seed 1, step 50', () => {
    const w = foundRoam3d(defaultRoam3dConfig());
    w.advance(50);
    expect(w.digest()).toBe('6cf7d91cc1dfa96c');
  });

  it('the hunt rules, seed 1, step 200', () => {
    const w = foundRoam3d(small(1, { kinds: true, drain: 4, sight: 5 }));
    w.advance(200);
    expect(w.digest()).toBe('a6686a708701ac8a');
  });

  it('the kernel square root is isqrt32 bit for bit', () => {
    const edge = [0, 1, 2, 3, 4, 15, 16, 17, 0x3fffffff, 0x40000000, 0x7fffffff, 0x80000000, 0xfffe0001, 0xffffffff];
    for (const n of edge) expect(isqrtFast(n)).toBe(isqrt32(n));
    let h = 1;
    for (let i = 0; i < 20000; i++) {
      h = roamHash(3, i, h, 9);
      expect(isqrtFast(h)).toBe(isqrt32(h));
      expect(isqrtFast(h >>> (i % 32))).toBe(isqrt32(h >>> (i % 32)));
    }
  });
});
