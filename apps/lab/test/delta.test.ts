import { describe, it, expect } from "vitest";
import { distance } from "../src/neritic/braid";
import { tank, type Body } from "../src/neritic/model";
import { DAY } from "../src/tidepool/water";

import { spanLoads } from "../src/neritic/strain";
describe("Neritic IV", () => {
  it("preserves integer total before hardening under any load rotation", () => {
    for (let n = 2; n <= 6; n++)
      for (let force = 0; force < 150; force++)
        for (let shift = 0; shift < n; shift++)
          expect(spanLoads(n, force, shift).reduce((a, b) => a + b, 0)).toBe(
            force,
          );
  });
  it("uses only the two surviving positions, including a one-plate fallback", () => {
    const m = { lobes: [1, 2], fabric: [0, 3] } as Body;
    expect(distance(m, 31, "live", 4 * DAY, 12)).toBe(1);
    expect(distance(m, 31, "live", 4 * DAY + 1, 12)).toBe(2);
    expect(distance(m, 32, "clone", 4 * DAY + 1, 12)).toBe(1);
    m.lobes.pop();
    expect(distance(m, 32, "live", 4 * DAY + 1, 12)).toBe(1);
  });
  it("shares the actual pre-fork state and closes both ledgers", () => {
    const tanks = [tank(31, 3178, "live"), tank(32, 3178, "clone")];
    for (const g of tanks)
      for (let t = 0; t < 4 * DAY; t++) {
        g.step();
        g.check();
      }
    const [a, b] = tanks;
    expect(a.movers).toEqual(b.movers);
    expect(a.snow).toEqual(b.snow);
    expect(a.fixed).toEqual(b.fixed);
  }, 60000);
});

import { garden, type Grain } from "../src/neritic/braid";
import { water } from "../src/tidepool/water";
it("shuffles the same set of bloom lifts within age and depth", () => {
  const f = water();
  f.light.fill(512);
  const make = () =>
    Array.from({ length: 11 }, (_, id): Grain => ({
      id,
      x: 760,
      y: 512,
      z: 400,
      born: 4,
      density: id * 2200,
      source: "bloom",
      settled: -1,
    }));
  const a = make(),
    b = make();
  garden(a, f, "live", 20, 8);
  garden(b, f, "redraw", 20, 8);
  expect(a.map((x) => x.drift)).not.toEqual(b.map((x) => x.drift));
  expect(a.map((x) => x.drift).sort()).toEqual(b.map((x) => x.drift).sort());
});

import { trim } from "../src/neritic/braid";
it("puts a loaded tail down and balances mirrored stores", () => {
  expect(trim([0, 2, 4])).toBe(-24);
  expect(trim([4, 2, 0])).toBe(24);
  expect(Math.abs(trim([2, 2]))).toBe(0);
  expect(trim([0, 0, 0, 0, 0, 24])).toBe(-60);
});

import { planting } from "../src/neritic/strangers";
it("changes only which one of each six copies receives the rare setting", () => {
  for (let seed = 3801; seed <= 3804; seed++) {
    const a = planting(seed, "live"),
      b = planting(seed + 10, "live");
    expect(a.environment).toBe(b.environment);
    expect(a.founders.map((x) => x.id)).toEqual(b.founders.map((x) => x.id));
    expect(
      new Set(a.founders.filter((x) => x.gain).map((x) => x.id)).size,
    ).toBe(6);
    for (let i = 0; i < 36; i++)
      expect(a.founders[i].gain + b.founders[i].gain).toBeLessThanOrEqual(2);
  }
});

import { wake, yaw } from "../src/neritic/wake";
it("applies the wake once with no net component and cancels unresolved strokes", () => {
  const w = wake("live"),
    f = water();
  w.pulse(4, 4, 90, 30, 5);
  w.apply(f);
  expect(w.delivered).toBe(0);
  w.pulse(4, 3, 90, 30, 5);
  w.apply(f);
  expect(yaw(f, 4, 3, 0)).toBe(5);
  for (const a of w.last) expect(a.reduce((x, y) => x + y, 0)).toBe(0);
  const value = w.delivered;
  w.apply(f);
  expect(w.delivered).toBe(value);
});

it("preserves paired starting environments and applies turbidity on the announced days", () => {
  const dark = tank(40, 4001, "live"),
    clear = tank(40, 4011, "live");
  for (const g of [dark, clear]) for (let i = 0; i < 18 * DAY; i++) g.step();
  expect(dark.movers).toEqual(clear.movers);
  expect(dark.field.light).toEqual(clear.field.light);
  dark.step();
  clear.step();
  expect(dark.sky().sun).toBe(clear.sky().sun >> 2);
  expect(dark.field.light).toEqual(clear.field.light.map((x) => x >> 2));
}, 180000);

it("keeps fragment and assembly observers passive without a reading intervention", () => {
  let seen = 0;
  const original = tank(40, 4004);
  const probe = tank(40, 4004, "live", {
    frozenReading: () => undefined,
    built(m, t) {
      if (t) seen++;
      expect(m.lobes.length).toBe(m.fabric!.length);
    },
  });
  for (let i = 0; i < DAY; i++) {
    original.step();
    probe.step();
    probe.check();
  }
  expect(seen).toBeGreaterThan(0);
  expect(probe.movers).toEqual(original.movers);
  expect(probe.spent).toBe(original.spent);
});
