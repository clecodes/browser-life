import { expect, it } from "vitest";
import { shallows } from "../src/shallows/model";
import { DAY, H, L, W } from "../src/tidepool/water";

it("recirculates finite material, including at the glass, and cannot draw an empty bed", () => {
  const tank = shallows(9);
  const total = tank.matter(),
    supply = tank.sediment,
    before = tank.snow.length;
  let drawn = 0;
  for (let i = 0; i < supply && tank.sediment; i++)
    drawn += tank.scatter(W, H, L);
  expect(drawn).toBe(supply);
  expect(tank.snow).toHaveLength(before + supply);
  expect(tank.scatter(0, 0, 0)).toBe(0);
  expect(tank.matter()).toBe(total);
  tank.check();
  for (let i = 0; i < DAY; i++) tank.step();
  tank.check();
  expect(tank.sediment).toBeGreaterThan(0);
  expect(tank.growth).toBeGreaterThan(0);
});

it("draws fish to the actual drop and records each meal against one consumed mote", () => {
  const tank = shallows(1);
  const drawn = tank.scatter(W / 2, Math.round(H * 0.71), Math.round(L * 0.6));
  const ids = new Set(
    tank.snow.filter((p) => p.source === "feed").map((p) => p.id),
  );
  expect(ids.size).toBe(drawn);
  const visitors = new Set<number>();
  let eaten = 0;
  for (let i = 0; i < 120; i++) {
    tank.step();
    tank.check();
    for (const m of tank.movers) {
      if (m.kind === "shoal" && ids.has(m.target)) visitors.add(m.id);
      const bite = m.lastFood;
      if (m.lastMeal !== tank.t || !bite || bite.source !== "feed") continue;
      expect(bite.amount).toBe(1);
      expect(ids.delete(bite.id)).toBe(true);
      expect(tank.snow.some((p) => p.id === bite.id)).toBe(false);
      eaten++;
    }
  }
  expect(visitors.size).toBeGreaterThan(4);
  expect(eaten).toBeGreaterThanOrEqual(drawn / 2);
});

it("replays the water, stores, steering and feeding history for a given seed and input sequence", () => {
  const a = shallows(8),
    b = shallows(8);
  expect(shallows(6).sites).not.toEqual(a.sites);
  for (let i = 0; i < 400; i++) {
    if (i === 23 || i === 160)
      for (const tank of [a, b]) tank.scatter(2200, 1740, 1100);
    a.step();
    b.step();
  }
  expect(a.field).toEqual(b.field);
  expect(a.sites).toEqual(b.sites);
  expect(a.movers).toEqual(b.movers);
  expect(a.snow).toEqual(b.snow);
  expect(a.sediment).toBe(b.sediment);
});

it("keeps all five feeding niches active and conserves every unit through a full seasonal cycle", () => {
  const tank = shallows(1);
  const total = tank.matter();
  let minSun = tank.sky().sun,
    dayGrowth = 0,
    nightGrowth = 0;
  let shrimpWaste = 0,
    grazerBites = 0;
  const foods = new Set<string>();
  expect(minSun).toBeGreaterThan(700);
  for (let i = 0; i < 7 * DAY; i++) {
    const initial = tank.growth;
    tank.step();
    tank.check();
    if (tank.sky().sun === 0) nightGrowth += tank.growth - initial;
    else dayGrowth += tank.growth - initial;
    minSun = Math.min(minSun, tank.sky().sun);
    for (const m of tank.movers) {
      if (m.lastMeal !== tank.t || !m.lastFood) continue;
      const food = m.lastFood;
      foods.add(food.source);
      if (m.kind === "shrimp" && food.source === "waste") shrimpWaste++;
      if (m.kind === "grazer") {
        const leaf = tank.sites.find((s) => s.id === food.id);
        if (!leaf || food.source !== "leaf" || leaf.y >= food.y)
          throw Error("Missing bite");
        grazerBites++;
      }
    }
  }
  expect(minSun).toBe(0);
  expect(dayGrowth).toBeGreaterThan(0);
  expect(nightGrowth).toBe(0);
  expect(foods).toEqual(new Set(["leaf", "bloom", "waste", "scale"]));
  expect(grazerBites).toBeGreaterThan(0);
  expect(shrimpWaste).toBeGreaterThan(0);
  expect(tank.movers.every((m) => m.meals > 0)).toBe(true);
  expect(tank.matter()).toBe(total);
}, 20000);

it("keeps loose aligned schools moving smoothly inside the margins", () => {
  const tank = shallows(3);
  const groups = Array.from({ length: 4 }, (_, i) =>
    tank.movers.filter((m) => m.school === i),
  );
  let aligned = 0,
    speed = 0,
    meanSpan = 0,
    maxAcceleration = 0,
    n = 0;
  for (let i = 0; i < DAY; i++) {
    const vx = tank.movers.map((m) => m.vx);
    tank.step();
    for (const [k, m] of tank.movers.entries()) {
      if (m.x < W * 0.07 || m.x > W * 0.93) throw Error("At glass");
      if (m.school >= 0)
        maxAcceleration = Math.max(maxAcceleration, Math.abs(m.vx - vx[k]));
    }
    for (const g of groups) {
      const x = g.map((m) => m.x);
      meanSpan += (Math.max(...x) - Math.min(...x)) / W;
      aligned +=
        Math.abs(g.reduce((sum, m) => sum + Math.sign(m.vx), 0)) / g.length;
      speed +=
        (12 * g.reduce((sum, m) => sum + Math.abs(m.vx), 0)) / g.length / W;
      n++;
    }
  }
  expect(speed / n).toBeGreaterThan(0.035);
  expect(speed / n).toBeLessThan(0.075);
  expect(aligned / n).toBeGreaterThan(0.75);
  expect(meanSpan / n).toBeGreaterThan(0.09);
  expect(meanSpan / n).toBeLessThan(0.25);
  expect(maxAcceleration).toBeLessThanOrEqual(5);
});

it("a chase transfers a scale only from a silverside within reach", () => {
  const tank = shallows(1);
  const hunter = tank.movers.find((m) => m.kind === "hunter")!;
  let strikes = 0;
  for (let t = 0; t < DAY; t++) {
    const before = { x: hunter.x, y: hunter.y, z: hunter.z };
    tank.step();
    tank.check();
    if (hunter.lastMeal !== tank.t) continue;
    const p = hunter.lastFood!;
    expect(p.source).toBe("scale");
    expect(tank.movers.find((m) => m.id === p.id)?.kind).toBe("shoal");
    expect(
      Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z),
    ).toBeLessThanOrEqual(490);
    expect(p.amount).toBe(1);
    strikes++;
  }
  expect(strikes).toBeGreaterThan(0);
});
