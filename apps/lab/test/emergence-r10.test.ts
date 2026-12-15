// Round 10, Kin: no rule changes. These hold the last tank to that, and
// check the founders and the readings the panel counts with. The tanks are
// started by the panel's own `tankOf`, so a change to an arm fails here.
import { describe, expect, it, vi } from "vitest";
import { FOUNDER, type Body, type Genome, type Probe } from "../src/emergence/r10/model";
import { world as world9 } from "../src/emergence/r09/model";
import { ARMS, tankOf } from "../src/emergence/r10/arms";
import { eatsKin, keptOf, way } from "../src/emergence/r10/ways";
import { DAY } from "../src/tidepool/water";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const days = (tank: { step(): void }, n: number) => {
  for (let i = 0; i < n * DAY; i++) tank.step();
};
const KEYS = Object.keys(FOUNDER) as (keyof Genome)[];
const genome = (m: Body) => KEYS.map((k) => m[k]).join(",");

describe("Kin", () => {
  it("has the plan's four arms", () => {
    expect(ARMS).toEqual({
      usual: { mouth: 11, mutate: true, fixed: [], copy: true },
      narrow: { mouth: 9, mutate: true, fixed: [], copy: true },
      locked: { mouth: 9, mutate: true, fixed: ["mouth"], copy: true },
      still: { mouth: 9, mutate: false, fixed: [], copy: false },
    });
    expect(FOUNDER.mouth).toBe(11);
  });

  it("is round 9's Veer tank when the founders are the usual ones", () => {
    const a = tankOf(7, "usual"),
      b = world9(7, { arm: "inert", bud: false, sink: 0 });
    days(a, 3);
    days(b, 3);
    expect(a.hash()).toBe(b.hash());
  });

  it("starts every arm from 160 founders of one genome with the arm's mouth", () => {
    for (const arm of Object.keys(ARMS)) {
      const B = tankOf(11, arm).bodies as Body[];
      expect(B.length).toBe(160);
      expect(new Set(B.map(genome)).size).toBe(1);
      expect(B[0].mouth).toBe(ARMS[arm].mouth);
      expect(B[0].adult).toBe(FOUNDER.adult);
    }
  });

  it("reads from the model's tables which founders can swallow their own kind", () => {
    expect(eatsKin({ adult: 16, mouth: 11 })).toBe(true);
    expect(eatsKin({ adult: 16, mouth: 12 })).toBe(true);
    for (const mouth of [7, 8, 9, 10]) expect(eatsKin({ adult: 16, mouth })).toBe(false);
    // With a mouth of 9 no dividing size lets a body swallow another with its
    // own inherited numbers: the smallest of its kind grows as it does. A
    // hunter with that mouth has to be a large line swallowing a smaller one.
    for (let adult = 8; adult <= 120; adult += 2) expect(eatsKin({ adult, mouth: 9 })).toBe(false);
  });

  it("never has a swallow in `still`, of young or of anyone, and the tank lives", () => {
    let swallowed = 0,
      births = 0;
    const probe: Probe = { bite: (_b, _kind, _at, _amount, victim) => void (victim && swallowed++), birth: () => void births++ };
    const tank = tankOf(3, "still", probe);
    days(tank, 25);
    tank.check();
    const B = tank.bodies as Body[];
    expect(births).toBeGreaterThan(500);
    expect(swallowed).toBe(0);
    expect(B.length).toBeGreaterThan(150);
    expect(new Set(B.map(genome)).size).toBe(1);
    expect(B[0].mouth).toBe(9);
    expect(B.some((m) => way(m) === 1)).toBe(false);
    expect(B.filter((m) => way(m) === 3).length).toBeGreaterThan(20);
  });

  it("holds the mouth still in `locked` and lets everything else move; `narrow` moves the mouth too", () => {
    const locked = tankOf(3, "locked"),
      narrow = tankOf(3, "narrow");
    days(locked, 25);
    days(narrow, 25);
    const L = locked.bodies as Body[],
      N = narrow.bodies as Body[];
    expect(L.every((m) => m.mouth === 9)).toBe(true);
    for (const k of ["adult", "pace", "food", "up"] as const) expect(new Set(L.map((m) => m[k])).size).toBeGreaterThan(1);
    expect(new Set(N.map((m) => m.mouth)).size).toBeGreaterThan(1);
  });

  it("calls every grown body with 8 units kept a hunter or a sipper, and nobody else anything", () => {
    const tank = tankOf(5, "usual");
    days(tank, 30);
    const B = tank.bodies as Body[];
    let hunters = 0,
      sippers = 0;
    for (const m of B) {
      const k = way(m);
      const counted = m.kids > 0 && keptOf(m) >= 8;
      // Worked out apart from `way`: the share of kept oil from bodies not its own young.
      const flesh = m.life[3] - m.own;
      expect(k).toBe(!counted ? 0 : 5 * flesh >= keptOf(m) ? 1 : 3);
      if (k === 1) hunters++;
      if (k === 3) sippers++;
    }
    expect(hunters).toBeGreaterThan(5);
    expect(sippers).toBeGreaterThan(20);
  });

  it("replays, and a copy with mutation off is the same tank at the fork and breeds true after it", () => {
    const a = tankOf(9, "narrow"),
      b = tankOf(9, "narrow");
    days(a, 6);
    days(b, 6);
    expect(a.hash()).toBe(b.hash());
    const copy = a.fork(0, { mutate: false });
    expect(copy.state.mutate).toBe(false);
    // The same bodies, number for number, on the day of the fork.
    const at = (t: { bodies: unknown }) => (t.bodies as Body[]).map((m) => m.id + ":" + m.oil + ":" + genome(m)).join("|");
    expect(at(copy)).toBe(at(a));
    // Run on with mutation on: the tank's own future. The copy's differs.
    const before = new Map((copy.bodies as Body[]).map((m) => [m.id, genome(m)]));
    const births: [Body, Body][] = [];
    const bred = a.fork(0, { mutate: false, probe: { birth: (p, child) => void births.push([p, child]) } });
    days(bred, 6);
    expect(births.length).toBeGreaterThan(100);
    // Every child born in the copy has its parent's inherited numbers exactly.
    for (const [p, child] of births) expect(genome(child)).toBe(genome(p));
    for (const m of bred.bodies as Body[]) if (before.has(m.id)) expect(genome(m)).toBe(before.get(m.id));
    bred.check();
    days(a, 6);
    expect(a.hash()).not.toBe(bred.hash());
  });
});
