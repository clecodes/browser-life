import { expect, it } from 'vitest';
import { type PatchRefill, SoftRoamWorld } from '../src/softroam/kernel';
import { steeringWorld } from '../src/softroam/steering';

const cfg = {
  ...steeringWorld(1, 48, .3, true, false, 2000, 'short', 1).cfg,
  startPatches: 0,
  matter: 1000,
  patchCycle: { first: 1, second: 8, duration: 40 },
};
it('travels in a straight line on the torus, honoring the original radius and all five payments', () => {
  for (const seed of [1, 2]) {
    for (const drift of [1, 2, 3]) {
      const sample = (reorder: boolean) => {
        const w = new SoftRoamWorld({ ...cfg, size: 19, seed, patchRefill: { interval: 60, drift, reorder } });
        const centers = [];
        for (let k = 0; k < 5; k++) {
          w.advance(k ? 60 : 41);
          w.checkInvariants();
          expect(w.census().prepaid).toBe(800 - k * 200);
          expect(w.events.portions).toHaveLength(1);
          const p = w.events.portions[0];
          expect([p.part, p.units, p.radius]).toEqual([k, 200, 1]);
          centers.push([p.x, p.y]);
        }
        return { centers, food: w.food, digest: w.digest() };
      };
      const a = sample(false), b = sample(true);
      expect(b.centers).toEqual([0, 3, 1, 4, 2].map((k) => a.centers[k]));
      expect(b.food).toEqual(a.food);
      expect(b.digest).toEqual(a.digest);
      const moves = a.centers.slice(1).map((p, i) => p.map((v, j) => ((v - a.centers[i][j] + 28) % 19) - 9));
      expect(moves).toEqual(Array(4).fill(moves[0]));
      expect(Math.abs(moves[0][0]) + Math.abs(moves[0][1])).toBe(drift);
    }
  }
});
it('separates pending schedules before they diverge and rejects ambiguous movement rules', () => {
  const w = (options: Omit<PatchRefill, 'interval'>) =>
    new SoftRoamWorld({ ...cfg, patchRefill: { interval: 60, ...options } });
  const tanks = [w({}), w({ drift: 1 }), w({ drift: 2 }), w({ drift: 2, reorder: true })];
  for (const t of tanks) t.advance(41);
  expect(new Set(tanks.map((t) => t.digest())).size).toBe(4);
  for (const t of tanks) expect(t.food).toEqual(tanks[0].food);
  for (const invalid of [{ drift: 0 }, { drift: 4 }, { drift: 1.5 }, { drift: 2, scatter: true }, { reorder: true }]) {
    expect(() => w(invalid)).toThrow(/patch/);
  }
});
