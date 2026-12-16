import { describe, expect, it } from 'vitest';
import { ONE_LINE, SIM_KEYS, loadSim } from '../src/replicators/registry.ts';
import { Rng } from '../src/replicators/rng.ts';
import { CONDITIONS } from '../src/replicators/types.ts';

describe('replicator prototypes: shared contract', () => {
  it('the seeded generator is stable', () => {
    const r = new Rng(7);
    expect([r.u32(), r.u32(), r.int(1000)]).toEqual([new Rng(7).u32(), (() => { const q = new Rng(7); q.u32(); return q.u32(); })(), (() => { const q = new Rng(7); q.u32(); q.u32(); return q.int(1000); })()]);
    expect(new Rng(7).u32()).not.toBe(new Rng(8).u32());
  });
  for (const key of SIM_KEYS) describe(key, () => {
    it('has words for the index page', () => expect(ONE_LINE[key].length).toBeGreaterThan(20));
    for (const condition of CONDITIONS) it(`${condition}: same seed gives the same run, matter is conserved, the picture is filled`, async () => {
      const def = await loadSim(key);
      expect(def.key).toBe(key);
      const a = def.create(3, condition), b = def.create(3, condition), c = def.create(4, condition);
      const start = a.conserved();
      const keys = Object.keys(a.census());
      expect(keys).toContain('replicators'); expect(keys).toContain('births');
      for (const t of def.traits) expect(keys).toContain(t);
      const n = Math.min(300, def.movieSteps);
      for (let i = 0; i < n; i++) { a.step(); b.step(); c.step(); }
      expect(a.t).toBe(n);
      expect(a.digest()).toBe(b.digest());
      expect(a.digest()).not.toBe(c.digest());
      expect(a.conserved()).toBe(start);
      expect(Object.keys(a.census())).toEqual(keys);
      const px = new Uint8ClampedArray(a.w * a.h * 4);
      const before = a.digest(); a.render(px); a.census();
      expect(a.digest()).toBe(before);
      let alpha = true; for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { alpha = false; break; }
      expect(alpha).toBe(true);
    });
  });
});
