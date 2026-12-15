import { expect, it } from "vitest";
import { lift, world, type Body } from "../src/emergence/r09/model";
import { world as before } from "../src/emergence/r08/model";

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
    // A founder starts at 8 units, where the falling lift is nothing: it is
    // 16 lower than its twin after one tick, unless the sand or the surface
    // stopped one of them.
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
  run(still, DAY * 2);
  still.check();
  expect(still.hash()).not.toBe(a.hash());
});
