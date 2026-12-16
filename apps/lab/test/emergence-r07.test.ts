import { expect, it, vi } from "vitest";
import { FOUNDER, feeding, need, world, type Body } from "../src/emergence/r07/model";
import { world as before } from "../src/emergence/r06/model";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const run = (tank: { step(): void }, ticks: number) => {
  for (let i = 0; i < ticks; i++) tank.step();
};
// Every field round 6's bodies have.
const SHARED = ["id", "parent", "founder", "born", "gen", "x", "y", "z", "vx", "vy", "vz", "heading", "oil", "rest", "target", "meals", "lastMeal", "pitch", "swum", "work", "tag", "dead", "adult", "pace", "mark", "mouth", "food", "small", "large", "up", "roam", "ate", "life"];
const founders = (genome: Partial<typeof FOUNDER>, count = 160) => [{ genome: { ...FOUNDER, ...genome }, count }];
const low = { mouth: 6, share: 2, mock: 2 };

it("is round 6's world, body for body and particle for particle, while the split cannot change", () => {
  for (const arm of ["bask", "inert"] as const) {
    const a = before(3, { arm }),
      b = world(3, { arm });
    for (let i = 0; i < 6; i++) {
      run(a, 640);
      run(b, 640);
      const body = (m: unknown) => SHARED.map((k) => (m as Record<string, unknown>)[k]);
      expect(b.bodies.map(body)).toEqual(a.bodies.map(body));
      expect(b.motes).toEqual(a.motes);
      expect([b.sediment, b.growth, b.burns, b.births, b.deaths]).toEqual([a.sediment, a.growth, a.burns, a.births, a.deaths]);
      expect(b.bodies.every((m) => m.share === 8 && m.mock === 8 && m.had === m.even)).toBe(true);
    }
  }
});

it("keeps matter and energy exactly balanced on every tick, whatever the split", () => {
  for (const options of [{ bud: true }, { bud: true, founders: founders(low) }, { bud: true, founders: founders({ share: 1, mock: 1 }) }, { arm: "inert" as const, bud: true, founders: founders({ share: 3 }) }]) {
    const tank = world(7, options);
    for (let i = 0; i < 900; i++) {
      tank.step();
      tank.check();
    }
    expect(tank.bodies.length).toBeGreaterThan(0);
  }
});

it("gives a newborn its parent's share of the oil, rounded down, and leaves the parent the rest", () => {
  for (const share of [1, 2, 5, 8]) {
    const births: number[][] = [];
    const tank = world(4, { bud: true, mutate: false, founders: founders({ mouth: 6, share, mock: share }), probe: { birth: (p, c) => void births.push([p.oil, c.oil, c.had, c.even, p.adult]) } });
    for (let i = 0; i < 960 * 2; i++) {
      tank.step();
      tank.check(); // the books balance on the ticks bodies divide, as on any other
    }
    expect(births.length).toBeGreaterThan(20);
    for (const [parent, child, had, even, adult] of births) {
      const whole = parent + child;
      // These founders swallow nothing and catch one unit a tick at most,
      // so a body divides the tick it reaches its adult size, at that size.
      expect(whole).toBe(adult);
      expect(child).toBe(Math.max(1, (whole * share) >> 4));
      expect(had).toBe(child);
      expect(even).toBe(whole >> 1);
    }
  }
  // Where the split cannot change it is even, whatever share is written.
  const even = world(4, { mutate: false, founders: founders({ mouth: 6, share: 2, mock: 2 }), probe: { birth: (p, c) => void expect(c.oil).toBe((p.oil + c.oil) >> 1) } });
  run(even, 960);
  expect(even.births).toBeGreaterThan(20);
});

it("sets a body's structure by the size it was born and has grown to, never by the share written in it", () => {
  // The even split gives round 6's line at every size.
  for (const adult of [8, 16, 18, 30, 120]) for (const oil of [adult >> 1, adult]) expect(need({ adult, had: oil >> 1, even: oil >> 1, peak: oil >> 1 })).toBe(adult >> 2);
  // A body born small can live small, and once grown has the line of any grown body.
  expect(need({ adult: 32, had: 4, even: 16, peak: 4 })).toBe(2);
  expect(need({ adult: 32, had: 4, even: 16, peak: 20 })).toBe(5);
  expect(need({ adult: 32, had: 4, even: 16, peak: 60 })).toBe(8);
  expect(need({ adult: 16, had: 1, even: 8, peak: 1 })).toBe(1);
  // In a running tank no living body is under its own line, and a body's
  // share appears nowhere in it.
  const tank = world(5, { bud: true, founders: founders(low) });
  run(tank, 960 * 4);
  for (const m of tank.bodies as Body[]) {
    expect(m.oil).toBeGreaterThanOrEqual(need(m));
    expect(need({ ...m, share: 1 } as Body)).toBe(need({ ...m, share: 8 } as Body));
    expect(m.peak).toBeGreaterThanOrEqual(m.oil);
  }
});

it("changes the share and the number that does nothing only where the split can change, by one step either way, each on its own draw", () => {
  const steps = new Map<number, number>(),
    mocks = new Map<number, number>();
  let apart = 0,
    births = 0;
  const tank = world(6, {
    bud: true,
    founders: founders({ mouth: 6, share: 4, mock: 4 }),
    probe: {
      birth(p, c) {
        births++;
        steps.set(c.share - p.share, (steps.get(c.share - p.share) ?? 0) + 1);
        mocks.set(c.mock - p.mock, (mocks.get(c.mock - p.mock) ?? 0) + 1);
        if ((c.share !== p.share) !== (c.mock !== p.mock)) apart++;
      },
    },
  });
  run(tank, 960 * 6);
  // From the middle of the range both go up and down, and about one birth in 16 changes each.
  for (const seen of [steps, mocks]) {
    expect([...seen.keys()].sort((a, b) => a - b)).toEqual([-1, 0, 1]);
    for (const d of [-1, 1]) expect(seen.get(d)! / births).toBeGreaterThan(1 / 64);
    expect((seen.get(-1)! + seen.get(1)!) / births).toBeLessThan(1 / 8);
  }
  // One changes without the other far more often than both together.
  expect(apart).toBeGreaterThan(10);
  const still = world(6, { bud: true, mutate: false, founders: founders(low) });
  run(still, 960 * 3);
  expect((still.bodies as Body[]).every((m) => m.share === 2 && m.mock === 2 && m.mouth === 6)).toBe(true);
  const off = world(6, { founders: founders({ mouth: 6 }) });
  run(off, 960 * 3);
  expect((off.bodies as Body[]).every((m) => m.share === 8 && m.mock === 8)).toBe(true);
  expect((off.bodies as Body[]).some((m) => m.mouth !== 6)).toBe(true);
});

it("counts what a parent keeps of its own newborn apart from other bodies it swallows", () => {
  // Founders whose mouths fit their own 2-unit newborns.
  const kept = new Map<number, number>();
  let mine = false;
  const tank = world(8, {
    bud: true,
    mutate: false,
    founders: founders({ share: 2, mock: 2 }),
    probe: {
      bite: (b, kind, _at, _amount, victim) => void (mine = kind === "flesh" && victim?.parent === b.id),
      fed: (b, food, units) => void (food === 3 && mine && kept.set(b.id, (kept.get(b.id) ?? 0) + units)),
    },
  });
  run(tank, 960 * 2);
  expect([...kept.values()].reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
  for (const m of tank.bodies as Body[]) {
    expect(m.own).toBe(kept.get(m.id) ?? 0);
    expect(m.own).toBeLessThanOrEqual(m.life[3]);
  }
});

it("lets nothing with a mouth of 6 swallow anything at any size it lives at", () => {
  expect(feeding({ ...FOUNDER, ...low })).toBeLessThan(16);
  let bites = 0;
  const tank = world(9, { bud: true, mutate: false, founders: founders(low), probe: { bite: () => void bites++ } });
  run(tank, 960 * 3);
  expect(bites).toBe(0);
  expect(tank.bodies.length).toBeGreaterThan(100);
  expect((tank.bodies as Body[]).some((m) => m.kids > 2)).toBe(true);
});

it("makes the same tank from the same seed, a copy that goes the same way, and a frozen copy that hands every number down", () => {
  const a = world(11, { bud: true, founders: founders(low) }),
    b = world(11, { bud: true, founders: founders(low) });
  run(a, 960 * 2);
  run(b, 960 * 2);
  expect(a.hash()).toBe(b.hash());
  const copy = a.fork();
  let births = 0;
  const NUMBERS = ["adult", "pace", "mark", "mouth", "food", "small", "large", "up", "roam", "share", "mock"] as const;
  const frozen = a.fork(0, {
    mutate: false,
    probe: {
      birth(p, c) {
        births++;
        for (const k of NUMBERS) expect(c[k]).toBe(p[k]);
      },
    },
  });
  run(a, 960);
  run(copy, 960);
  run(frozen, 960);
  expect(copy.hash()).toBe(a.hash());
  copy.check();
  frozen.check();
  expect(births).toBeGreaterThan(50);
  const other = world(11, { bud: true });
  run(other, 960 * 3);
  expect(other.hash()).not.toBe(a.hash());
});
