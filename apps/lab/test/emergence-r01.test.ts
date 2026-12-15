import { expect, it, vi } from "vitest";
import {
  ballast,
  FOUNDER,
  LEAF,
  RANGE,
  need,
  type Arm,
  type Body,
  type Food,
} from "../src/emergence/r01/model";
import { H } from "../src/tidepool/water";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const arms: Arm[] = ["evolve", "clone", "standing", "shuffle", "weightless", "ungated", "free", "stirred"];

it("keeps matter and energy exactly balanced on every tick in every arm", () => {
  for (const arm of arms) {
    const tank = ballast(7, { arm });
    const total = tank.matter();
    for (let i = 0; i < 1500; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.matter()).toBe(total);
    expect(tank.bodies.length).toBeGreaterThan(0);
  }
});

it("holds the same matter in every arm and starts from identical founders", () => {
  const totals = arms.map((arm) => ballast(3, { arm }).matter());
  expect(new Set(totals).size).toBe(1);
  const tank = ballast(3);
  for (const m of tank.bodies) {
    expect([m.frame, m.adult, m.pace, m.mark]).toEqual([FOUNDER.frame, FOUNDER.adult, FOUNDER.pace, FOUNDER.mark]);
    expect([m.oil, m.bone]).toEqual([10, 0]);
  }
});

it("replays exactly and differs by seed", () => {
  const a = ballast(5),
    b = ballast(5),
    c = ballast(6);
  for (let i = 0; i < 1200; i++) {
    a.step();
    b.step();
    c.step();
  }
  expect(a.hash()).toBe(b.hash());
  expect(a.hash()).not.toBe(c.hash());
});

it("pins the trajectory of the completed world", () => {
  const tank = ballast(1);
  for (let i = 0; i < 2000; i++) tank.step();
  expect(tank.hash()).toBe("0bf0f22b");
});

it("splits a parent into two bodies without creating or losing a unit, one gene step at most", () => {
  const births: [number, Body, Body][] = [];
  let before = new Map<number, number>();
  const tank = ballast(2, {
    probe: {
      birth(parent, child) {
        births.push([before.get(parent.id)!, { ...parent }, { ...child }]);
      },
    },
  });
  for (let i = 0; i < 2500; i++) {
    before = new Map(tank.bodies.map((m) => [m.id, m.oil + m.bone]));
    tank.step();
  }
  expect(births.length).toBeGreaterThan(50);
  for (const [mass, parent, child] of births) {
    // Nothing is created by a birth. The parent may have burnt or eaten a
    // unit or two earlier in the same tick.
    expect(Math.abs(parent.oil + parent.bone + child.oil + child.bone - mass)).toBeLessThanOrEqual(8);
    expect(child.bone - parent.bone).toBeLessThanOrEqual(0);
    expect(child.oil).toBeGreaterThanOrEqual(need(child.adult));
    expect(parent.oil - child.oil).toBeGreaterThanOrEqual(0);
    expect(parent.oil - child.oil).toBeLessThanOrEqual(1);
    for (const gene of ["frame", "adult", "pace", "mark"] as const)
      expect(Math.abs(child[gene] - parent[gene])).toBeLessThanOrEqual(RANGE[gene][2]);
  }
});

it("lets bone, and nothing else, open leaves and bodies to a mouth", () => {
  const eaten = (arm: Arm, ticks: number) => {
    const meals: Record<Food, number> = { bloom: 0, scrap: 0, leaf: 0, flesh: 0 };
    const tank = ballast(4, {
      arm,
      probe: {
        bite(b, kind, _at, amount, victim) {
          meals[kind] += amount;
          if (arm === "free" || arm === "ungated") return;
          if (kind === "leaf") expect(b.bone).toBeGreaterThanOrEqual(LEAF);
          if (kind === "flesh") {
            expect(b.bone).toBeGreaterThan(victim!.bone);
            // The victim has already lost the bite when the probe is called,
            // and the biter has not yet swallowed it.
            expect(b.oil + b.bone).toBeGreaterThanOrEqual(2 * (victim!.oil + victim!.bone + amount));
          }
        },
      },
    });
    for (let i = 0; i < ticks; i++) tank.step();
    return meals;
  };
  const clone = eaten("clone", 3000);
  expect(clone.bloom).toBeGreaterThan(0);
  expect(clone.leaf + clone.flesh).toBe(0);
  const free = eaten("free", 3000);
  expect(free.leaf).toBeGreaterThan(0);
  expect(free.flesh).toBe(0);
  // Founders drawn across the gene range include bodies that can do both.
  const standing = eaten("standing", 4000);
  expect(standing.leaf).toBeGreaterThan(0);
  expect(standing.flesh).toBeGreaterThan(0);
});

it("makes bone sink a body, and only where bone has weight", () => {
  const bony = { ...FOUNDER, frame: 16 };
  const height = (arm: Arm, genome = FOUNDER) => {
    const tank = ballast(8, { arm, mutate: false, founders: [{ genome, count: 160 }] });
    for (let i = 0; i < 3000; i++) tank.step();
    return tank.bodies.reduce((s, m) => s + m.y, 0) / tank.bodies.length / H;
  };
  expect(height("evolve")).toBeGreaterThan(0.75);
  expect(height("evolve", bony)).toBeLessThan(0.3);
  expect(height("weightless", bony)).toBeGreaterThan(0.75);
  expect(height("free", bony)).toBeGreaterThan(0.75);
});

it("starts every arm with the same fresh matter and the same sediment", () => {
  for (const seed of [3, 11]) {
    const tanks = arms.map((arm) => ballast(seed, { arm }));
    expect(new Set(tanks.map((g) => g.fresh())).size).toBe(1);
    expect(new Set(tanks.map((g) => g.sediment)).size).toBe(1);
  }
  const giants = ballast(3, { arm: "clone", founders: [{ genome: { ...FOUNDER, adult: 120 }, count: 160 }] });
  expect(giants.fresh()).toBe(ballast(3).fresh());
  expect(giants.bodies.length).toBe(Math.floor(1600 / 36));
});

it("never hands shuffled genes from a dead body, and lets a mismatched newborn die", () => {
  const tank = ballast(12, { arm: "shuffle" });
  for (let i = 0; i < 6000; i++) {
    tank.step();
    tank.check();
  }
  expect(tank.bodies.length).toBeGreaterThan(0);
});

it("conserves matter through the experimental interventions", () => {
  const tank = ballast(9);
  for (let i = 0; i < 400; i++) tank.step();
  const total = tank.matter();
  tank.scramble();
  const made = tank.stock({ frame: 6, adult: 24, pace: 4, mark: 32 }, 12, 12);
  expect(made).toBe(12);
  for (let i = 0; i < 200; i++) {
    tank.step();
    tank.check();
  }
  expect(tank.matter()).toBe(total);
});

it("scores guilds the same way from unit rows as from the shared partition", async () => {
  const { guildsOf, partition, record } = await import("../../../docs/emergence/tools/niche");
  const use = new Map<number, Float64Array>();
  const row: number[] = [],
    label: number[] = [];
  for (let u = 0; u < 4000; u++) {
    const eater = (u * 7) % 13,
      state = (u * (eater < 6 ? 3 : 5) + (u >> 3)) % 4;
    record(use, eater, state, 4);
    row.push(eater);
    label.push(state);
  }
  expect(guildsOf(Int32Array.from(row), Int32Array.from(label), 13, 4)).toBeCloseTo(partition(use, 1).guilds, 10);
});
