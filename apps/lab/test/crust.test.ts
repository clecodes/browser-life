import { describe, expect, test } from 'vitest';
import { crustEarn, CrustWorld, defaultCrustConfig, DIGGER, GREEN, PLAIN, plainSplit, type CrustConfig } from '../src/crust/kernel.ts';

const world = (over: Partial<CrustConfig> = {}) => new CrustWorld({ ...defaultCrustConfig(), size: 24, ...over });

describe('crust: matter', () => {
  test.each<Partial<CrustConfig>>([
    { mut: 0.02 }, { mut: 0.5, life: 60 }, { start: 'together', leak: 'far' }, { start: 'together', leak: 'off' }, { start: 'green' }, { start: 'digger' }, { poison: 0 },
    { rock: 150, air: 400, founders: 1, rateRich: 16, ratePoor: 16, start: 'together' }, { upkeepC: 16, upkeepM: 16 },
  ])('both totals are exact and every store stays in range at every step: %o', (over) => {
    const w = world({ seed: 7, ...over });
    for (let t = 0; t <= 400; t++) {
      const c = w.census();
      expect([c.residualC, c.residualM]).toEqual([0, 0]);
      expect(w.air).toBeGreaterThanOrEqual(0);
      for (let i = 0; i < w.n; i++) {
        const lo = Math.min(w.carbon[i], w.mineral[i]), hi = Math.max(w.carbon[i], w.mineral[i]);
        if (lo < 0 || hi > 400 || w.ground[i] < 0 || (!w.alive[i] && hi > 0)) throw new Error(`tile ${i} at step ${t}: ${w.carbon[i]}, ${w.mineral[i]}, ${w.ground[i]}`);
      }
      w.advance(1);
    }
  });

  test('changing the rules in mid-run moves no matter and changes what follows', () => {
    const a = world({ mut: 0.02 }), b = world({ mut: 0.02 });
    a.advance(200); b.advance(200);
    const before = a.digest();
    a.setRules(0, 'off');
    expect(a.digest()).toBe(before);
    a.advance(50); b.advance(50);
    expect(a.census().residualC).toBe(0);
    expect(a.census().residualM).toBe(0);
    expect(a.digest()).not.toBe(b.digest());
  });
});

describe('crust: one seed, one history', () => {
  test('the same seed gives the same history however the steps are cut, and another seed does not', () => {
    const a = world({ mut: 0.02 }), b = world({ mut: 0.02 }), c = world({ mut: 0.02, seed: 2 });
    a.advance(600);
    for (let k = 0; k < 60; k++) b.advance(10);
    c.advance(600);
    expect(b.digest()).toBe(a.digest());
    expect(c.digest()).not.toBe(a.digest());
  });

  test('pinned: the default world with copy errors, seed 1, step 1,000', () => {
    const w = new CrustWorld({ ...defaultCrustConfig(), mut: 0.02 });
    w.advance(1000);
    expect(w.digest()).toBe('32f43fdc');
  });
});

describe('crust: the rules', () => {
  test('the poison makes one cell doing both earn a quarter of each, where two one-job cells average half', () => {
    const r = 65536;
    expect(plainSplit(8)).toBe(4);
    expect(crustEarn(r, 4, 8)).toEqual([r / 4, r / 4]);
    expect(plainSplit(0)).toBe(8);
    expect(crustEarn(r, 8, 0)).toEqual([r / 2, r / 2]);
    // One-job cells earn the full rate of their one job at any poison.
    expect(crustEarn(r, 16, 8)).toEqual([r, 0]);
    expect(crustEarn(r, 0, 8)).toEqual([0, r]);
  });

  test('green cells never gain mineral and diggers never gain carbon', () => {
    for (const [start, kind] of [['green', GREEN], ['digger', DIGGER]] as const) {
      const w = world({ start, mut: 0, leak: 'off' });
      const missing = kind === GREEN ? w.mineral : w.carbon;
      let last = missing.slice();
      for (let t = 0; t < 50; t++) {
        w.advance(1);
        for (let i = 0; i < w.n; i++) if (w.alive[i]) expect(missing[i]).toBeLessThanOrEqual(last[i]);
        last = missing.slice();
      }
    }
  });

  test('with no copy errors a kind never changes; with them other kinds appear', () => {
    const a = world({ mut: 0 }), b = world({ mut: 0.2 });
    a.advance(1500); b.advance(1500);
    expect(a.changed).toBe(0);
    expect(a.census().kinds[GREEN] + a.census().kinds[DIGGER]).toBe(0);
    expect(b.census().kinds[GREEN]).toBeGreaterThan(0);
    expect(b.census().kinds[DIGGER]).toBeGreaterThan(0);
    expect(a.census().kinds[PLAIN]).toBeGreaterThan(0);
  });

  test('the ground is symmetric, richest at the centre, and every tile is in a band', () => {
    const w = world({ size: 60 });
    const c = w.census();
    expect(c.bands.reduce((s, b) => s + b.tiles, 0)).toBe(3600);
    expect(w.band[30]).toBe(0);
    expect(w.band[0]).toBe(5);
    for (let k = 1; k < 30; k++) expect(w.band[30 - k]).toBe(w.band[30 + k]);
  });

  test('bad settings are refused', () => {
    for (const bad of [{ size: 25 }, { life: 1 }, { rock: 100 }, { air: 399 }, { poison: 1.5 }, { mut: 2 }, { leak: 'near' as 'off' }, { start: 'none' as 'plain' }]) expect(() => world(bad)).toThrow();
  });
});
