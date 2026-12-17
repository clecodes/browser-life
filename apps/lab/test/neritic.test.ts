import { it, expect } from "vitest";
import { tank, genes } from "../src/neritic/model";
import { worlds } from "../src/neritic/catalogue";

for (const [i, w] of worlds.entries())
  it(w.name + " repeats with balanced fluxes and live parentage", () => {
    let changed = 0;
    const a = tank(i + 1, 1, "live", {
      birth(p, m) {
        expect(m.family).toBe(p.family);
        expect(m.parent).toBe(p.id);
        expect(m.gen).toBe(p.gen + 1);
        if (JSON.stringify(genes(m)) !== JSON.stringify(genes(p))) changed++;
      },
    });
    const b = tank(i + 1, 1);
    const initial = a.matter();
    for (let t = 0; t < 2880; t++) {
      a.step();
      a.check();
      b.step();
    }
    expect(a.movers).toEqual(b.movers);
    expect(a.snow).toEqual(b.snow);
    expect(a.matter()).toBe(initial);
    expect(a.movers.length).toBe(36 + a.births - a.deaths);
    if (!i) expect(changed).toBeGreaterThan(0);
  });
it("freezing edits before fracture preserves the complete template", () => {
  const g = tank(13, 3, "clone");
  const start = genes(g.movers[0]);
  for (let t = 0; t < 1920; t++) g.step();
  for (const m of g.movers) expect(genes(m)).toEqual(start);
});

it("removes each new route when disconnected", () => {
  for (const r of [3, 6, 7, 8, 9, 10]) {
    const g = tank(r, r * 100 + 1, "off");
    for (let i = 0; i < 1200; i++) {
      g.step();
      g.check();
    }
    if (r === 3) expect(g.stats.solar).toBe(0);
    if (r === 6) expect(g.stats.tailOnly).toBe(0);
    if (r === 7) expect(g.stats.grazeCost).toBe(0);
    if (r === 8) expect(g.stats.lodged).toBe(0);
    if (r === 9) expect(g.network.record.joined).toBe(0);
    if (r === 10) expect(g.stats.verticalImpulse).toBe(0);
  }
});
it("recycles deposits and records grazing without requiring Sweep or Tandem", () => {
  const g = tank(10, 1001);
  for (let t = 0; t < 3600; t++) {
    g.step();
    g.check();
  }
  expect(g.stats.grazeCost).toBeGreaterThan(0);
  expect(g.stats.eroded).toBeGreaterThan(0);
  expect(g.stats.lodged - g.stats.eroded).toBe(g.lace.flat().length);
  expect(g.network.links).toHaveLength(0);
  expect(g.stats.tailOnly).toEqual(0);
});
it("sealing a spring stops energy transport while preserving the contacts before the first flux", () => {
  const a = tank(9, 901);
  const b = tank(9, 901, "live", { sealed: true });
  while (!a.network.record.through && a.t < 960) {
    a.step();
    b.step();
    a.check();
    b.check();
  }
  expect(a.network.record.through).toBeGreaterThan(0);
  expect(b.network.record.through).toBe(0);
  expect(a.network.links.map((p) => [p.a.id, p.b.id])).toEqual(
    b.network.links.map((p) => [p.a.id, p.b.id]),
  );
});

it("settles nutrients locally, advects them without loss and restores the mixed pool", () => {
  const g = tank(11, 1101),
    mixed = tank(11, 1101, "off"),
    old = tank(10, 1101);
  const still = tank(11, 1101, "live", { stillBed: true });
  for (let t = 0; t < 1600; t++) {
    g.step();
    g.check();
    still.step();
    still.check();
    mixed.step();
    old.step();
  }
  expect(mixed.movers).toEqual(old.movers);
  expect(g.soil!.moved).toBeGreaterThan(0);
  expect(still.soil!.moved).toBe(0);
  expect(g.stats.blockedRoots).toBeGreaterThan(0);
});
it("does not duplicate lofted material on capture, activation or settlement", () => {
  const a = tank(12, 1201);
  for (let i = 0; i < 1440; i++) {
    a.step();
    a.check();
  }
  expect(a.stats.activated).toBeGreaterThan(0);
  expect(a.stats.launches).toBe(
    a.stats.loftSettled +
      a.stats.loftEaten +
      a.snow.filter((p) => p.loft).length,
  );
});

it("duplicates, edits and deletes without rewriting its parent's word", async () => {
  const { alter, angles } = await import("../src/neritic/model");
  const g = tank(13, 1301);
  const first = g.movers[0];
  const w = genes(first).word!;
  alter(w, 0);
  expect(w).toHaveLength(4);
  alter(w, 2);
  alter(w, 12);
  expect(w).toEqual([1, 0, 0]);
  expect(first.word).toEqual([0, 0, 0]);
  first.word = [2, 2, 0];
  expect(angles(first)).toEqual([64, 96]);
});

it("measures equal-length alternatives from the same individual", async () => {
  const { terminal } = await import("../src/neritic/model");
  const g = tank(14, 1401);
  const m = g.movers[0];
  m.heading = 0;
  m.word = [1, 0, 0];
  const q = terminal(m),
    j = terminal(m, -1),
    flat = terminal(m, 0);
  expect(q.x).toEqual(j.x);
  expect(q.y + j.y).toEqual(2 * m.y);
  expect(flat.y).toEqual(m.y);
  expect(flat.x).toBeLessThan(j.x);
});

it("welded chains cannot use threshold budding and cuts respect assembled tissue", () => {
  const sealed = tank(15, 1501, "live", { weld: true });
  const g = tank(15, 1501, "clone", {
    birth(p, c) {
      expect(c.mass).toEqual(4 * c.word!.length);
      expect(genes(c)).toEqual({ ...genes(p), word: c.word });
      expect(c.mass).toBeGreaterThanOrEqual(8);
      expect(c.word).toEqual(
        p.word!.slice(p.lobes.length, p.lobes.length + c.mass / 4),
      );
    },
  });
  for (let i = 0; i < 2400; i++) {
    g.step();
    sealed.step();
    g.check();
    sealed.check();
  }
  expect(g.stats.below).toBeGreaterThan(0);
  expect(g.births + g.stats.failed).toEqual(g.stats.breaks);
  expect(sealed.births).toBe(0);
});
it("lets paid reinforcement change failure placement and compares its cost without strength", () => {
  for (const shamResin of [true, false]) {
    const g = tank(16, 1601, "live", { shamResin });
    let stiff = 0;
    for (let t = 0; t < 1250; t++) {
      g.step();
      g.check();
      for (const m of g.movers) if (m.resin?.some((x) => x & 2)) stiff++;
    }
    expect(stiff > 0).toBe(!shamResin);
    expect(g.stats.spentResin).toBeGreaterThan(0);
  }
});
it("reads turns with the same phase on growth and break, including straight padding", async () => {
  const { angles, instruction } = await import("../src/neritic/model");
  const m = tank(17, 5).movers[0];
  m.word = [1, -1];
  m.lobes = [1, 0, 1, 0, 0];
  expect(angles(m)).toEqual([32, 0, 32, 0, 32]);
  expect([1, 2, 3, 4].map((i) => instruction(m, i))).toEqual([-1, 1, -1, 1]);
  m.repeat = "pad";
  expect(angles(m)).toEqual([32, 0, 0, 0, 0]);
});
it("starts with zero response and lets the same reserve create either sign of lift", () => {
  const g = tank(18, 1801);
  g.step();
  expect(g.movers.every((m) => m.lift === 0)).toBe(true);
  const [a, b] = g.movers;
  a.b = 4;
  b.b = -4;
  const x = a.energy,
    y = b.energy;
  g.step();
  expect(a.lift).toBe(Math.round((700 - x) / 80));
  expect(b.lift).toBe(Math.round((y - 700) / 80));
  g.check();
});
it("swaps only ballast at fixed positions and gives sham labels identical trajectories", () => {
  const a = tank(19, 1901);
  const b = tank(19, 1901, "off");
  const c = tank(19, 1901, "live", { shamSwap: true });
  const d = tank(19, 1901, "off", { shamSwap: true });
  for (const [i, m] of a.movers.entries()) {
    expect(m.energy).toBe(700);
    expect(m.b > 0).toBe(i % 2 === 0);
    expect(b.movers[i].b).toBe(a.movers[i ^ 1].b);
    expect({ ...m, b: 0 }).toEqual({ ...b.movers[i], b: 0 });
  }
  for (let i = 0; i < 960; i++) {
    c.step();
    d.step();
    c.check();
    d.check();
  }
  expect(c.movers).toEqual(d.movers);
});
it("keeps joint mechanics and turn edits separate and permutes only composition", async () => {
  const { turn, switchJoint, alter, angles } =
    await import("../src/neritic/model");
  const m = tank(20, 5).movers[0];
  m.word = [6, 4];
  expect(angles(m)).toEqual([32, 0]);
  for (let r = 0; r < 256; r++) {
    const a = [7, 0, 6, 0, -1, 3],
      b = [...a],
      old = a.map(turn);
    switchJoint(a, r);
    switchJoint(b, r, true);
    expect(a.map(turn)).toEqual(old);
    expect(b.map(turn)).toEqual(old);
    expect(a.filter((x) => x > 2).length).toBe(b.filter((x) => x > 2).length);
    alter(b, r);
    expect(b.every((x) => turn(x) >= -2 && turn(x) <= 2)).toBe(true);
  }
});
it("limits inflation to available reserve and bills only expansion", () => {
  const g = tank(20, 4);
  const m = g.movers[0];
  m.b = -8;
  g.step();
  g.check();
  expect(m.lift).toBe(8);
  expect(g.stats.expansion).toBe(16);
  g.step();
  g.check();
  expect(g.stats.expansion).toBe(16);
});
