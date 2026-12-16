import { describe, expect, it } from 'vitest';
import def from '../src/replicators/clay/model.ts';
import { familyOf } from '../src/replicators/clay/observer.ts';
import { EVOLVE, K, NEUTRAL, NOMUT, W, World } from '../src/replicators/clay/world.ts';
import { CONDITIONS } from '../src/replicators/types.ts';

const tiles = (w: World) => w.looseTotal() + w.crystalTotal();

describe('clay: crystal genes', () => {
  for (const condition of CONDITIONS) it(`${condition}: matter is conserved on every step and no solution count goes negative`, () => {
    const sim = def.create(5, condition) as unknown as { world: World; step(): void };
    const start = tiles(sim.world);
    for (let i = 0; i < 3000; i++) {
      sim.step();
      expect(tiles(sim.world)).toBe(start);
    }
    for (let i = 0; i < sim.world.sol.length; i++) expect(sim.world.sol[i]).toBeGreaterThanOrEqual(0);
  });

  it('founders are the same in every condition', () => {
    const lay = (w: World) => w.pieces.map((p) => p && [p.o, p.pa, p.pc, ...p.kinds.flatMap((r) => Array.from(r))].join(','));
    const e = new World(9, EVOLVE), n = new World(9, NEUTRAL), m = new World(9, NOMUT);
    expect(lay(n)).toEqual(lay(e));
    expect(lay(m)).toEqual(lay(e));
  });

  it('no rule reads the hidden origin tag', () => {
    const a = new World(11, EVOLVE), b = new World(11, EVOLVE);
    for (const p of b.pieces) if (p) for (const row of p.tags) row.fill(7);
    const kinds = (w: World) => w.pieces.map((p) => p && [p.pa, p.pc, ...p.kinds.flatMap((r) => Array.from(r))].join(',')).join('|');
    for (let i = 0; i < 2000; i++) { a.step(); b.step(); }
    expect(kinds(b)).toBe(kinds(a));
    expect(Array.from(b.sol)).toEqual(Array.from(a.sol));
  });

  it('every piece stays connected: each slot is one run and all runs share at least one complete layer', () => {
    const w = new World(13, EVOLVE);
    for (let i = 0; i < 3000; i++) {
      w.step();
      if (i % 100) continue;
      for (const p of w.pieces) {
        if (!p) continue;
        const [a, b] = World.core(p);
        expect(a).toBeLessThanOrEqual(b);
        for (let j = 0; j < W; j++) for (let r = 0; r < p.kinds.length; r++) expect(p.kinds[r][j] >= 0).toBe(r >= p.lo[j] && r <= p.hi[j]);
      }
    }
  });

  it('neutral: one bond strength for every pair and kind-blind supply; nomut: no mistakes', () => {
    expect(new Set(NEUTRAL.side).size).toBe(1);
    expect(NEUTRAL.kindBlind).toBe(true);
    expect(NEUTRAL.mistake).toBe(EVOLVE.mistake);
    expect(NOMUT.mistake).toBe(0);
    expect(NOMUT.side).toBe(EVOLVE.side);
  });

  it('pattern families read a ribbon either way round', () => {
    expect(familyOf([0, 1, 2, 3])).toBe(familyOf([3, 2, 1, 0]));
    expect(familyOf([0, 1, 2, 3])).not.toBe(familyOf([0, 1, 3, 2]));
    expect(familyOf([K - 1, 0, 0, 0])).toBe(familyOf([0, 0, 0, K - 1]));
  });
});
