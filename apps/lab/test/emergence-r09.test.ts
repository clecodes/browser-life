import { expect, it, vi } from "vitest";
import { FOUNDER, lift, world, type Body } from "../src/emergence/r09/model";
import { world as before } from "../src/emergence/r08/model";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const run = (tank: { step(): void }, ticks: number) => {
  for (let i = 0; i < ticks; i++) tank.step();
};
const DAY = 960;
const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];

it("is round 8's world, body for body and particle for particle, while lift does not fall with size", () => {
  for (const options of [{ arm: "inert" as const }, { arm: "both" as const }, { arm: "bask" as const, bud: true }]) {
    const a = before(3, options),
      b = world(3, options);
    for (let i = 0; i < 6; i++) {
      run(a, 640);
      run(b, 640);
      expect(b.bodies).toEqual(a.bodies);
      expect(b.motes).toEqual(a.motes);
      expect([b.sediment, b.growth, b.burns, b.births, b.deaths]).toEqual([a.sediment, a.growth, a.burns, a.births, a.deaths]);
      expect(b.hash()).toBe(a.hash());
    }
  }
});

it("gives the lift the plan states, falling as a body grows and rounding toward the sand", () => {
  expect([4, 8, 16, 27, 64].map((oil) => lift(oil, 2))).toEqual([3, 0, -4, -8, -16]);
  expect([4, 16, 27, 64].map((oil) => lift(oil, 3))).toEqual([11, 4, 0, -8]);
  // It never rises as oil is added, at either still point.
  for (const still of [2, 3]) for (let oil = 1; oil < 400; oil++) expect(lift(oil + 1, still)).toBeLessThanOrEqual(lift(oil, still));
  // No body under the rule gets the 16 that every body gets without it.
  for (let oil = 1; oil < 400; oil++) expect(lift(oil, 2)).toBeLessThan(16);
});

it("moves bodies down and nothing else on the first tick, and keeps matter exact", () => {
  for (const arm of ["inert", "both"] as const) {
    const plain = world(7, { arm }),
      deep = world(7, { arm, sink: 2 });
    expect(deep.bodies).toEqual(plain.bodies);
    const total = deep.matter();
    run(plain, 1);
    run(deep, 1);
    const a = plain.bodies as Body[],
      b = deep.bodies as Body[];
    expect(b.length).toBe(a.length);
    // A founder starts at 10 units, where the falling lift is 1 downward and
    // the plain lift 16 upward. Speed changes by at most 6 a tick, so after
    // one tick it is lower than its twin, unless the sand or the surface
    // stopped both.
    let lower = 0;
    for (let i = 0; i < a.length; i++) {
      expect(b[i].id).toBe(a[i].id);
      expect(b[i].oil).toBe(a[i].oil);
      expect(b[i].y).toBeLessThanOrEqual(a[i].y);
      if (b[i].y < a[i].y) lower++;
    }
    expect(lower).toBeGreaterThan(a.length / 2);
    for (let day = 0; day < 6; day++) {
      run(deep, DAY);
      deep.check();
      expect(deep.matter()).toBe(total);
    }
    expect(deep.hash()).not.toBe(plain.hash());
  }
});

it("leaves bodies lower in the water after ten days than the same seed without it", () => {
  const plain = world(2, { arm: "inert" }),
    deep = world(2, { arm: "inert", sink: 2 });
  run(plain, DAY * 10);
  run(deep, DAY * 10);
  expect(deep.bodies.length).toBeGreaterThan(50);
  expect(median((deep.bodies as Body[]).map((m) => m.y))).toBeLessThan(median((plain.bodies as Body[]).map((m) => m.y)));
});

it("applies the lift by each body's own size: large founders end lower than small ones, and only under the rule", () => {
  // Founders that do not steer at all, so that nothing moves them but lift
  // and the water. A founder starts with a quarter of its adult size and 6
  // more: 10 units at adult size 16, 36 at 120. They start at the same
  // places whatever their size. Forty of the large fit in a tank's matter.
  const drifter = (adult: number) => [{ genome: { ...FOUNDER, adult, food: 0, small: 0, large: 0, up: 0, roam: 0 }, count: 40 }];
  const after = (sink: number, adult: number) => {
    const tank = world(5, { arm: "inert", sink, founders: drifter(adult) });
    const first = (tank.bodies as Body[]).map((m) => [m.id, m.oil]);
    run(tank, 24);
    return { first, y: new Map((tank.bodies as Body[]).map((m) => [m.id, m.y])) };
  };
  expect(lift(10, 2)).toBe(-1);
  expect(lift(36, 2)).toBe(-10);
  const small = after(2, 16),
    large = after(2, 120);
  expect(small.first.every(([, oil]) => oil === 10)).toBe(true);
  expect(large.first.every(([, oil]) => oil === 36)).toBe(true);
  let lower = 0,
    seen = 0;
  for (const [id, y] of small.y) {
    const other = large.y.get(id);
    if (other === undefined) continue;
    seen++;
    expect(other).toBeLessThanOrEqual(y);
    if (other < y) lower++;
  }
  expect(small.first.length).toBe(40);
  expect(large.first.length).toBe(40);
  expect(seen).toBeGreaterThan(30);
  expect(lower).toBeGreaterThan(seen * 0.8);
  // Without the rule a body's size does not enter its lift: the same two
  // sets of founders are at the same heights.
  const a = after(0, 16),
    b = after(0, 120);
  for (const [id, y] of a.y) if (b.y.has(id)) expect(b.y.get(id)).toBe(y);
});

it("replays exactly, and a copy carries the rule with it", () => {
  const a = world(11, { arm: "both", sink: 2 }),
    b = world(11, { arm: "both", sink: 2 });
  run(a, DAY * 3);
  run(b, DAY * 3);
  expect(b.hash()).toBe(a.hash());
  const copy = a.fork(0, {});
  run(a, DAY * 2);
  run(copy, DAY * 2);
  expect(copy.bodies).toEqual(a.bodies);
  expect(copy.hash()).toBe(a.hash());
  // A copy with mutation off is a different tank from then on, still with the rule.
  const still = b.fork(0, { mutate: false });
  expect(still.state.sink).toBe(2);
  expect(still.state.mutate).toBe(false);
  expect(b.state.mutate).toBe(true);
  run(still, DAY * 2);
  still.check();
  expect(still.hash()).not.toBe(a.hash());
});
