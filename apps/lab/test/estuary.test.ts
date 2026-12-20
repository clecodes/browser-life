import { expect, it } from "vitest";
import { pool, type Estuary } from "../src/estuary/pool";
import { meadow } from "../src/estuary/meadow";
import { studies } from "../src/estuary/studies";
import { tank } from "../src/neritic/model";
import { DAY } from "../src/tidepool/water";

// Links are references, so compare identities without following cycles.
function snapshot(g: Estuary) {
  return {
    nodes: g.nodes.map(({ links, ...cell }) => ({
      ...cell,
      links: links.map((b) => b.id),
    })),
    dust: g.dust,
    reefs: g.reefs,
    field: g.field,
    births: g.births,
    deaths: g.deaths,
    spent: g.spent,
    light: g.light,
  };
}

function checkBonds(g: Estuary) {
  const alive = new Set(g.nodes);
  for (const a of alive) {
    const links = new Set(a.links);
    if (links.size !== a.links.length || links.has(a))
      throw Error(`Invalid bond at cell ${a.id}, tick ${g.t}`);
    for (const b of links)
      if (!alive.has(b) || !b.links.includes(a))
        throw Error(`Broken bond ${a.id} to ${b.id}, tick ${g.t}`);
  }
}

for (const { round, name, seed } of studies) {
  it(`${round} · ${name} replays identically with an observer and balances both ledgers`, () => {
    let births = 0,
      deaths = 0;
    const a = pool(round, seed, "live", (action, parent, tick, child) => {
      if (action === "death") deaths++;
      if (action !== "birth") return;
      births++;
      expect(child?.parent).toBe(parent.id);
      expect(child?.born).toBe(tick);
      expect(child?.root).toBe(parent.root);
      expect(child?.gen).toBe(parent.gen + 1);
    });
    const b = pool(round, seed);
    const count = a.nodes.length,
      mass = a.matter(),
      energy = a.energy();
    // Run Confluence through turnover. Keep later studies cheap as they accumulate.
    const end = round === 42 ? DAY * 2 : DAY;
    while (a.t < end) {
      a.step();
      a.check();
      checkBonds(a);
      b.step();
    }
    expect(snapshot(a)).toEqual(snapshot(b));
    expect(a.matter()).toBe(mass);
    expect(a.energy() + a.spent).toBe(energy + a.light);
    expect([a.births, a.deaths, a.nodes.length]).toEqual([
      births,
      deaths,
      count + births - deaths,
    ]);
    if (round === 42) {
      expect(births).toBeGreaterThan(0);
      expect(deaths).toBeGreaterThan(0);
    }
  });
}

it("43 · the drift switch starts after day four, from the same state", () => {
  const a = pool(43, 4301, "live");
  const b = pool(43, 4301, "off");
  while (a.t < DAY * 4) {
    a.step();
    b.step();
  }
  expect(snapshot(a)).toEqual(snapshot(b));
  a.step();
  b.step();
  a.check();
  b.check();
  expect(a.dust.map((p) => p.y)).not.toEqual(b.dust.map((p) => p.y));
});

it("41 · Turnover transfers plate serials intact, without duplicating them", () => {
  let built = 0;
  const transfers: number[][] = [];
  const g = tank(41, 4101, "live", {
    built(m) {
      expect(m.serials!.at(-1)).toBe(++built);
    },
    strip(parent, child, tick) {
      transfers.push([tick, parent.id, child.id, ...child.serials!]);
    },
  });
  while (g.t < 5762) {
    g.step();
    g.check();
    const seen = new Set<number>();
    for (const m of g.movers) {
      if (m.serials?.length !== m.lobes.length)
        throw Error(`Missing serial on swimmer ${m.id}, tick ${g.t}`);
      for (const id of m.serials) {
        if (!(id > 0 && id <= built) || seen.has(id))
          throw Error(`Invalid plate serial ${id} at tick ${g.t}`);
        seen.add(id);
      }
    }
  }
  // Published observation in docs/neritic/rounds/41.md.
  expect(transfers).toContainEqual([5762, 75, 80, 619, 721]);
});

it("46 · the reworked transport still matches the original lagged slice of the gyre", () => {
  const a = pool(46, 4701);
  const b = pool(47, 4701, "off");
  for (let i = 0; i < DAY; i++) {
    a.step();
    b.step();
  }
  expect(snapshot(a)).toEqual(snapshot(b));
});

it("45 · all skeletal tissue is booked until expiry", () => {
  const g = pool(45, 4501);
  let peak = 0;
  for (let i = 0; i < DAY * 4; i++) {
    g.step();
    g.check();
    peak = Math.max(peak, g.reefs.length);
    if (g.reefs.some((r) => r.age >= DAY * 2)) throw Error("Expired reef");
  }
  expect(peak).toBeGreaterThan(0);
  expect(
    g.dust.length +
      3 * g.reefs.length +
      g.nodes.reduce((s, a) => s + 3 + a.stock, 0),
  ).toBe(546);
});

it("49 · sealing only the link to 159 changes its survival on the registered challenge", () => {
  const trial = (sealed: boolean) => {
    let death = 0,
      received = 0;
    const g = pool(49, 4903, "live", (action, a, tick, b, amount) => {
      if (action === "death" && a.id === 159) death = tick;
      if (tick >= 5928 && action === "flux" && a.id === 178 && b?.id === 159)
        received += amount!;
    });
    while (g.t < 6888) {
      if (sealed && g.t === 5927) g.seal(178, 159);
      g.step();
      g.check();
    }
    return [death, received, g.nodes.find((n) => n.id === 159)?.fuel];
  };
  expect(trial(false)).toEqual([0, 104, 94]);
  expect(trial(true)).toEqual([6378, 0, undefined]);
});

it("a wall-clipped first contact uses last positions, not inferred displacements", () => {
  const moves: number[][] = [];
  const g = pool(59, 5901, "live", (action, a, t, b) => {
    if (action === "strip" && b) moves.push([a.id, b.id]);
  });
  while (g.t < 3840) g.step();
  const donor = g.nodes.find((a) => a.stock > 0)!;
  const receiver = g.nodes.find(
    (p) => p !== donor && !donor.links.includes(p) && p.stock < 5,
  )!;
  for (const a of g.nodes) a.x = Math.max(a.x, 500);
  // Last gap 133, new gap 127. Velocity -10 was clipped at x=58,
  // so estimating the prior gap by subtracting velocity would give 128.
  Object.assign(donor, {
    x: 58,
    prevX: 63,
    y: 900,
    prevY: 900,
    vx: -10,
    vy: 0,
    wx: 0,
    wy: 0,
  });
  Object.assign(receiver, {
    x: 185,
    prevX: 196,
    y: 900,
    prevY: 900,
    vx: -11,
    vy: 0,
    wx: 0,
    wy: 0,
  });
  g.step();
  g.check();
  expect(moves).toContainEqual([receiver.id, donor.id]);
});

it("61 · a blade retains one existing grain and can be grazed only once", () => {
  const bed = meadow();
  const [base, tip] = bed.stands[0].blades;
  const cell = pool(61, 6101).nodes[0];
  const grain = { id: 1, kind: 1, energy: 90, x: base.x, y: base.y };
  const next = { ...grain, id: 2, y: tip.y };
  bed.prepare(1, () => 0, true);
  bed.attach(grain, 1);
  bed.attach(next, 1);
  expect(base.grain).toBe(grain);
  expect(tip.grain).toBeUndefined();
  bed.prepare(2, () => 0, true);
  bed.attach(next, 2);
  expect(tip.grain).toBe(next);
  bed.check([grain, next]);
  expect(bed.graze(grain, cell, 3)).toBe(base);
  expect(bed.graze(grain, cell, 3)).toBeUndefined();
  expect(base.grain).toBeUndefined();
  expect(bed.bites).toHaveLength(1);
  bed.prepare(4, () => 0, false);
  expect(bed.bound.size).toBe(0);
  expect(tip.grain).toBeUndefined();
  expect(next.energy).toBe(90);
  expect([bed.recruited, bed.grazed, bed.released]).toEqual([2, 1, 1]);
  bed.check([next]);
});

it("61 · bare glass reproduces Sounding through the start of contests", () => {
  const glass = pool(61, 6101, "redraw");
  const sounding = pool(60, 6101);
  while (glass.t < DAY * 4 + 100) {
    glass.step();
    sounding.step();
  }
  expect(glass.bed).toBeUndefined();
  expect(snapshot(glass)).toEqual(snapshot(sounding));
}, 30000);

it("61 · matched crops diverge only after detachment with no new charge", () => {
  const fork = (releaseAfter: number) =>
    pool(61, 6101, "live", undefined, false, false, false, false, Infinity, {
      darkAfter: 240,
      releaseAfter,
    });
  const a = fork(Infinity),
    b = fork(240);
  const step = () => {
    for (const g of [a, b]) {
      g.step();
      g.check();
    }
  };
  while (a.t < 240) step();
  expect(snapshot(a)).toEqual(snapshot(b));
  expect(a.bed!.stands).toEqual(b.bed!.stands);
  const crop = a.bed!.bound.size;
  const light = a.light;
  expect(crop).toBeGreaterThan(0);
  while (a.t < 480) step();
  expect(a.bed!.bound.size).toBeGreaterThan(0);
  expect(b.bed!.bound.size).toBe(0);
  expect(b.bed!.released).toBe(crop);
  expect([a.light, b.light]).toEqual([light, light]);
});
