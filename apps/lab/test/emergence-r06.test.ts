import { expect, it, vi } from "vitest";
import { ARMS, FOUNDER, PARTICLE, feeding, frond, gape, world, type Body } from "../src/emergence/r06/model";
import { world as veerWorld } from "../src/emergence/r04/model";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const run = (tank: { step(): void }, ticks: number) => {
  for (let i = 0; i < ticks; i++) tank.step();
};
const SHARED = ["id", "parent", "founder", "born", "gen", "x", "y", "z", "vx", "vy", "vz", "heading", "oil", "rest", "target", "meals", "lastMeal", "pitch", "swum", "work", "tag", "dead", "adult", "pace", "mark", "mouth", "food", "small", "large", "up", "roam"];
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
    // Every field the two worlds share, on every body and every particle.
    const body = (m: Record<string, unknown>) => SHARED.map((k) => m[k]);
    expect(b.bodies.map((m) => body(m as unknown as Record<string, unknown>))).toEqual(a.bodies.map((m) => body(m as unknown as Record<string, unknown>)));
    expect(b.bodies.map((m) => m.ate)).toEqual(a.bodies.map((m) => m.ate.slice(0, 2).concat(0, m.ate[3])));
    const mote = (p: { id: number; kind: string; oil: number; born: number; settled: number; gone: boolean; x: number; y: number; z: number }) => [p.id, p.kind, p.oil, p.born, p.settled, p.gone, p.x, p.y, p.z];
    expect(b.motes.map(mote)).toEqual(a.motes.map(mote));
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
  // Three independent tallies: units made from light (one call a unit), oil
  // swallowed (before a quarter passes through), and what `life` holds.
  const lit = new Map<number, number>(),
    swallowed = new Map<number, number>();
  const tank = world(4, {
    arm: "bask",
    probe: {
      bask: (b) => void lit.set(b.id, (lit.get(b.id) ?? 0) + 1),
      bite: (b, _kind, _at, amount) => void swallowed.set(b.id, (swallowed.get(b.id) ?? 0) + amount),
    },
  });
  run(tank, 960 * 2);
  let checked = 0,
    ate = 0;
  for (const m of tank.bodies as Body[]) {
    expect(m.life[2]).toBe(lit.get(m.id) ?? 0);
    expect(m.life[0]).toBe(0);
    const kept = m.life[1] + m.life[3];
    expect(kept).toBeLessThanOrEqual(swallowed.get(m.id) ?? 0);
    ate += kept;
    checked++;
  }
  expect(checked).toBeGreaterThan(50);
  expect(ate).toBeGreaterThan(0);
  // A newborn starts with nothing in its own tally, whatever its parent kept.
  const born: Body[] = [];
  const fresh = world(4, { arm: "bask", probe: { birth: (_p, child) => void born.push({ ...child, life: [...child.life] as Body["life"] }) } });
  run(fresh, 960);
  expect(born.length).toBeGreaterThan(20);
  for (const c of born) expect(c.life).toEqual([0, 0, 0, 0]);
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

it("returns the oil of removed bodies to the water where they were, and keeps the books", () => {
  const tank = world(8, { arm: "bask" });
  run(tank, 960);
  const total = tank.matter();
  const gone = tank.bodies.slice(0, 40).map((m) => ({ id: m.id, x: m.x, y: m.y, z: m.z, oil: m.oil }));
  const ids = new Set(gone.map((m) => m.id));
  const oil = gone.reduce((s, m) => s + m.oil, 0);
  const before = new Set(tank.motes.map((p) => p.id));
  expect(tank.cull(ids)).toBe(oil);
  const fresh = tank.motes.filter((p) => !before.has(p.id));
  expect(fresh.length).toBe(oil);
  // Each new unit is spent matter, within 32 units of a removed body on every axis.
  for (const p of fresh) {
    expect(p.kind).toBe("ash");
    expect(p.oil).toBe(1);
    expect(gone.some((m) => Math.abs(p.x - m.x) <= 32 && Math.abs(p.y - m.y) <= 32 && Math.abs(p.z - m.z) <= 32)).toBe(true);
  }
  expect(tank.bodies.some((m) => ids.has(m.id))).toBe(false);
  expect(tank.matter()).toBe(total);
  tank.check();
  run(tank, 300);
  tank.check();
});

it("takes a newborn's mouth from a living body, and everything else from its parent, where mouths are not handed down", () => {
  let other = 0,
    same = 0;
  const tank = world(11, {
    arm: "scramble",
    mutate: false,
    founders: [
      { genome: { ...FOUNDER, mouth: 4, mark: 5 }, count: 80 },
      { genome: { ...FOUNDER, mouth: 11, mark: 50 }, count: 80 },
    ],
    probe: {
      birth(p, child) {
        // With mutation off only two mouths exist, and every other number is the parent's.
        expect([4, 11]).toContain(child.mouth);
        for (const k of ["adult", "pace", "mark", "food", "small", "large", "up", "roam"] as const) expect(child[k]).toBe(p[k]);
        if (child.mouth === p.mouth) same++;
        else other++;
      },
    },
  });
  run(tank, 960 * 2);
  expect(other).toBeGreaterThan(10);
  expect(same).toBeGreaterThan(10);
  // The same founders where mouths are handed down: no child differs.
  let moved = 0;
  const plain = world(11, { arm: "bask", mutate: false, founders: [{ genome: { ...FOUNDER, mouth: 4 }, count: 80 }, { genome: { ...FOUNDER, mouth: 11 }, count: 80 }], probe: { birth: (p, child) => void (moved += +(child.mouth !== p.mouth)) } });
  run(plain, 960 * 2);
  expect(moved).toBe(0);
});
