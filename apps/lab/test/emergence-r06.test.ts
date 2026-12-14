import { expect, it } from "vitest";
import { ARMS, FOUNDER, PARTICLE, feeding, frond, gape, world, type Body } from "../src/emergence/r06/model";
import { world as veerWorld } from "../src/emergence/r04/model";

const run = (tank: { step(): void }, ticks: number) => {
  for (let i = 0; i < ticks; i++) tank.step();
};
const founders = (mouth: number, count = 160) => [{ genome: { ...FOUNDER, mouth }, count }];

it("keeps matter and energy exactly balanced on every tick in every arm", () => {
  for (const arm of ARMS) {
    const tank = world(7, { arm });
    for (let i = 0; i < 700; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.bodies.length).toBeGreaterThan(0);
  }
});

it("is round 4's world, body for body, where no body catches light", () => {
  const a = veerWorld(3, { arm: "veer" }),
    b = world(3, { arm: "inert" });
  for (let i = 0; i < 6; i++) {
    run(a, 320);
    run(b, 320);
    expect(b.bodies.map((m) => [m.id, m.x, m.y, m.z, m.oil, m.mouth, m.adult])).toEqual(a.bodies.map((m) => [m.id, m.x, m.y, m.z, m.oil, m.mouth, m.adult]));
    expect(b.motes.length).toBe(a.motes.length);
    expect([b.sediment, b.growth, b.burns, b.births, b.deaths]).toEqual([a.sediment, a.growth, a.burns, a.births, a.deaths]);
  }
});

it("has no plants, no bloom and no sediment where bodies live on light", () => {
  for (const arm of ["bask", "free", "scramble"] as const) {
    const tank = world(5, { arm });
    run(tank, 960);
    expect(tank.sites.length).toBe(0);
    expect(tank.sediment).toBe(0);
    expect(tank.motes.some((p) => p.kind === "bloom")).toBe(false);
    expect(tank.growth).toBeGreaterThan(0);
  }
});

it("gives a mouth what it takes from the light, and nothing else", () => {
  // Lit surface is the share of 16 * oil^(2/3) that is not mouth.
  expect(frond(27, 12)).toBe((frond(27, 0) * 4) >> 4);
  expect(frond(27, 4)).toBe((frond(27, 0) * 12) >> 4);
  for (let mouth = 1; mouth < 12; mouth++) expect(frond(20, mouth)).toBeGreaterThan(frond(20, mouth + 1));
});

it("lets a body whose mouth is too narrow live on light alone", () => {
  const made = [0, 0, 0, 0];
  const tank = world(2, { arm: "bask", founders: founders(2), mutate: false, probe: { fed: (_b, food, units) => void (made[food] += units) } });
  expect(feeding({ ...FOUNDER, mouth: 2 })).toBeLessThan(PARTICLE);
  run(tank, 960 * 3);
  expect(tank.bodies.length).toBeGreaterThan(0);
  expect(made[2]).toBeGreaterThan(100);
  expect(made[0] + made[1] + made[3]).toBe(0);
  for (const m of tank.bodies) expect(gape(m.oil, m.mouth)).toBeLessThan(PARTICLE);
});

it("counts each unit a body keeps once, by where it came from, since its own birth", () => {
  const made = new Map<number, number[]>();
  const tank = world(4, {
    arm: "bask",
    probe: {
      fed(b, food, units) {
        const v = made.get(b.id) ?? [0, 0, 0, 0];
        v[food] += units;
        made.set(b.id, v);
      },
    },
  });
  run(tank, 960 * 2);
  let checked = 0;
  for (const m of tank.bodies as Body[]) {
    expect(m.life).toEqual(made.get(m.id) ?? [0, 0, 0, 0]);
    checked++;
  }
  expect(checked).toBeGreaterThan(50);
});

it("makes the same tank from the same seed, and a copy that goes the same way", () => {
  const a = world(9, { arm: "bask" }),
    b = world(9, { arm: "bask" });
  run(a, 1200);
  run(b, 1200);
  expect(b.hash()).toBe(a.hash());
  const c = a.fork();
  run(a, 600);
  run(c, 600);
  expect(c.hash()).toBe(a.hash());
  c.check();
  expect(world(10, { arm: "bask" }).hash()).not.toBe(world(9, { arm: "bask" }).hash());
});

it("hands every number down unchanged in a copy with mutation off", () => {
  const tank = world(6, { arm: "bask" });
  run(tank, 960);
  let births = 0;
  const copy = tank.fork(0, {
    mutate: false,
    probe: {
      birth(p, child) {
        births++;
        for (const k of ["adult", "pace", "mark", "mouth", "food", "small", "large", "up", "roam"] as const) expect(child[k]).toBe(p[k]);
      },
    },
  });
  run(copy, 960 * 2);
  expect(births).toBeGreaterThan(20);
});

it("returns the oil of removed bodies to the water and keeps the books", () => {
  const tank = world(8, { arm: "bask" });
  run(tank, 960);
  const total = tank.matter();
  const ids = new Set(tank.bodies.slice(0, 40).map((m) => m.id));
  const oil = tank.bodies.filter((m) => ids.has(m.id)).reduce((s, m) => s + m.oil, 0);
  const before = tank.motes.length;
  expect(tank.cull(ids)).toBe(oil);
  expect(tank.motes.length).toBe(before + oil);
  expect(tank.bodies.some((m) => ids.has(m.id))).toBe(false);
  expect(tank.matter()).toBe(total);
  tank.check();
  run(tank, 300);
  tank.check();
});

it("takes a newborn's mouth from any living body where mouths are not handed down", () => {
  let other = 0,
    births = 0;
  const tank = world(11, {
    arm: "scramble",
    founders: [
      { genome: { ...FOUNDER, mouth: 4 }, count: 80 },
      { genome: { ...FOUNDER, mouth: 11 }, count: 80 },
    ],
    probe: {
      birth(p, child) {
        births++;
        if (Math.abs(child.mouth - p.mouth) > 1) other++;
      },
    },
  });
  run(tank, 960 * 2);
  expect(births).toBeGreaterThan(40);
  expect(other).toBeGreaterThan(births / 5);
});
