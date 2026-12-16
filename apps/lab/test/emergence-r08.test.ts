import { expect, it, vi } from "vitest";
import { FOUNDER, RANGE, world, type Body, type Genome } from "../src/emergence/r08/model";
import { world as before } from "../src/emergence/r07/model";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const run = (tank: { step(): void }, ticks: number) => {
  for (let i = 0; i < ticks; i++) tank.step();
};
const NUMBERS = Object.keys(RANGE) as (keyof Genome)[];
const genome = (m: Genome) => NUMBERS.map((k) => m[k]);
const DAY = 960;
// A Bask tank a few days old, with every body marked 1 or 2 by the parity of its id.
const marked = (seed: number, days: number) => {
  const tank = world(seed, { arm: "bask" });
  run(tank, DAY * days);
  const B = tank.bodies as Body[];
  tank.mark(new Set(B.filter((m) => m.id % 2 === 1).map((m) => m.id)), 1);
  tank.mark(new Set(B.filter((m) => m.id % 2 === 0).map((m) => m.id)), 2);
  return tank;
};
type Birth = { t: number; parent: number[]; child: number[]; id: number; line: number; parentLine: number };
const births = (into: Birth[], now: () => number) => ({
  birth: (p: Body, c: Body) => void into.push({ t: now(), parent: genome(p), child: genome(c), id: c.id, line: c.tag, parentLine: p.tag }),
});

it("is round 7's world, body for body and particle for particle, while nothing is stopped", () => {
  for (const options of [{ arm: "bask" as const }, { arm: "bask" as const, bud: true }, { arm: "inert" as const }]) {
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

it("hands a stopped number to every child unchanged and lets the other numbers change", () => {
  for (const fixed of [["adult"], ["mouth"], ["adult", "mouth"]] as (keyof Genome)[][]) {
    const base = marked(5, 4);
    const seen: Birth[] = [];
    const tank = base.fork(0, { fixed, probe: births(seen, () => tank.t) });
    for (let i = 0; i < DAY * 6; i++) {
      tank.step();
      tank.check();
    }
    expect(seen.length).toBeGreaterThan(200);
    const changed = new Set<string>();
    for (const b of seen) NUMBERS.forEach((k, i) => b.child[i] !== b.parent[i] && changed.add(k));
    for (const k of fixed) expect(changed.has(k)).toBe(false);
    // With the split even, `share` and `mock` never mutate; every other free number does.
    for (const k of NUMBERS) if (!fixed.includes(k) && k !== "share" && k !== "mock") expect(changed.has(k), k).toBe(true);
  }
});

it("copies a parent exactly in the stopped line, lets the other line mutate, and hands the mark down", () => {
  for (const still of [1, 2]) {
    const base = marked(6, 4);
    const seen: Birth[] = [];
    const tank = base.fork(0, { still, probe: births(seen, () => tank.t) });
    run(tank, DAY * 6);
    tank.check();
    const stopped = seen.filter((b) => b.parentLine === still),
      free = seen.filter((b) => b.parentLine !== still);
    expect(stopped.length).toBeGreaterThan(50);
    expect(free.length).toBeGreaterThan(50);
    for (const b of seen) expect(b.line).toBe(b.parentLine);
    for (const b of stopped) expect(b.child).toEqual(b.parent);
    expect(free.some((b) => b.child.some((v, i) => v !== b.parent[i]))).toBe(true);
    expect((tank.bodies as Body[]).every((m) => m.tag === 1 || m.tag === 2)).toBe(true);
  }
});

it("stops a number within one line only, when asked", () => {
  for (const within of [1, 2]) {
    const base = marked(7, 4);
    const seen: Birth[] = [];
    const tank = base.fork(0, { fixed: ["mouth"], within, probe: births(seen, () => tank.t) });
    run(tank, DAY * 8);
    tank.check();
    const at = NUMBERS.indexOf("mouth"),
      size = NUMBERS.indexOf("adult");
    const inside = seen.filter((b) => b.parentLine === within),
      outside = seen.filter((b) => b.parentLine !== within);
    expect(inside.length).toBeGreaterThan(100);
    expect(outside.length).toBeGreaterThan(100);
    expect(inside.every((b) => b.child[at] === b.parent[at])).toBe(true);
    expect(outside.some((b) => b.child[at] !== b.parent[at])).toBe(true);
    // The stopped line still mutates in its other numbers.
    expect(inside.some((b) => b.child[size] !== b.parent[size])).toBe(true);
  }
  expect(world(2, { arm: "bask", fixed: ["mouth"], within: 1 }).hash()).not.toBe(world(2, { arm: "bask", fixed: ["mouth"] }).hash());
});

it("leaves every other draw as it was: the first child a stop changes differs only in the stopped number", () => {
  for (const name of ["adult", "mouth"] as (keyof Genome)[]) {
    const base = marked(8, 4);
    const a: Birth[] = [],
      b: Birth[] = [];
    const plain = base.fork(0, { probe: births(a, () => plain.t) });
    const held = base.fork(0, { fixed: [name], probe: births(b, () => held.t) });
    const at = NUMBERS.indexOf(name);
    let first = -1;
    for (let i = 0; i < DAY * 6 && first < 0; i++) {
      plain.step();
      held.step();
      first = a.findIndex((x) => x.child[at] !== x.parent[at]);
      // Until the tick of that birth the two copies are one tank, body for body and particle for particle.
      if (first < 0) {
        expect(held.bodies).toEqual(plain.bodies);
        expect(held.motes).toEqual(plain.motes);
      }
    }
    expect(first).toBeGreaterThan(0);
    // Every birth before it, in order, is the same in both, those of its own tick included.
    expect(b.slice(0, first)).toEqual(a.slice(0, first));
    const mine = a[first],
      twin = b[first];
    expect([twin.id, twin.t, twin.line]).toEqual([mine.id, mine.t, mine.line]);
    expect(twin.parent).toEqual(mine.parent);
    NUMBERS.forEach((k, i) => expect(twin.child[i], k).toBe(k === name ? twin.parent[i] : mine.child[i]));
  }
});

it("does not scramble a stopped mouth either", () => {
  const seen: Birth[] = [];
  const tank = world(5, { arm: "scramble", fixed: ["mouth"], probe: births(seen, () => tank.t) });
  run(tank, DAY * 3);
  const at = NUMBERS.indexOf("mouth");
  expect(seen.length).toBeGreaterThan(100);
  expect(seen.every((x) => x.child[at] === x.parent[at])).toBe(true);
});

it("with mutation off, a stop changes nothing", () => {
  const base = marked(9, 3);
  const a = base.fork(0, { mutate: false }),
    b = base.fork(0, { mutate: false, fixed: ["mouth"], still: 1 });
  run(a, DAY * 2);
  run(b, DAY * 2);
  expect(b.bodies).toEqual(a.bodies);
  expect(b.motes).toEqual(a.motes);
});

it("replays exactly: an unstopped copy is the tank's own future, and the same stop twice gives the same tank", () => {
  const base = marked(11, 3);
  const copy = base.fork(0);
  const one = base.fork(0, { fixed: ["adult"], still: 2 }),
    two = base.fork(0, { fixed: ["adult"], still: 2 });
  run(base, DAY * 2);
  run(copy, DAY * 2);
  run(one, DAY * 2);
  run(two, DAY * 2);
  expect(copy.hash()).toBe(base.hash());
  expect(copy.bodies).toEqual(base.bodies);
  expect(two.hash()).toBe(one.hash());
  expect(two.bodies).toEqual(one.bodies);
  // Two days on, the stopped copy is another tank, in its bodies and not only in what is hashed.
  expect(one.bodies).not.toEqual(base.bodies);
  // The stops are part of what is hashed.
  expect(world(2, { arm: "bask", fixed: ["mouth"] }).hash()).not.toBe(world(2, { arm: "bask" }).hash());
  expect(world(2, { arm: "bask", still: 1 }).hash()).not.toBe(world(2, { arm: "bask" }).hash());
  expect(FOUNDER.mouth).toBe(11);
});
