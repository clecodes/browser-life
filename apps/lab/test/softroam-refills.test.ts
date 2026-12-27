import { expect, it } from 'vitest';
import { SoftRoamWorld } from '../src/softroam/kernel';
import { steeringWorld } from '../src/softroam/steering';

const cfg = { ...steeringWorld(2, 48, .3, true, false, 2000, 'short', 1).cfg, startPatches: 0 };
it('repays each tile exactly across a season boundary, even with no remaining reservoir', () => {
  for (const radius of [1, 3, 8]) {
    const config = { ...cfg, matter: 1000, patchCycle: { first: radius, second: 2, duration: 40 } };
    const w = new SoftRoamWorld({ ...config, patchRefill: { interval: 60 } }), old = new SoftRoamWorld(config);
    expect(w.digest()).toBe(old.digest());
    old.advance(281);
    for (let step = 1; step <= 281; step++) {
      w.stepOnce();
      w.checkInvariants();
      if (step >= 41 && (step - 41) % 60 === 0) {
        const part = (step - 41) / 60;
        expect(w.census().prepaid).toBe(800 - 200 * part);
        expect(w.reservoir).toBe(0);
        expect(w.events.portions).toMatchObject([{ born: 40, part, radius, units: 200 }]);
        if (radius !== 3) expect(w.food).toEqual(old.food.map((f) => f * (part + 1) / 5));
      } else expect(w.events.portions).toHaveLength(0);
    }
    expect(w.food).toEqual(old.food);
    expect(w.digest()).toEqual(old.digest());
    expect(w.patches).toBe(1);
  }
});
it('keeps starts identical and overlaps offset refills with new funding', () => {
  const run = (scatter: boolean) =>
    new SoftRoamWorld({ ...cfg, startPatches: 1, patchRefill: { interval: 20, scatter } });
  const w = run(false), v = run(true);
  expect(w.food).toEqual(new SoftRoamWorld({ ...cfg, startPatches: 1 }).food);
  w.advance(41);
  v.advance(41);
  expect(w.food).toEqual(v.food);
  expect(w.digest()).not.toEqual(v.digest());
  const { x, y } = w.events.patches[0];
  w.advance(40);
  v.advance(40);
  expect(w.events.portions.map((p) => [p.born, p.part])).toEqual([[40, 2], [80, 0]]);
  expect(w.events.portions[0]).toMatchObject({ x, y });
  expect(v.events.portions[0]).not.toMatchObject({ x, y });
  expect(w.food).not.toEqual(v.food);
  expect(w.census().prepaid).toBe(1200);
  expect(w.census().prepaid).toBe(v.census().prepaid);
  expect(w.reservoir).toBe(v.reservoir);
  for (const a of [w, v]) a.checkInvariants();
});
it('conserves partial final portions even for tiny budgets and rejects bad intervals', () => {
  for (const n of [1, 3, 8, 101, 999]) {
    const w = new SoftRoamWorld({ ...cfg, matter: n, patchFood: n, patchRefill: { interval: 5 } });
    const v = new SoftRoamWorld({ ...cfg, matter: n, patchFood: n });
    v.advance(61);
    w.advance(61);
    expect(w.digest()).toBe(v.digest());
    w.checkInvariants();
  }
  for (const interval of [0, -1, 1.5, 10001]) {
    expect(() => new SoftRoamWorld({ ...cfg, patchRefill: { interval } })).toThrow(/patchRefill/);
  }
});
