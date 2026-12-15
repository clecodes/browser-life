import { expect, it, vi } from "vitest";
import {
  ARMS,
  FOUNDER,
  LIME,
  RANGE,
  lime,
  need,
  quota,
  type Body,
} from "../src/emergence/r02/model";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

it("keeps matter, energy and lime exactly balanced on every tick in every arm", () => {
  for (const arm of ARMS) {
    const tank = lime(7, { arm });
    const total = tank.matter();
    expect(tank.lime()).toBe(LIME[arm]);
    for (let i = 0; i < 1000; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.matter()).toBe(total);
    expect(tank.lime()).toBe(LIME[arm]);
    expect(tank.bodies.length).toBeGreaterThan(0);
  }
}, 300_000);

it("holds the same matter in every arm and starts from identical boneless founders", () => {
  const totals = ARMS.map((arm) => lime(3, { arm }).matter());
  expect(new Set(totals).size).toBe(1);
  for (const arm of ARMS) {
    const tank = lime(3, { arm });
    expect(tank.grit.every((p) => p.y === 0)).toBe(true);
    for (const m of tank.bodies) {
      expect([m.adult, m.pace, m.mark]).toEqual([FOUNDER.adult, FOUNDER.pace, FOUNDER.mark]);
      expect(m.frame > 0).toBe(arm === "clone-k");
      expect([m.oil, m.bone]).toEqual([10, 0]);
    }
  }
});

it("replays exactly and differs by seed", () => {
  const a = lime(5),
    b = lime(5),
    c = lime(6);
  for (let i = 0; i < 1200; i++) {
    a.step();
    b.step();
    c.step();
  }
  expect(a.hash()).toBe(b.hash());
  expect(a.hash()).not.toBe(c.hash());
});

it("hashes every field of the state", () => {
  const tank = lime(2);
  for (let i = 0; i < 900; i++) tank.step();
  const S = tank.state;
  expect(S.bodies.length * S.motes.length * S.grit.length).toBeGreaterThan(0);
  const base = tank.hash();
  const bump = (o: object, name: string) => {
    const r = o as Record<string, number>;
    r[name]++;
    expect(tank.hash(), name).not.toBe(base);
    r[name]--;
  };
  for (const name of ["stream", "t", "serial", "sediment", "growth", "burns", "lost", "culled", "births", "deaths"])
    bump(S, name);
  for (const [name, value] of Object.entries(S.bodies[3]))
    if (typeof value === "number") bump(S.bodies[3], name);
  bump(S.bodies[3].ate, "2");
  for (const name of ["id", "born", "settled", "x", "y", "z"]) bump(S.motes[5], name);
  for (const name of ["id", "x", "y", "z"]) bump(S.grit[5], name);
  for (const name of ["id", "x", "y", "z", "height", "capacity", "mass"]) bump(S.sites[4], name);
  for (const p of [S.motes[5], S.grit[5]]) {
    p.gone = true;
    expect(tank.hash()).not.toBe(base);
    p.gone = false;
  }
  S.arm = "lime-9";
  expect(tank.hash()).not.toBe(base);
  S.arm = "lime-3";
  expect(tank.hash()).toBe(base);
  bump(S.field.heat, "100");
  S.mutate = !S.mutate;
  expect(tank.hash()).not.toBe(base);
  S.mutate = !S.mutate;
  S.motes[5].kind = S.motes[5].kind === "ash" ? "bloom" : "ash";
  expect(tank.hash()).not.toBe(base);
});

it("forks at any moment into a copy that follows its parent tick for tick", () => {
  // The water has a memory. A fork must not move it on.
  for (const at of [1, 200, 777, 1900]) {
    const tank = lime(6);
    for (let i = 0; i < at; i++) tank.step();
    const same = tank.fork();
    expect(same.hash()).toBe(tank.hash());
    expect([...same.field.heat]).toEqual([...tank.field.heat]);
    for (let i = 0; i < 300; i++) {
      tank.step();
      same.step();
      expect(same.hash(), "forked at " + at + ", tick " + i).toBe(tank.hash());
    }
    same.check();
  }
}, 300_000);

it("lifts a settled particle's clock when the water lifts the particle", () => {
  const tank = lime(1, { founders: [] });
  let wrong = 0,
    lying = 0;
  for (let i = 0; i < 3000; i++) {
    tank.step();
    for (const p of tank.motes) {
      if (p.settled >= 0 !== (p.y === 0)) wrong++;
      if (p.y === 0) lying++;
    }
  }
  tank.check();
  expect(wrong).toBe(0);
  expect(lying).toBeGreaterThan(0);
}, 300_000);

it("pins the trajectory of the completed world", () => {
  const tank = lime(1);
  for (let i = 0; i < 2000; i++) tank.step();
  expect(tank.hash()).toBe("308d057c");
});

it("forks into a copy that follows its parent tick for tick, and elsewhere with a salt", () => {
  const tank = lime(4, { arm: "lime-9" });
  for (let i = 0; i < 2500; i++) tank.step();
  const same = tank.fork(),
    other = tank.fork(1),
    again = tank.fork(1),
    third = tank.fork(2),
    still = tank.fork(1, { mutate: false });
  expect(same.hash()).toBe(tank.hash());
  expect(still.state.mutate).toBe(false);
  let apart = -1;
  for (let i = 0; i < 600; i++) {
    for (const w of [tank, same, other, again, third]) w.step();
    expect(same.hash()).toBe(tank.hash());
    expect(again.hash()).toBe(other.hash());
    if (apart < 0 && other.hash() !== tank.hash()) apart = i;
  }
  for (const w of [same, other, third]) w.check();
  expect(apart).toBe(0);
  expect(third.hash()).not.toBe(other.hash());
  // The salt changes what happens in the water, not just a label.
  const places = (w: typeof tank) => w.bodies.map((m) => [m.id, m.x, m.y, m.oil].join()).join(";");
  expect(places(other)).not.toBe(places(tank));
  // A fork does not disturb its parent.
  const lone = lime(4, { arm: "lime-9" });
  for (let i = 0; i < 3100; i++) lone.step();
  expect(lone.hash()).toBe(tank.hash());
});

it("divides only on a complete recipe, and halves both stores with the odd unit to the parent", () => {
  let before = new Map<number, [number, number]>();
  let births = 0,
    bony = 0;
  const tank = lime(1, {
    arm: "lime-9",
    probe: {
      birth(p: Body, c: Body) {
        const [oil, bone] = before.get(p.id)!;
        // Nothing is made or lost at a birth. The parent may have eaten or
        // burnt this tick, so compare with the stores it holds now.
        expect(p.oil + c.oil).toBeGreaterThanOrEqual(p.adult);
        expect(p.bone + c.bone).toBeGreaterThanOrEqual(quota(p));
        expect(p.oil - c.oil === 0 || p.oil - c.oil === 1).toBe(true);
        expect(p.bone - c.bone === 0 || p.bone - c.bone === 1).toBe(true);
        expect(Math.abs(p.oil + c.oil - oil)).toBeLessThanOrEqual(4);
        expect(Math.abs(p.bone + c.bone - bone)).toBeLessThanOrEqual(1);
        for (const name of ["frame", "adult", "pace", "mark"] as const)
          expect(Math.abs(c[name] - p[name])).toBeLessThanOrEqual(RANGE[name][2]);
        births++;
        if (c.bone) bony++;
      },
    },
  });
  for (let i = 0; i < 12000; i++) {
    before = new Map(tank.bodies.map((m) => [m.id, [m.oil, m.bone]]));
    tank.step();
  }
  tank.check();
  expect(births).toBeGreaterThan(100);
  expect(bony).toBeGreaterThan(0);
});

it("takes grit whole, one grain a bite, and a mouthful takes time in proportion to its size", () => {
  const seen = { grit: 0, big: 0 };
  let tank = lime(1);
  // Large bony founders, so that mouthfuls of more than one unit occur.
  tank = lime(1, {
    arm: "lime-9",
    founders: [{ genome: { ...FOUNDER, frame: 2, adult: 40 }, count: 60 }],
    probe: {
      bite(b, kind, _at, amount) {
        expect(b.rest - tank.t).toBe(10 * amount);
        if (kind === "grit") {
          expect(amount).toBe(1);
          expect(b.bone).toBeLessThan(quota(b));
          seen.grit++;
        } else expect(b.oil).toBeLessThan(b.adult);
        if (amount > 1) seen.big++;
      },
    },
  });
  for (let i = 0; i < 12000; i++) tank.step();
  expect(seen.grit).toBeGreaterThan(20);
  // Without a mouthful of more than one unit, the proportion is untested.
  expect(seen.big).toBeGreaterThan(0);
});

it("never loses grit to the sand, and lets rising water lift it", () => {
  const tank = lime(3, { arm: "lime-3", founders: [] });
  let lifted = 0;
  for (let i = 0; i < 4000; i++) {
    tank.step();
    if (i % 200 === 0) lifted = Math.max(lifted, tank.grit.filter((p) => p.y > 0).length);
  }
  tank.check();
  expect(tank.grit.length).toBe(288);
  expect(lifted).toBeGreaterThan(10);
});

it("sheds bone beyond the recipe as grit and returns a dead body's bone to the water", () => {
  const tank = lime(2);
  for (let i = 0; i < 200; i++) tank.step();
  const S = tank.state;
  // Hand three grains to a body whose genes call for none.
  const m = S.bodies[0];
  S.grit.length -= 3;
  m.bone = 3;
  tank.check();
  for (let i = 0; i < 3; i++) tank.step();
  tank.check();
  expect(m.bone).toBe(0);
  expect(tank.lime()).toBe(288);
  // A body that dies holding bone leaves it as grit.
  const q = S.bodies[1];
  S.grit.length -= 2;
  q.bone = 2;
  q.dead = 1;
  const grains = S.grit.length;
  tank.step();
  tank.check();
  expect(S.bodies.includes(q)).toBe(false);
  expect(S.grit.length).toBeGreaterThanOrEqual(grains + 2);
});

it("survives shuffled inheritance, where newborn stores and genes disagree", () => {
  const tank = lime(4, { arm: "shuffle" });
  for (let i = 0; i < 6000; i++) {
    tank.step();
    if (i % 50 === 0) tank.check();
  }
  tank.check();
  expect(tank.bodies.length).toBeGreaterThan(0);
});

it("removes bodies whole and marks lines, keeping every ledger", () => {
  const tank = lime(1, { arm: "lime-9" });
  for (let i = 0; i < 9000; i++) tank.step();
  const fork = tank.fork(3, { mutate: false });
  const bony = fork.bodies.filter((m) => m.bone > 0);
  expect(bony.length).toBeGreaterThan(4);
  const gone = new Set(bony.slice(0, 4).map((m) => m.id));
  const oil = bony.slice(0, 4).reduce((s, m) => s + m.oil, 0),
    bone = bony.slice(0, 4).reduce((s, m) => s + m.bone, 0);
  const n = fork.bodies.length,
    grains = fork.grit.length,
    sediment = fork.sediment;
  expect(fork.cull(gone, 99)).toEqual({ oil, bone });
  fork.check();
  expect(fork.bodies.length).toBe(n - 4);
  expect(fork.sediment).toBe(sediment + oil);
  expect(fork.grit.length).toBe(grains + bone);
  expect(fork.grit.slice(-bone).every((p) => p.y === 0)).toBe(true);
  const marked = new Set(fork.bodies.slice(0, 8).map((m) => m.id));
  fork.mark(marked, 1);
  const since = fork.t;
  for (let i = 0; i < 4000; i++) fork.step();
  fork.check();
  const line = fork.bodies.filter((m) => m.tag === 1);
  expect(line.length).toBeGreaterThan(0);
  // A tag only travels from parent to child.
  const byId = new Map(fork.bodies.map((m) => [m.id, m]));
  for (const m of line)
    expect(marked.has(m.id) || !byId.has(m.parent) || byId.get(m.parent)!.tag === 1).toBe(true);
  for (const m of fork.bodies)
    if (m.tag === 0 && m.born > since && byId.has(m.parent)) expect(byId.get(m.parent)!.tag).toBe(0);
  expect(need(16)).toBe(4);
}, 300_000);
