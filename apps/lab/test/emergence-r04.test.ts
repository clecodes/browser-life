import { expect, it, vi } from "vitest";
import {
  ARMS,
  FOUNDER,
  PARTICLE,
  RANGE,
  STEERING,
  WEIGHTS,
  feeding,
  fits,
  gape,
  stride,
  width,
  world,
  type Body,
  type Genome,
} from "../src/emergence/r04/model";
import { world as gapeWorld } from "../src/emergence/r03/model";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const run = (tank: { step(): void }, ticks: number) => {
  for (let i = 0; i < ticks; i++) tank.step();
};
// Where every body is and what it holds, without the weights it carries.
const places = (tank: { bodies: Body[] }) => tank.bodies.map((m) => [m.id, m.x, m.y, m.z, m.oil, m.adult, m.mouth].join());

it("keeps matter and energy exactly balanced on every tick in every arm", () => {
  for (const arm of ARMS) {
    const tank = world(7, { arm });
    const total = tank.matter();
    for (let i = 0; i < 1000; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.matter()).toBe(total);
    expect(tank.bodies.length).toBeGreaterThan(0);
  }
}, 300_000);

it("holds the same matter in every arm and starts from identical founders", () => {
  expect(new Set(ARMS.map((arm) => world(3, { arm }).matter())).size).toBe(1);
  for (const arm of ARMS) {
    const S = world(3, { arm }).state;
    expect(S.steering).toBe(STEERING[arm]);
    expect(S.sized).toBe(arm !== "plain");
    expect(S.prey).toBe(arm !== "no-prey");
    expect(S.pellets).toBe(arm === "remains");
    expect(S.scramble).toBe(arm === "scramble");
    expect([S.mutate, S.deaf]).toEqual([true, 0]);
    expect(S.bodies.length).toBe(160);
    for (const m of S.bodies) {
      expect([m.adult, m.pace, m.mark, m.mouth, m.food, m.small, m.large, m.up, m.roam]).toEqual([16, 4, 32, 11, 6, 0, 0, 0, 4]);
      expect(m.oil).toBe(10);
    }
  }
});

it("is round 3's world, body for body, where it keeps round 3's steering rule", () => {
  const old = gapeWorld(1, { arm: "gape" }),
    now = world(1, { arm: "gape" });
  for (let t = 0; t < 2000; t++) {
    old.step();
    now.step();
    if (t % 50 && t !== 1999) continue;
    expect(now.motes.length, "tick " + t).toBe(old.motes.length);
    expect(now.motes.map((p) => [p.id, p.kind, p.x, p.y, p.z, p.born, p.settled].join())).toEqual(old.motes.map((p) => [p.id, p.kind, p.x, p.y, p.z, p.born, p.settled].join()));
    const of = (m: { id: number; parent: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; oil: number; adult: number; pace: number; mark: number; mouth: number; heading: number; rest: number }) =>
      [m.id, m.parent, m.x, m.y, m.z, m.vx, m.vy, m.vz, m.oil, m.adult, m.pace, m.mark, m.mouth, m.heading, m.rest].join();
    expect(now.bodies.map(of), "tick " + t).toEqual(old.bodies.map(of));
    expect([now.sediment, now.growth, now.burns, now.births, now.deaths]).toEqual([old.sediment, old.growth, old.burns, old.births, old.deaths]);
  }
  expect(now.births).toBeGreaterThan(100);
}, 300_000);

it("replays exactly and differs by seed and by arm", () => {
  const end = (seed: number, arm: (typeof ARMS)[number]) => {
    const tank = world(seed, { arm });
    run(tank, 800);
    return tank.hash();
  };
  for (const arm of ARMS) expect(end(4, arm), arm).toBe(end(4, arm));
  expect(end(4, "veer")).not.toBe(end(5, "veer"));
  expect(new Set(ARMS.map((arm) => end(4, arm))).size).toBe(ARMS.length);
}, 300_000);

it("hashes every field of the state", () => {
  const tank = world(2, { arm: "remains" });
  run(tank, 900);
  const S = tank.state;
  expect(S.bodies.length * S.motes.length).toBeGreaterThan(0);
  const base = tank.hash();
  const bump = (o: object, name: string) => {
    const r = o as Record<string, number>;
    r[name]++;
    expect(tank.hash(), name).not.toBe(base);
    r[name]--;
  };
  for (const name of ["stream", "t", "serial", "sediment", "growth", "burns", "lost", "births", "deaths", "deaf"]) bump(S, name);
  const numbers = Object.entries(S.bodies[3]).filter(([, v]) => typeof v === "number");
  for (const name of [...WEIGHTS, "work", "mouth", "tag"]) expect(numbers.map(([k]) => k)).toContain(name);
  for (const [name] of numbers) bump(S.bodies[3], name);
  bump(S.bodies[3].ate, "4");
  for (const name of ["id", "oil", "born", "settled", "x", "y", "z"]) bump(S.motes[5], name);
  for (const name of ["id", "x", "y", "z", "height", "capacity", "mass"]) bump(S.sites[4], name);
  bump(S.field.heat, "100");
  for (const name of ["mutate", "prey", "sized", "pellets", "scramble"] as const) {
    S[name] = !S[name];
    expect(tank.hash(), name).not.toBe(base);
    S[name] = !S[name];
  }
  for (const other of ["own", "founder"] as const) {
    S.steering = other;
    expect(tank.hash()).not.toBe(base);
  }
  S.steering = "rule";
  S.arm = "gape";
  expect(tank.hash()).not.toBe(base);
  S.arm = "remains";
  S.motes[5].gone = true;
  expect(tank.hash()).not.toBe(base);
  S.motes[5].gone = false;
  expect(tank.hash()).toBe(base);
  // Every key of the state is either hashed above or is a list hashed item by item.
  expect(Object.keys(S).sort()).toEqual(
    ["arm", "bodies", "births", "burns", "deaf", "deaths", "field", "growth", "lost", "motes", "mutate", "pellets", "prey", "scramble", "sediment", "seed", "serial", "sites", "sized", "steering", "stream", "t"].sort(),
  );
});

it("forks at any moment into a copy equal to its parent, and elsewhere with a salt", () => {
  for (const arm of ["veer", "remains"] as const)
    for (const at of [1, 777, 1900]) {
      const tank = world(6, { arm });
      run(tank, at);
      const same = tank.fork(),
        other = tank.fork(1);
      expect(same.state).toEqual(tank.state);
      const before = tank.hash();
      run(other, 200);
      other.check();
      expect(tank.hash()).toBe(before);
      for (let i = 0; i < 200; i++) {
        tank.step();
        same.step();
        expect(same.hash(), arm + " forked at " + at + ", tick " + i).toBe(tank.hash());
      }
      expect(same.state).toEqual(tank.state);
      same.check();
      expect(other.hash()).not.toBe(tank.hash());
    }
}, 300_000);

it("hands on every inherited number one step away at most, and none when mutation is off", () => {
  let births = 0,
    moved = 0;
  const tank = world(8, {
    arm: "veer",
    probe: {
      birth(p, c) {
        births++;
        for (const k of Object.keys(RANGE) as (keyof Genome)[]) {
          const [lo, hi, step] = RANGE[k];
          expect(Math.abs(c[k] - p[k])).toBeLessThanOrEqual(step);
          expect(c[k]).toBeGreaterThanOrEqual(lo);
          expect(c[k]).toBeLessThanOrEqual(hi);
          if (WEIGHTS.includes(k as (typeof WEIGHTS)[number]) && c[k] !== p[k]) moved++;
        }
      },
    },
  });
  run(tank, 4000);
  expect(births).toBeGreaterThan(300);
  // Five weights, each moving in one birth of 16.
  expect(moved / births).toBeGreaterThan(0.2);
  expect(moved / births).toBeLessThan(0.45);
  const still = tank.fork(0, { mutate: false, probe: { birth: (p, c) => expect(Object.keys(RANGE).every((k) => c[k as keyof Genome] === p[k as keyof Genome])).toBe(true) } });
  const before = still.births;
  run(still, 1500);
  expect(still.births).toBeGreaterThan(before + 50);
}, 300_000);

// One body alone in still water with one thing beside it, to read which way
// its weights push it. Returns its thrust along x on the first tick.
function push(arm: "veer" | "plain", weights: Partial<Genome>, other: "mote" | "bigger" | "smaller", side: number, deaf = 0) {
  let thrust = NaN;
  const me: Genome = { ...FOUNDER, food: 0, small: 0, large: 0, up: 0, roam: 0, adult: 60, ...weights };
  const tank = world(1, { arm, founders: [{ genome: me, count: 1 }], probe: { move: (b, tx) => (b.adult === 60 ? (thrust = tx) : 0) } });
  const S = tank.state;
  S.motes.length = 0;
  const m = S.bodies[0];
  m.oil = 30;
  Object.assign(m, { x: 3300, y: 1700, z: 1500 });
  if (other === "mote") tank.emit("bloom", m.x + side * 200, m.y, m.z);
  else {
    const q = tank.make({ ...FOUNDER, food: 0, roam: 0, adult: 61 }, m.x + side * 200, m.y, m.z, other === "bigger" ? 55 : 16);
    S.bodies.push(q);
  }
  S.deaf = deaf;
  tank.begin();
  tank.step();
  return thrust;
}

it("pushes a body toward or away from what it senses, by the sign of its weight", () => {
  for (const side of [1, -1]) {
    expect(push("veer", { food: 6 }, "mote", side) * side).toBeGreaterThan(0);
    expect(push("veer", { food: -6 }, "mote", side) * side).toBeLessThan(0);
    expect(push("veer", {}, "mote", side)).toBe(0);
    expect(push("veer", { large: -3 }, "bigger", side) * side).toBeLessThan(0);
    expect(push("veer", { large: 3 }, "bigger", side) * side).toBeGreaterThan(0);
    expect(push("veer", { small: 3 }, "smaller", side) * side).toBeGreaterThan(0);
    // Each weight answers only to its own sense.
    expect(push("veer", { small: 8, food: 8 }, "bigger", side)).toBe(0);
    expect(push("veer", { large: 8, food: 8 }, "smaller", side)).toBe(0);
    // With no sense of size, one weight answers to every body and `large` to none.
    expect(push("plain", { small: -3 }, "bigger", side) * side).toBeLessThan(0);
    expect(push("plain", { small: -3 }, "smaller", side) * side).toBeLessThan(0);
    expect(push("plain", { large: 8 }, "bigger", side)).toBe(0);
  }
});

it("deafens only the class of mouth named, to only the sense named", () => {
  // A body with adult size 60 and the founder's mouth is large-mouthed.
  expect(feeding({ ...FOUNDER, adult: 60 })).toBeGreaterThan(32);
  expect(push("veer", { small: 3 }, "smaller", 1, 1)).toBe(0);
  expect(push("veer", { small: 3 }, "smaller", 1, 2)).toBeGreaterThan(0);
  expect(push("veer", { large: 3 }, "bigger", 1, 1)).toBeGreaterThan(0);
  expect(push("veer", { food: 6 }, "mote", 1, 1)).toBeGreaterThan(0);
  expect(push("veer", { food: 6 }, "mote", 1, 4)).toBe(0);
  // A small-mouthed body: a narrow mouth on the same frame.
  const small = { mouth: 5 };
  expect(feeding({ ...FOUNDER, adult: 60, ...small })).toBeLessThanOrEqual(32);
  expect(push("veer", { ...small, large: 3 }, "bigger", 1, 2)).toBe(0);
  expect(push("veer", { ...small, large: 3 }, "bigger", 1, 5)).toBeGreaterThan(0);
  expect(push("veer", { ...small, food: 6 }, "mote", 1, 5)).toBeGreaterThan(0);
});

it("steers by the founder's weights in shadow whatever a body carries, and by its own in veer", () => {
  const changed = (arm: "shadow" | "veer" | "plain", change: (m: Body) => void) => {
    const tank = world(5, { arm });
    run(tank, 600);
    const a = tank.fork(0, { mutate: false }),
      b = tank.fork(0, { mutate: false });
    b.bodies.forEach(change);
    run(a, 300);
    run(b, 300);
    return places(a).join(";") === places(b).join(";");
  };
  expect(changed("shadow", (m) => Object.assign(m, { food: -8, small: 8, large: -8, up: 8, roam: 0 }))).toBe(true);
  expect(changed("veer", (m) => (m.large = -8))).toBe(false);
  expect(changed("veer", (m) => (m.up = -8))).toBe(false);
  // Where sizes are not told apart, nothing reads `large`.
  expect(changed("plain", (m) => (m.large = -8))).toBe(true);
  expect(changed("plain", (m) => (m.small = -8))).toBe(false);
}, 300_000);

it("grafts the two weights on bodies and nothing else, and a graft of a body's own weights changes nothing", () => {
  const tank = world(9, { arm: "veer" });
  run(tank, 1200);
  const own = tank.fork(),
    other = tank.fork();
  own.graft(new Map(own.bodies.map((m) => [m.id, { small: m.small, large: m.large }])));
  expect(own.hash()).toBe(tank.hash());
  const half = other.bodies.filter((_, i) => i % 2 === 0);
  other.graft(new Map(half.map((m) => [m.id, { small: 5, large: -5 }])));
  other.check();
  other.bodies.forEach((m, i) => {
    const was = tank.bodies[i];
    const rest = ({ small: _s, large: _l, ...r }: Body) => r;
    expect(rest(m)).toEqual(rest(was));
    expect([m.small, m.large]).toEqual(i % 2 === 0 ? [5, -5] : [was.small, was.large]);
  });
  expect(other.matter()).toBe(tank.matter());
});

it("takes a newborn's weights from any living body where they are scrambled, and from its parent elsewhere", () => {
  const a: Genome = { ...FOUNDER, small: 5 },
    b: Genome = { ...FOUNDER, small: -5 };
  const crossed = (arm: "scramble" | "veer") => {
    let births = 0,
      cross = 0;
    const tank = world(3, { arm, mutate: false, founders: [{ genome: a, count: 80 }, { genome: b, count: 80 }], probe: { birth: (p, c) => (births++, c.small !== p.small && cross++) } });
    run(tank, 2500);
    expect(births).toBeGreaterThan(100);
    expect(tank.bodies.every((m) => Math.abs(m.small) === 5 && m.adult === 16)).toBe(true);
    return cross / births;
  };
  expect(crossed("veer")).toBe(0);
  expect(crossed("scramble")).toBeGreaterThan(0.25);
}, 300_000);

it("keeps remains together as one particle, takes them only by the fit rule, and loses no matter", () => {
  const meals: [number, number][] = []; // [gape before the bite, width of the remains taken]
  let passed = 0;
  const tank = world(2, {
    arm: "remains",
    probe: {
      bite(b, kind, _at, amount) {
        if (kind === "remains") meals.push([gape(b.oil, b.mouth), width(amount)]);
      },
    },
  });
  const total = tank.matter();
  for (let i = 0; i < 30000; i++) {
    tank.step();
    if (i % 100 === 0) {
      tank.check();
      for (const p of tank.motes) if (p.oil > 1) passed++;
    }
  }
  expect(tank.matter()).toBe(total);
  expect(passed).toBeGreaterThan(0);
  expect(tank.motes.every((p) => p.oil === 1 || p.kind === "scrap")).toBe(true);
  expect(meals.length).toBeGreaterThan(0);
  for (const [g, w] of meals) {
    expect(w).toBeGreaterThan(PARTICLE);
    expect(fits(g, w)).toBe(true);
  }
  // Elsewhere every particle is one unit.
  const plain = world(2, { arm: "gape" });
  run(plain, 3000);
  expect(plain.motes.every((p) => p.oil === 1)).toBe(true);
}, 600_000);

it("never makes a body food where bodies are not prey", () => {
  let flesh = 0;
  const tank = world(4, { arm: "no-prey", probe: { bite: (_b, kind) => (kind === "flesh" ? flesh++ : 0) } });
  run(tank, 6000);
  expect(flesh).toBe(0);
  expect(tank.bodies.length).toBeGreaterThan(100);
}, 300_000);

it("never applies more thrust than a body's stride where bodies steer by their weights", () => {
  for (const arm of ["veer", "plain", "shadow", "scramble", "no-prey"] as const) {
    let moves = 0,
      capped = 0;
    const tank = world(2, {
      arm,
      probe: {
        move(b, tx, ty, tz) {
          const most = stride(b.oil, b.pace);
          const thrust = tx * tx + ty * ty + tz * tz;
          expect(thrust).toBeLessThanOrEqual(most * most);
          moves++;
          // A thrust within one unit of the stride: the limit was at work.
          if (thrust > (most - 2) * (most - 2)) capped++;
        },
      },
    });
    run(tank, 1500);
    expect(moves).toBeGreaterThan(1000);
    expect(capped).toBeGreaterThan(0);
  }
}, 300_000);
