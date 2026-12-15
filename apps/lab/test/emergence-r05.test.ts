import { expect, it, vi } from "vitest";
import {
  ARMS,
  FORKS,
  PARTICLE,
  feeding,
  FOUNDER,
  RANGE,
  ROOT,
  SLIP,
  gape,
  mouthful,
  width,
  world,
  type Arm,
  type Body,
  type Genome,
  type Site,
} from "../src/emergence/r05/model";
import { world as veerWorld } from "../src/emergence/r04/model";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const run = (tank: { step(): void }, ticks: number) => {
  for (let i = 0; i < ticks; i++) tank.step();
};
const HOLDER: Genome = { ...FOUNDER, hold: 8 };
// Half the founders hold as hard as a body can, half not at all.
const planted = (hold = 8) => [
  { genome: { ...FOUNDER, hold }, count: 80 },
  { genome: FOUNDER, count: 80 },
];
const isBody = (on: Body | Site): on is Body => "oil" in on;

it("keeps matter and energy exactly balanced on every tick in every arm, with holds forming", () => {
  for (const arm of ARMS) {
    let holds = 0,
      bites = 0;
    const tank = world(7, {
      arm,
      founders: planted(),
      probe: { hold: () => void holds++, bite: (_b, kind) => void (bites += +(kind === "bite" || kind === "leaf")) },
    });
    const total = tank.matter();
    for (let i = 0; i < 1500; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.matter()).toBe(total);
    expect(tank.bodies.length).toBeGreaterThan(0);
    expect(holds > 0, arm + " holds").toBe(arm !== "nip" && arm !== "shadow");
    expect(bites > 0, arm + " bites").toBe(arm !== "ride" && arm !== "shadow");
  }
}, 300_000);

it("starts every arm from the same matter and identical founders that hold nothing", () => {
  expect(new Set(ARMS.map((arm) => world(3, { arm }).matter())).size).toBe(1);
  for (const arm of ARMS) {
    const S = world(3, { arm }).state;
    expect([S.bite, S.grips, S.line, S.leaves, S.scramble, S.mutate], arm).toEqual([
      arm !== "ride" && arm !== "shadow",
      arm !== "nip" && arm !== "shadow",
      arm === "any" ? 1 : SLIP,
      arm === "weed",
      arm === "scramble",
      true,
    ]);
    expect(S.bodies.length).toBe(160);
    for (const m of S.bodies) {
      expect([m.adult, m.pace, m.mark, m.mouth, m.food, m.small, m.large, m.up, m.roam, m.hold]).toEqual([16, 4, 32, 11, 6, 0, 0, 0, 4, 0]);
      expect([m.oil, m.grip, m.holds, ...m.kept]).toEqual([10, 0, 0, 0, 0, 0, 0]);
    }
  }
});

// Gate 1. What Veer's world holds, and nothing that Cling added.
const legacy = (m: { id: number; parent: number; gen: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; oil: number; heading: number; rest: number; adult: number; pace: number; mark: number; mouth: number; food: number; small: number; large: number; up: number; roam: number; swum: number; work: number }) =>
  [m.id, m.parent, m.gen, m.x, m.y, m.z, m.vx, m.vy, m.vz, m.oil, m.heading, m.rest, m.adult, m.pace, m.mark, m.mouth, m.food, m.small, m.large, m.up, m.roam, m.swum, m.work].join();
const speck = (p: { id: number; kind: string; x: number; y: number; z: number; born: number; settled: number; oil: number }) => [p.id, p.kind, p.x, p.y, p.z, p.born, p.settled, p.oil].join();
function same(old: ReturnType<typeof veerWorld>, now: ReturnType<typeof world>, ticks: number) {
  for (let t = 0; t < ticks; t++) {
    old.step();
    now.step();
    if (t % 100 && t !== ticks - 1) continue;
    expect(now.bodies.map(legacy), "tick " + t).toEqual(old.bodies.map(legacy));
    expect(now.motes.map(speck), "tick " + t).toEqual(old.motes.map(speck));
    expect([now.sediment, now.growth, now.burns, now.births, now.deaths]).toEqual([old.sediment, old.growth, old.burns, old.births, old.deaths]);
  }
}
it("is Veer, body for body, where `hold` is read by nothing", () => {
  const now = world(1, { arm: "shadow" });
  same(veerWorld(1, { arm: "veer" }), now, 6000);
  // The carried number did mutate, so the equality is not an empty one.
  expect(now.bodies.some((m) => m.hold > 0)).toBe(true);
}, 300_000);
it("is Veer, body for body, in every arm while every `hold` is 0", () => {
  for (const arm of ARMS) same(veerWorld(2, { arm: "veer", mutate: false }), world(2, { arm, mutate: false }), 6000);
}, 1_200_000);

it("replays exactly, and differs by seed and by arm once holds form", () => {
  // The hash names the arm, so arms are told apart by their bodies, not by it.
  const end = (seed: number, arm: Arm) => {
    const tank = world(seed, { arm, founders: planted(4) });
    run(tank, 2000);
    return { hash: tank.hash(), bodies: tank.bodies.map((m) => [m.id, m.x, m.y, m.z, m.oil, m.hold].join()).join("|") };
  };
  expect(end(5, "cling").hash).toBe(end(5, "cling").hash);
  expect(end(5, "cling").hash).not.toBe(end(6, "cling").hash);
  expect(new Set(ARMS.map((arm) => end(5, arm).bodies)).size).toBe(ARMS.length);
}, 600_000);

it("hashes the hold a body has and what it has kept", () => {
  // Among identical founders nothing is twice a gape wide, so holds are
  // rare under the line. Where the line is out of the way they are common.
  const tank = world(4, { arm: "any", founders: planted() });
  run(tank, 600);
  const holder = tank.bodies.find((m) => m.grip === 1)!;
  expect(holder).toBeDefined();
  const before = tank.hash();
  for (const field of ["hold", "grip", "holds", "ox", "oy", "oz", "since", "nips", "saved"] as const) {
    const was = holder[field];
    (holder[field] as number) = was + 1;
    expect(tank.hash(), field).not.toBe(before);
    (holder[field] as number) = was;
  }
  for (let i = 0; i < 4; i++) {
    holder.kept[i]++;
    expect(tank.hash(), "kept " + i).not.toBe(before);
    holder.kept[i]--;
  }
  expect(tank.hash()).toBe(before);
});

it("forks in the middle of holds into a copy equal to its parent, and elsewhere with a salt", () => {
  for (const arm of ["any", "weed"] as const) {
    const tank = world(9, { arm, founders: planted() });
    run(tank, 700);
    expect(tank.bodies.some((m) => m.grip)).toBe(true);
    const twin = tank.fork(),
      other = tank.fork(1);
    expect(twin.hash()).toBe(tank.hash());
    run(tank, 400);
    run(twin, 400);
    run(other, 400);
    twin.check();
    other.check();
    expect(twin.hash()).toBe(tank.hash());
    expect(other.hash()).not.toBe(tank.hash());
  }
}, 300_000);

it("counts a mouthful as what the gape would contain, and none for a gape narrower than a particle", () => {
  expect([0, 15, 16, 20, 31, 32, 48].map(mouthful)).toEqual([0, 0, 1, 2, 7, 8, 28]);
  for (let g = 16; g < 110; g++) {
    expect(width(mouthful(g))).toBeLessThanOrEqual(g);
    expect(width(mouthful(g) + 1)).toBeGreaterThan(g);
  }
});

it("takes hold only of the nearest living thing, if it is wide enough and holds nothing; never in a ring; and no hold outlives its host", () => {
  for (const arm of ["cling", "any", "ride", "scramble", "weed"] as const) {
    let seen = 0,
      leaves = 0;
    const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
    const tank = world(11, {
      arm,
      // A mouth of 8 sixteenths holds anything wider than the body itself.
      founders: [
        { genome: { ...FOUNDER, hold: 8, mouth: 8 }, count: 80 },
        { genome: FOUNDER, count: 80 },
      ],
      probe: {
        hold(b, on) {
          seen++;
          const line = tank.state.line * gape(b.oil, b.mouth);
          // Nothing living is nearer than what was taken hold of.
          const d = far(b, on);
          for (const q of tank.bodies) if (q !== b && q !== on && !q.dead) expect(far(b, q), "a nearer body was passed over").toBeGreaterThanOrEqual(d);
          if (arm === "weed") for (const s of tank.sites) if (s !== on && s.mass > ROOT) expect(far(b, s), "a nearer leaf was passed over").toBeGreaterThanOrEqual(d);
          if (!isBody(on)) {
            leaves++;
            expect(width(on.mass - ROOT)).toBeGreaterThan(line);
            return;
          }
          // Wider than the line, holding nothing, and the holder itself free.
          expect(width(on.oil)).toBeGreaterThan(line);
          expect(on.grip).toBe(0);
          expect(tank.bodies.some((q) => q.grip === 1 && q.holds === b.id && !q.dead && q !== b)).toBe(false);
          // In the middle of a tick, as this hold forms: a body that has died
          // this tick holds nothing and nothing holds it, and every living
          // body's count of holders is exact.
          const all = new Map(tank.bodies.map((q) => [q.id, q]));
          const held = new Map<number, number>();
          for (const q of tank.bodies) {
            if (q.dead) expect(q.grip, "the dead hold nothing").toBe(0);
            if (q.dead || q.grip !== 1) continue;
            expect(all.get(q.holds)?.dead, "nothing holds the dead").toBe(0);
            held.set(q.holds, (held.get(q.holds) ?? 0) + 1);
          }
          for (const q of tank.bodies) if (!q.dead) expect(q.riders, "holders are counted exactly mid-tick").toBe(held.get(q.id) ?? 0);
        },
        death(b) {
          // By the time a death is reported the body holds nothing and
          // counts no holders.
          expect([b.grip, b.riders]).toEqual([0, 0]);
        },
        release(b, why, host) {
          // A body that let go left a host that was alive.
          if (why === "let go" && host) expect(host.dead).toBe(0);
          // A hold that ended with its host names a host that is dead.
          if (why === "host gone" && host) expect(host.dead).toBeGreaterThan(0);
          // Never more than one burn's worth saved in a tick.
          expect(b.saved).toBeLessThanOrEqual(65536 * (tank.t - b.since + 1));
        },
      },
    });
    for (let i = 0; i < 1200; i++) {
      tank.step();
      const by = new Map(tank.bodies.map((m) => [m.id, m]));
      const riders = new Map<number, number>();
      for (const m of tank.bodies) {
        if (m.grip !== 1) continue;
        const host = by.get(m.holds);
        expect(host, "no hold outlives its host").toBeDefined();
        expect(host!.grip, "a holder is never held").toBe(0);
        expect([m.vx, m.vy, m.vz]).toEqual([0, 0, 0]);
        riders.set(host!.id, (riders.get(host!.id) ?? 0) + 1);
      }
      for (const m of tank.bodies) expect(m.riders, "riders are counted exactly").toBe(riders.get(m.id) ?? 0);
    }
    expect(seen, arm).toBeGreaterThan(0);
    expect(leaves > 0, arm + " leaves").toBe(arm === "weed");
  }
}, 600_000);

it("puts a holder exactly at its offset from a host that is inside the glass", () => {
  const tank = world(11, { arm: "any", founders: planted() });
  let checked = 0;
  for (let i = 0; i < 1000; i++) {
    tank.step();
    const by = new Map(tank.bodies.map((m) => [m.id, m]));
    for (const m of tank.bodies) {
      const host = m.grip === 1 ? by.get(m.holds) : undefined;
      if (!host) continue;
      const inside = (v: number, lo: number, hi: number) => v > lo && v < hi;
      if (!inside(host.x + m.ox, 180, 6656 - 180) || !inside(host.y + m.oy, 70, 3584 - 70) || !inside(host.z + m.oz, 140, 3072 - 140)) continue;
      expect([m.x, m.y, m.z]).toEqual([host.x + m.ox, host.y + m.oy, host.z + m.oz]);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(100);
});

it("never holds or bites where `hold` is 0, nor in shadow whatever a body carries", () => {
  const quiet = (arm: Arm, founders?: { genome: Genome; count: number }[]) => {
    let events = 0;
    const tank = world(13, { arm, mutate: false, founders, probe: { hold: () => void events++, bite: (_b, kind) => void (events += +(kind === "bite" || kind === "leaf")) } });
    run(tank, 1200);
    expect(tank.bodies.every((m) => m.grip === 0 && m.kept[2] === 0 && m.kept[3] === 0)).toBe(true);
    return events;
  };
  for (const arm of ARMS) expect(quiet(arm), arm).toBe(0);
  expect(quiet("shadow", [{ genome: HOLDER, count: 160 }])).toBe(0);
}, 300_000);

it("never attaches where bodies only nip, and never takes a mouthful where they only ride", () => {
  let nips = 0,
    holds = 0;
  const nip = world(15, { arm: "nip", founders: planted(), probe: { hold: () => void holds++, bite: (_b, kind) => void (nips += +(kind === "bite")) } });
  run(nip, 1500);
  expect([holds, nips > 0, nip.bodies.every((m) => m.grip === 0)]).toEqual([0, true, true]);
  let taken = 0,
    rides = 0,
    ends = 0;
  const ride = world(15, { arm: "ride", founders: planted(4), probe: { hold: () => void rides++, release: () => void ends++, bite: (_b, kind) => void (taken += +(kind === "bite" || kind === "leaf")) } });
  run(ride, 1500);
  expect([taken, rides > 0, ends > 0]).toEqual([0, true, true]);
  expect(ride.bodies.every((m) => m.kept[2] === 0 && m.kept[3] === 0)).toBe(true);
}, 300_000);

it("takes the first mouthful on the same tick whether a body holds on or only nips, and rides on the same turns", () => {
  // The three tanks are one tank until the first body qualifies, so the
  // first event falls on the same tick in each.
  const first = (arm: Arm) => {
    const at = { hold: -1, bite: -1, amount: 0, release: -1, why: "" };
    const tank = world(23, {
      arm,
      mutate: false,
      founders: [
        { genome: { ...FOUNDER, hold: 4, mouth: 8 }, count: 80 },
        { genome: FOUNDER, count: 80 },
      ],
      probe: {
        hold: () => void (at.hold < 0 && (at.hold = tank.t)),
        bite: (_b, kind, _at, amount) => void (kind === "bite" && at.bite < 0 && ((at.bite = tank.t), (at.amount = amount))),
        release: (_b, why) => void (at.release < 0 && ((at.release = tank.t), (at.why = why))),
      },
    });
    for (let i = 0; i < 3000 && (at.bite < 0 || arm === "ride") && (at.release < 0 || arm === "nip"); i++) tank.step();
    return at;
  };
  const cling = first("cling"),
    nip = first("nip"),
    ride = first("ride");
  expect(cling.bite).toBeGreaterThan(0);
  expect([nip.bite, nip.amount]).toEqual([cling.bite, cling.amount]);
  expect(cling.hold).toBe(cling.bite);
  expect(ride.hold).toBe(cling.hold);
  expect(nip.hold).toBe(-1);
}, 300_000);

it("waits as long after a turn where holders only ride as after the mouthful that turn would have been", () => {
  // Two bodies, one already holding the other, which has two units of oil:
  // less than the holder's mouth takes. The wait is for what there was.
  const turn = (arm: Arm) => {
    let bitten = 0;
    const tank = world(29, {
      arm,
      mutate: false,
      founders: [
        { genome: { ...FOUNDER, hold: 8, mouth: 16, adult: 64 }, count: 1 },
        { genome: FOUNDER, count: 1 },
      ],
      probe: { bite: (_b, kind, _at, amount) => void (kind === "bite" && (bitten = amount)) },
    });
    const [holder, host] = tank.bodies;
    tank.motes.length = 0;
    holder.oil = 40;
    host.oil = 2;
    host.x = holder.x + 8;
    host.y = holder.y;
    host.z = holder.z;
    holder.grip = 1;
    holder.holds = host.id;
    holder.rest = 0;
    expect(mouthful(gape(holder.oil, holder.mouth))).toBeGreaterThan(2);
    tank.step();
    return { rest: holder.rest - tank.t, bitten };
  };
  const cling = turn("cling"),
    ride = turn("ride");
  expect(cling.bitten).toBe(2);
  expect(ride.bitten).toBe(0);
  expect(cling.rest).toBeGreaterThan(0);
  expect(ride.rest).toBe(cling.rest);
});

it("moves a bitten body's oil to the biter and to scraps, and kills a host bitten below what it needs", () => {
  let drained = 0,
    loss = 0;
  const tank = world(17, {
    arm: "any",
    founders: planted(),
    probe: {
      bite: (_b, kind, _at, amount) => void (loss += kind === "bite" ? amount : 0),
      death: (_b, cause) => void (drained += +(cause === "drained")),
    },
  });
  const total = tank.matter();
  for (let i = 0; i < 2500; i++) {
    tank.step();
    tank.check();
  }
  expect(tank.matter()).toBe(total);
  expect(loss).toBeGreaterThan(0);
  expect(drained).toBeGreaterThan(0);
  // What bodies kept from bites is at most what was torn; the rest left as scraps.
  const kept = tank.bodies.reduce((n, m) => n + m.kept[2], 0);
  expect(kept).toBeLessThanOrEqual(loss);
}, 300_000);

it("gives a newborn no hold and an empty record, and leaves a dividing holder holding", () => {
  let births = 0,
    kept = 0;
  const tank = world(19, {
    arm: "cling",
    founders: planted(),
    probe: {
      birth(parent, child) {
        births++;
        expect([child.grip, child.holds, child.nips, child.saved, ...child.kept]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
        if (parent.grip) kept++;
      },
    },
  });
  run(tank, 3000);
  expect(births).toBeGreaterThan(50);
  expect(kept).toBeGreaterThan(0);
}, 300_000);

it("hands on `hold` one step away at most, none when mutation is off, and from any living body where it is scrambled", () => {
  const steps = (arm: Arm, mutate: boolean) => {
    const seen = new Set<number>();
    let strangers = 0;
    const tank = world(21, {
      arm,
      mutate,
      founders: planted(4),
      probe: {
        birth(parent, child) {
          seen.add(child.hold - parent.hold);
          if (Math.abs(child.hold - parent.hold) > 1) strangers++;
          expect(child.hold).toBeGreaterThanOrEqual(RANGE.hold[0]);
          expect(child.hold).toBeLessThanOrEqual(RANGE.hold[1]);
          // Nothing else is taken from a stranger.
          for (const name of ["adult", "pace", "mark", "mouth", "food", "small", "large", "up", "roam"] as const)
            expect(Math.abs(child[name] - parent[name])).toBeLessThanOrEqual(RANGE[name][2]);
        },
      },
    });
    run(tank, 4000);
    return { seen, strangers };
  };
  expect([...steps("cling", false).seen]).toEqual([0]);
  const on = steps("cling", true);
  expect(on.strangers).toBe(0);
  expect(on.seen.has(1) || on.seen.has(-1)).toBe(true);
  expect(steps("scramble", false).strangers).toBeGreaterThan(0);
}, 300_000);

it("the forks made after the panel: with no holding they are Veer, and the exempt form is never held", () => {
  for (const arm of FORKS) {
    same(veerWorld(2, { arm: "veer", mutate: false }), world(2, { arm, mutate: false }), 3000);
    const wide = (q: Body) => feeding(q) > PARTICLE * SLIP;
    let large = 0,
      small = 0;
    // Founders that hold as hard as a body can, half of them wide-mouthed, so
    // that both forms are there to be held from the first tick.
    const tank = world(11, {
      arm,
      mutate: false,
      founders: [
        { genome: { ...FOUNDER, hold: 8, mouth: 8 }, count: 80 },
        { genome: { ...FOUNDER, adult: 40, mouth: 12 }, count: 80 },
      ],
      probe: {
        hold(_b, on) {
          if (!isBody(on)) throw Error("a leaf was held");
          if (wide(on)) large++;
          else small++;
        },
      },
    });
    expect(tank.bodies.some(wide) && tank.bodies.some((q) => !wide(q)), "both forms founded").toBe(true);
    const start = tank.matter();
    run(tank, 4000);
    expect(tank.matter(), arm).toBe(start);
    if (arm === "spare") {
      expect(large).toBe(0);
      expect(small).toBeGreaterThan(0);
    } else {
      expect(small).toBe(0);
      expect(large).toBeGreaterThan(0);
    }
  }
}, 1_200_000);
