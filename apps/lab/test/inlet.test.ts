import { it, expect } from "vitest";
import { reflect } from "../src/neritic/fragments";
import { tank } from "../src/neritic/model";
it("keeps the missing prefix out of the edge guess", () => {
  const s = [-1, 2, 5];
  const all = [6, ...s];
  expect(reflect(s, all, "live")).toEqual([2, -1, 2, 5]);
  expect(reflect(s, all, "rotate")).toEqual([-1, 2, 5, 2]);
  expect(reflect(s, all, "master")).toEqual(all);
  expect(reflect(s, all, "redraw")).toEqual([2, 5, 2, -1]);
  expect(s).toEqual([-1, 2, 5]);
});
it("wounds only after the exact same internal failure in every reading", () => {
  let first: number[] = [];
  for (const mode of ["live", "clone", "off", "redraw"] as const) {
    let event: number[] = [];
    const g = tank(21, 2101, mode, {
      wound(p, m, t) {
        event = [p.id, m.id, t, m.mass, m.energy];
      },
    });
    while (!event.length && g.t < 11520) {
      g.step();
      g.check();
    }
    if (!first.length) first = event;
    expect(event).toEqual(first);
  }
  expect(first.length).toBe(5);
});
it("partitions actual plates and velocity at a loaded joint", () => {
  let n = 0;
  const g = tank(22, 2201, "live", {
    strip(m, c, t, plates, organs) {
      n++;
      expect(c.fabric).toEqual(plates);
      expect(c.lobes).toEqual(organs);
      expect(c.mass).toBe(4 * plates.length);
      expect([m.vx, m.vy, m.vz]).toEqual([c.vx, c.vy, c.vz]);
      expect(c.fatigue![0]).toBe(0);
      expect(m.lobes.length).toBeGreaterThan(0);
    },
  });
  while (g.t < 3600 && n < 10) {
    g.step();
    g.check();
  }
  expect(n).toBeGreaterThan(0);
});
it("keeps the active plate and the depleted source within one radius", () => {
  let hits = 0;
  const g = tank(23, 2301, "live", {
    meal(m) {
      const site = m.lastFood!.at!;
      const { x, y, z } = m.lastFood!;
      if (
        (site.x - x) ** 2 + (site.y - y) ** 2 + (site.z - z) ** 2 >=
        (308 - 8 * m.pigment) ** 2
      )
        throw Error("outside capture");
      hits++;
    },
  });
  while (g.t < 600) {
    g.step();
    g.check();
  }
  expect(hits).toBeGreaterThan(10);
});
it("grows and divides from paid segments alone in Imprint", () => {
  const g = tank(24, 2401);
  while (g.t < 1400) {
    g.step();
    g.check();
  }
  expect(g.births).toBeGreaterThan(0);
  expect(g.movers.some((m) => m.fabric!.some((n) => n !== 0))).toBe(true);
  for (const m of g.movers) {
    expect(m.word).toBeUndefined();
    expect(m.repeat).toBeUndefined();
    expect(m.fabric?.length).toBe(m.lobes.length);
  }
});
it("carries every loose unit through erosion and cuts", () => {
  for (const sealedCargo of [true, false]) {
    const g = tank(25, 2501, "live", { sealedCargo });
    for (let j = 0; j < 1400; j++) {
      g.step();
      g.check();
    }
    expect(g.stats.flux === 0).toBe(sealedCargo);
    expect(g.movers.every((m) => !!m.cargo)).toBe(true);
  }
}, 45000);
it("preserves the phase of the first released vane", () => {
  let parts = 0;
  const g = tank(26, 2601, "live", {
    strip(m, c) {
      if (c.phase !== (m.phase - 30 * m.lobes.length + 360) % 360)
        throw Error("lost phase");
      parts++;
    },
  });
  for (let j = 0; j < 2000; j++) {
    g.step();
    g.check();
  }
  expect(parts).toBeGreaterThan(0);
  expect(g.stats.work).toBeGreaterThan(0);
}, 45000);
it("matches the focal transplant and its sham before changing allocation", () => {
  const a = tank(29, 2901, "live"),
    b = tank(29, 2901, "off");
  for (let t = 1; t < 15360; t++) {
    a.step();
    b.step();
  }
  expect(a.movers).toEqual(b.movers);
  a.step();
  b.step();
  a.check();
  b.check();
  const focal = a.movers.find((m) => m.tag === 0);
  const sham = b.movers.find((m) => m.tag === 0);
  expect(a.matter()).toBe(b.matter());
  expect(a.energy()).toBe(b.energy());
  expect(focal?.id).toBe(sham?.id);
  expect(focal?.energy).toBe(sham?.energy);
  if (focal) {
    expect(focal.lobes.every((x) => x === 3)).toBe(true);
    expect(sham!.lobes.every((x) => x === 2)).toBe(true);
  }
}, 600000);
