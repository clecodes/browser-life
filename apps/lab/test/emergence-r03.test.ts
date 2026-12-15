import { expect, it, vi } from "vitest";
import {
  ARMS,
  FOUNDER,
  PARTICLE,
  RANGE,
  SLIP,
  feeding,
  fits,
  gape,
  need,
  width,
  world,
  type Body,
} from "../src/emergence/r03/model";
import { H, L, W, key } from "../src/tidepool/water";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

it("keeps matter and energy exactly balanced on every tick in every arm, with no lime anywhere", () => {
  for (const arm of ARMS) {
    const tank = world(7, { arm });
    const total = tank.matter();
    for (let i = 0; i < 1000; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.matter()).toBe(total);
    expect(tank.lime()).toBe(0);
    expect(tank.grit.length).toBe(0);
    expect(tank.bodies.every((m) => m.bone === 0 && m.frame === 0)).toBe(true);
    expect(tank.bodies.length).toBeGreaterThan(0);
  }
}, 300_000);

it("holds the same matter in every arm and starts from identical founders", () => {
  const totals = ARMS.map((arm) => world(3, { arm }).matter());
  expect(new Set(totals).size).toBe(1);
  for (const arm of ARMS) {
    const tank = world(3, { arm });
    expect(tank.state.slip).toBe(SLIP[arm]);
    expect(tank.state.prey).toBe(arm !== "no-prey");
    expect(tank.state.mutate).toBe(arm !== "clone");
    expect(tank.bodies.length).toBe(160);
    for (const m of tank.bodies) {
      expect([m.frame, m.adult, m.pace, m.mark, m.mouth]).toEqual([0, 16, 4, 32, 11]);
      expect([m.oil, m.bone]).toEqual([10, 0]);
    }
  }
});

it("decides by one test what a mouth can take", () => {
  // It fits, and is not so small that it slips out.
  expect(fits(32, 16, 2)).toBe(true);
  expect(fits(33, 16, 2)).toBe(false);
  expect(fits(33, 16, 0)).toBe(true);
  expect(fits(48, 16, 3)).toBe(true);
  expect(fits(49, 16, 3)).toBe(false);
  expect(fits(15, 16, 0)).toBe(false);
  expect(fits(15, 16, 2)).toBe(false);
  expect(fits(40, 40, 2)).toBe(true);
  expect(fits(40, 41, 2)).toBe(false);
  // A particle is as wide as one unit of oil.
  expect(width(1)).toBe(PARTICLE);
  expect(width(8)).toBe(32);
  expect(width(27)).toBe(48);
  expect(gape(27, 12)).toBe(36);
  expect(gape(27, 1)).toBe(3);
  // A founder can take a particle at every size it lives at, in every arm.
  for (const arm of ARMS)
    for (let oil = need(FOUNDER.adult); oil < FOUNDER.adult; oil++)
      expect(fits(gape(oil, FOUNDER.mouth), PARTICLE, SLIP[arm])).toBe(true);
  expect(feeding(FOUNDER)).toBeLessThanOrEqual(32);
  // A mouth past 40 at full size cannot hold a particle from birth on.
  const big = { ...FOUNDER, adult: 60, mouth: 12 };
  expect(feeding(big)).toBeGreaterThan(40);
  for (let oil = big.adult >> 1; oil < big.adult; oil++)
    expect(fits(gape(oil, big.mouth), PARTICLE, 2)).toBe(false);
});

// Where the bodies are and what they hold, with no seed, stream or arm in it.
const places = (w: ReturnType<typeof world>) => w.bodies.map((m) => [m.id, m.x, m.y, m.z, m.oil].join()).join(";");

it("replays exactly and differs by seed", () => {
  const a = world(5),
    b = world(5),
    c = world(6);
  for (let i = 0; i < 1200; i++) {
    a.step();
    b.step();
    c.step();
  }
  expect(a.hash()).toBe(b.hash());
  expect(a.hash()).not.toBe(c.hash());
  // The seed is in the hash. What happened in the water differs too.
  expect(places(a)).toBe(places(b));
  expect(places(a)).not.toBe(places(c));
});

it("hashes every field of the state", () => {
  const tank = world(2);
  for (let i = 0; i < 900; i++) tank.step();
  const S = tank.state;
  expect(S.bodies.length * S.motes.length).toBeGreaterThan(0);
  const base = tank.hash();
  const bump = (o: object, name: string) => {
    const r = o as Record<string, number>;
    r[name]++;
    expect(tank.hash(), name).not.toBe(base);
    r[name]--;
  };
  for (const name of ["stream", "t", "serial", "sediment", "growth", "burns", "lost", "culled", "births", "deaths", "slip"])
    bump(S, name);
  const numbers = Object.entries(S.bodies[3]).filter(([, v]) => typeof v === "number");
  expect(numbers.map(([k]) => k)).toContain("mouth");
  for (const [name] of numbers) bump(S.bodies[3], name);
  bump(S.bodies[3].ate, "2");
  for (const name of ["id", "born", "settled", "x", "y", "z"]) bump(S.motes[5], name);
  for (const name of ["id", "x", "y", "z", "height", "capacity", "mass"]) bump(S.sites[4], name);
  S.motes[5].gone = true;
  expect(tank.hash()).not.toBe(base);
  S.motes[5].gone = false;
  S.arm = "slip-3";
  expect(tank.hash()).not.toBe(base);
  S.arm = "gape";
  expect(tank.hash()).toBe(base);
  bump(S.field.heat, "100");
  for (const name of ["mutate", "prey"] as const) {
    S[name] = !S[name];
    expect(tank.hash(), name).not.toBe(base);
    S[name] = !S[name];
  }
  S.motes[5].kind = S.motes[5].kind === "ash" ? "bloom" : "ash";
  expect(tank.hash()).not.toBe(base);
});

it("forks at any moment into a copy equal to its parent field by field, tick for tick", () => {
  // The water has a memory. A fork must not move it on.
  for (const at of [1, 200, 777, 1900]) {
    const tank = world(6);
    for (let i = 0; i < at; i++) tank.step();
    const same = tank.fork();
    expect(same.hash()).toBe(tank.hash());
    expect(same.state).toEqual(tank.state);
    for (let i = 0; i < 300; i++) {
      tank.step();
      same.step();
      expect(same.hash(), "forked at " + at + ", tick " + i).toBe(tank.hash());
      // Field by field, not only by hash.
      expect(same.state, "forked at " + at + ", tick " + i).toEqual(tank.state);
    }
    same.check();
  }
}, 300_000);

it("pins the trajectory of the completed world", () => {
  const tank = world(1);
  for (let i = 0; i < 2000; i++) tank.step();
  expect(tank.hash()).toBe("0a97e01e");
});

it("forks elsewhere with a salt, and does not disturb its parent", () => {
  const tank = world(4);
  for (let i = 0; i < 2500; i++) tank.step();
  const same = tank.fork(),
    other = tank.fork(1),
    again = tank.fork(1),
    third = tank.fork(2),
    still = tank.fork(1, { mutate: false });
  expect(still.state.mutate).toBe(false);
  let apart = -1;
  for (let i = 0; i < 600; i++) {
    for (const w of [tank, same, other, again, third]) w.step();
    expect(same.hash()).toBe(tank.hash());
    expect(again.hash()).toBe(other.hash());
    // Apart in the water itself, not only in the stream's name.
    if (apart < 0 && places(other) !== places(tank)) apart = i;
  }
  for (const w of [same, other, third]) w.check();
  expect(apart).toBeGreaterThanOrEqual(0);
  expect(apart).toBeLessThan(60);
  expect(third.hash()).not.toBe(other.hash());
  // The salt changes what happens in the water, not just a label.
  expect(places(same)).toBe(places(tank));
  expect(places(other)).not.toBe(places(tank));
  expect(places(third)).not.toBe(places(other));
  const lone = world(4);
  for (let i = 0; i < 3100; i++) lone.step();
  expect(lone.hash()).toBe(tank.hash());
});

it("divides at adult size, halves the oil with the odd unit to the parent, and hands on a genome one step away at most", () => {
  let births = 0,
    changed = 0;
  const tank = world(1, {
    probe: {
      birth(p: Body, c: Body) {
        expect(p.oil + c.oil).toBeGreaterThanOrEqual(p.adult);
        expect(p.oil - c.oil === 0 || p.oil - c.oil === 1).toBe(true);
        expect([c.bone, c.frame]).toEqual([0, 0]);
        for (const name of ["adult", "pace", "mark", "mouth"] as const) {
          const d = Math.abs(c[name] - p[name]);
          expect(d === 0 || d === RANGE[name][2]).toBe(true);
          expect(c[name]).toBeGreaterThanOrEqual(RANGE[name][0]);
          expect(c[name]).toBeLessThanOrEqual(RANGE[name][1]);
          if (d) changed++;
        }
        births++;
      },
    },
  });
  for (let i = 0; i < 12000; i++) tank.step();
  tank.check();
  expect(births).toBeGreaterThan(100);
  expect(changed).toBeGreaterThan(10);
}, 300_000);

it("takes only what fits and does not slip, swallows a body whole, and counts it once", () => {
  for (const arm of ["gape", "no-slip"] as const) {
    const seen = { particle: 0, flesh: 0, wide: 0 };
    const eaten = new Map<number, number>();
    const died = new Map<number, string>();
    let tank = world(1);
    tank = world(2, {
      arm,
      // Wide-mouthed large founders among the usual ones, so bodies are prey
      // from the first day.
      founders: [
        { genome: FOUNDER, count: 100 },
        { genome: { ...FOUNDER, adult: 60, mouth: 12 }, count: 20 },
      ],
      probe: {
        bite(b, kind, _at, amount, victim) {
          const g = gape(b.oil, b.mouth);
          expect(b.rest - tank.t).toBe(10 * amount);
          expect(b.oil).toBeLessThan(b.adult);
          if (kind === "flesh") {
            expect(victim).toBeDefined();
            expect(victim).not.toBe(b);
            // Whole, and already emptied: nothing is left to release.
            expect([victim!.oil, victim!.dead]).toEqual([0, 2]);
            expect(amount).toBeGreaterThan(0);
            expect(fits(g, width(amount), SLIP[arm])).toBe(true);
            expect(eaten.has(victim!.id)).toBe(false);
            eaten.set(victim!.id, amount);
            seen.flesh++;
          } else {
            expect(["bloom", "scrap"]).toContain(kind);
            expect(amount).toBe(1);
            expect(fits(g, PARTICLE, SLIP[arm])).toBe(true);
            if (g > 32) seen.wide++;
            seen.particle++;
          }
        },
        death(b, cause) {
          expect(died.has(b.id)).toBe(false);
          died.set(b.id, cause);
          if (cause === "eaten") expect(b.oil).toBe(0);
          expect(eaten.has(b.id)).toBe(cause === "eaten");
        },
      },
    });
    const total = tank.matter();
    for (let i = 0; i < 6000; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.matter()).toBe(total);
    expect(seen.particle).toBeGreaterThan(100);
    expect(seen.flesh).toBeGreaterThan(20);
    // Every swallowed body died exactly once, as eaten.
    for (const id of eaten.keys()) expect(died.get(id)).toBe("eaten");
    // Only without the lower bound does a wide mouth hold a particle.
    expect(seen.wide > 0).toBe(arm === "no-slip");
  }
}, 300_000);

it("never makes a body food where bodies are not prey, and never varies a clone", () => {
  // Wide-mouthed large founders among small ones: bodies fit mouths from the
  // first day. With prey they are swallowed, without they never are.
  const founders = [
    { genome: FOUNDER, count: 100 },
    { genome: { ...FOUNDER, adult: 60, mouth: 12 }, count: 20 },
  ];
  const flesh = { "gape": 0, "no-prey": 0 };
  for (const arm of ["gape", "no-prey"] as const) {
    const tank = world(3, { arm, founders, probe: { bite: (_b, kind) => void (flesh[arm] += +(kind === "flesh")) } });
    for (let i = 0; i < 3000; i++) tank.step();
    tank.check();
  }
  expect(flesh.gape).toBeGreaterThan(20);
  expect(flesh["no-prey"]).toBe(0);
  let births = 0;
  const clone = world(3, {
    arm: "clone",
    probe: {
      birth(p, c) {
        births++;
        expect([c.frame, c.adult, c.pace, c.mark, c.mouth]).toEqual([p.frame, p.adult, p.pace, p.mark, p.mouth]);
      },
    },
  });
  for (let i = 0; i < 6000; i++) clone.step();
  expect(births).toBeGreaterThan(100);
  expect(clone.bodies.length).toBeGreaterThan(0);
  for (const m of clone.bodies)
    expect([m.frame, m.adult, m.pace, m.mark, m.mouth]).toEqual([0, 16, 4, 32, 11]);
}, 300_000);

it("lets a body die where it is in a fork, releasing all its oil there and losing nothing", () => {
  const tank = world(1);
  for (let i = 0; i < 5000; i++) tank.step();
  const deaths: [number, string][] = [];
  const fork = tank.fork(3, { probe: { death: (b, cause) => void deaths.push([b.id, cause]) } });
  const chosen = fork.bodies.filter((_, i) => i % 3 === 0);
  const ids = new Set(chosen.map((m) => m.id));
  const oil = chosen.reduce((s, m) => s + m.oil, 0);
  expect(chosen.length).toBeGreaterThan(20);
  const total = fork.matter(),
    before = fork.deaths;
  const where = new Map(chosen.map((m) => [m.id, [m.x, m.y, m.z]]));
  for (const m of chosen) m.dead = 1;
  const born = fork.state.serial;
  fork.step();
  fork.check();
  expect(fork.matter()).toBe(total);
  expect(fork.bodies.some((m) => ids.has(m.id))).toBe(false);
  // Each died once, as starved, and nothing ate it on the way.
  const mine = deaths.filter(([id]) => ids.has(id));
  expect(mine.length).toBe(chosen.length);
  expect(mine.every(([, cause]) => cause === "starved")).toBe(true);
  expect(fork.deaths - before).toBe(deaths.length);
  // Every unit of each body's oil is a scrap at the very place the world's
  // own rule puts it: within 32 of where the body was.
  const fresh = new Map<string, number>();
  for (const p of fork.motes) if (p.kind === "scrap" && p.id > born) fresh.set([p.x, p.y, p.z].join(), (fresh.get([p.x, p.y, p.z].join()) ?? 0) + 1);
  const clip = (v: number, hi: number) => Math.min(hi - 1, Math.max(0, v));
  let found = 0;
  for (const m of chosen) {
    const [x, y, z] = where.get(m.id)!;
    for (let j = 0; j < m.oil; j++) {
      const r = key(fork.state.stream ^ 0x4f, fork.t, m.id * 64 + j);
      const at = [clip(x + (r & 63) - 32, W), clip(y + ((r >>> 6) & 63) - 32, H), clip(z + ((r >>> 12) & 63) - 32, L)].join();
      const n = fresh.get(at) ?? 0;
      expect(n, "a scrap of body " + m.id).toBeGreaterThan(0);
      fresh.set(at, n - 1);
      found++;
    }
  }
  expect(found).toBe(oil);
  // The parent is untouched.
  const lone = world(1);
  for (let i = 0; i < 5000; i++) lone.step();
  expect(lone.hash()).toBe(tank.hash());
}, 300_000);

it("marks lines, and a tag travels only from parent to child", () => {
  const tank = world(1);
  for (let i = 0; i < 5000; i++) tank.step();
  const fork = tank.fork(3);
  // Lives are short here: most bodies are swallowed within two days. Half
  // the tank is marked so that the line is still there to be checked.
  const marked = new Set(fork.bodies.filter((_, i) => i % 2 === 0).map((m) => m.id));
  fork.mark(marked, 1);
  const since = fork.t;
  for (let i = 0; i < 4000; i++) fork.step();
  fork.check();
  const line = fork.bodies.filter((m) => m.tag === 1);
  expect(line.length).toBeGreaterThan(0);
  expect(line.some((m) => !marked.has(m.id))).toBe(true);
  expect(fork.bodies.some((m) => m.tag === 0)).toBe(true);
  const byId = new Map(fork.bodies.map((m) => [m.id, m]));
  // Only links whose parent is still alive can be checked. There must be some.
  let links = 0;
  for (const m of fork.bodies) {
    if (m.born <= since || !byId.has(m.parent)) continue;
    expect(m.tag).toBe(byId.get(m.parent)!.tag);
    links++;
  }
  expect(links).toBeGreaterThan(10);
  for (const m of line) expect(marked.has(m.id) || m.born > since).toBe(true);
}, 300_000);
