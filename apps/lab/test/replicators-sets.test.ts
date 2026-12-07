import { describe, expect, it } from 'vitest';
import def from '../src/replicators/sets/model.ts';
import { FOOD_KINDS, NK, chemistry } from '../src/replicators/sets/chem.ts';
import { World } from '../src/replicators/sets/world.ts';

describe('sets: rules of its own', () => {
  it('marks are read by no rule: neutral runs exactly the nomut chemistry', () => {
    const a = def.create(5, 'neutral') as unknown as { step(): void; world: World };
    const b = def.create(5, 'nomut') as unknown as { step(): void; world: World };
    for (let i = 0; i < 300; i++) { a.step(); b.step(); }
    expect(Array.from(a.world.n)).toEqual(Array.from(b.world.n));
  });

  it('every non-food molecule carries exactly one mark, through reactions, decay and diffusion', () => {
    const w = new World(9, chemistry(), { W: 6, H: 6, novelty: false, marks: 3, markNovelty: true });
    w.fillFood();
    // the founder loop in some wells, and a mixed well set (with cut edges and polymer-on-polymer joins) in others
    for (let i = 0; i < w.N; i += 5) { w.plant(i, 19, 8, i % 3); w.plant(i, 40, 30, (i + 1) % 3); }
    for (let i = 2; i < w.N; i += 4) for (const [k, c] of [[11, 10], [12, 10], [14, 6], [28, 8], [46, 6], [19, 4], [40, 8]]) w.plant(i, k, c, (i + k) % 3);
    for (let s = 0; s < 400; s++) w.step();
    const mk = w.mk!;
    for (let i = 0; i < w.N; i++) for (let k = FOOD_KINDS; k < NK; k++) {
      const slot = i * NK + k;
      expect(mk[slot * 3] + mk[slot * 3 + 1] + mk[slot * 3 + 2]).toBe(w.n[slot]);
    }
  });

  it('the founder set keeps itself going and spreads with variation off', () => {
    const s = def.create(2, 'nomut');
    for (let i = 0; i < 1500; i++) s.step();
    const c = s.census();
    expect(c.occupied).toBe(1);
    expect(c.foreign).toBe(0);
    expect(c.cores).toBe(1);
  });
});
