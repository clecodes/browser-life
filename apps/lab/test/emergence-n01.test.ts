// The mirror arm, the first experiment after the ten rounds: no rule
// changes, and one new tank in which the mouth is the only inherited number
// that may change. These hold the new tank to that and hold the other two
// to being Kin's own. The tanks are started by the panel's own `tankOf`, so
// a change to an arm fails here.
import { describe, expect, it, vi } from "vitest";
import { FOUNDER, RANGE, type Body, type Genome, type Probe } from "../src/emergence/r10/model";
import { ARMS as KIN, tankOf as kinTank } from "../src/emergence/r10/arms";
import { ARMS, OTHERS, tankOf } from "../src/emergence/n01/arms";
import { DAY } from "../src/tidepool/water";

// These tests run whole tank days. On a busy machine one of them can take
// longer than the suite's minute, so they get five.
vi.setConfig({ testTimeout: 300_000 });

const days = (tank: { step(): void }, n: number) => {
  for (let i = 0; i < n * DAY; i++) tank.step();
};
const KEYS = Object.keys(FOUNDER) as (keyof Genome)[];
const genome = (m: Body) => KEYS.map((k) => m[k]).join(",");

describe("The mirror arm", () => {
  it("has the plan's three arms, and two of them are Kin's own", () => {
    expect(Object.keys(ARMS)).toEqual(["mirror", "narrow", "locked"]);
    expect(ARMS.narrow).toBe(KIN.narrow);
    expect(ARMS.locked).toBe(KIN.locked);
    expect(ARMS.mirror).toEqual({ mouth: 9, mutate: true, fixed: ["adult", "pace", "mark", "food", "small", "large", "up", "roam", "share", "mock"], copy: true });
    // Round 10's own list has not grown an arm.
    expect(Object.keys(KIN)).toEqual(["usual", "narrow", "locked", "still"]);
  });

  it("holds every inherited number the model has, but the mouth", () => {
    expect([...OTHERS].sort()).toEqual(
      Object.keys(RANGE)
        .filter((k) => k !== "mouth")
        .sort(),
    );
    expect([...OTHERS, "mouth"].sort()).toEqual([...KEYS].sort());
    // Kin's `locked` holds the one number `mirror` leaves free, and no other.
    expect(ARMS.locked.fixed).toEqual(["mouth"]);
  });

  it("starts `narrow` and `locked` as Kin does, and they stay Kin's tanks", () => {
    for (const arm of ["narrow", "locked"]) {
      const a = tankOf(7, arm),
        b = kinTank(7, arm);
      expect(a.hash()).toBe(b.hash());
      days(a, 3);
      days(b, 3);
      expect(a.hash()).toBe(b.hash());
    }
  });

  it("starts `mirror` from Kin's narrow founders: the same bodies in the same places", () => {
    const at = (t: { bodies: unknown }) => (t.bodies as Body[]).map((m) => [m.id, m.x, m.y, m.z, m.oil, genome(m)].join(":")).join("|");
    const mirror = tankOf(11, "mirror"),
      narrow = tankOf(11, "narrow");
    const B = mirror.bodies as Body[];
    expect(B.length).toBe(160);
    expect(new Set(B.map(genome)).size).toBe(1);
    expect(B[0].mouth).toBe(9);
    expect(at(mirror)).toBe(at(narrow));
    // The arm is part of what a tank is, so the two are not one tank.
    expect(mirror.hash()).not.toBe(narrow.hash());
  });

  it("moves the mouth in `mirror` and nothing else, in every child born in forty days", () => {
    const start: Genome = { ...FOUNDER, mouth: 9 };
    // The numbers that must not move, listed here from a body's own fields
    // and not from the arm's list, so a number missing from that list fails.
    const rest = KEYS.filter((k) => k !== "mouth");
    expect(rest.length).toBe(10);
    let births = 0,
      strays = 0;
    const probe: Probe = {
      birth(_p, child) {
        births++;
        if (rest.some((k) => child[k] !== start[k])) strays++;
      },
    };
    const tank = tankOf(3, "mirror", probe);
    days(tank, 40);
    tank.check();
    const B = tank.bodies as Body[];
    expect(births).toBeGreaterThan(500);
    expect(strays).toBe(0);
    for (const k of rest) expect(new Set(B.map((m) => m[k]))).toEqual(new Set([start[k]]));
    expect(new Set(B.map((m) => m.mouth)).size).toBeGreaterThan(1);
    // The same days with everything free do move the other numbers.
    const narrow = tankOf(3, "narrow");
    days(narrow, 25);
    for (const k of ["adult", "pace", "food", "up"] as const) expect(new Set((narrow.bodies as Body[]).map((m) => m[k])).size).toBeGreaterThan(1);
  });

  it("gives `mirror` and `narrow` the same luck: a mouth changes at the same births", () => {
    // Every draw is still made in an arm that holds numbers, so the first
    // birth at which a mouth changes is the same birth in both tanks, as
    // long as nothing else has changed before it. That is true of `mirror`
    // always, and of `narrow` until its first change of any kind.
    const first = (arm: string, seed: number) => {
      let found: { t: number; id: number; mouth: number } | null = null;
      const tank = tankOf(seed, arm, {
        birth(p, child) {
          if (!found && genome(child) !== genome(p)) found = { t: tank.t, id: child.id, mouth: child.mouth };
        },
      });
      for (let i = 0; i < 4 * DAY && !found; i++) tank.step();
      return found as { t: number; id: number; mouth: number } | null;
    };
    // `narrow`'s first change comes no later than `mirror`'s, and where it
    // is a change of the mouth it is `mirror`'s first change too: the same
    // child at the same tick with the same mouth. Seeds are tried until
    // three of that kind are found, so the equality is always tested.
    let same = 0;
    for (let seed = 1; seed <= 60 && same < 3; seed++) {
      const m = first("mirror", seed),
        n = first("narrow", seed);
      expect(m).not.toBeNull();
      expect(n).not.toBeNull();
      expect(m!.mouth).not.toBe(9);
      expect(n!.t).toBeLessThanOrEqual(m!.t);
      if (n!.mouth === 9) continue;
      expect(n).toEqual(m);
      same++;
    }
    expect(same).toBe(3);
  });

  it("replays, and a copy of `mirror` with mutation off is the same tank at the fork and breeds true after it", () => {
    const a = tankOf(9, "mirror"),
      b = tankOf(9, "mirror");
    days(a, 6);
    days(b, 6);
    expect(a.hash()).toBe(b.hash());
    // The same bodies in the same places, number for number, on the day of the fork.
    const at = (t: { bodies: unknown }) => (t.bodies as Body[]).map((m) => [m.id, m.x, m.y, m.z, m.oil, genome(m)].join(":")).join("|");
    const births: [Body, Body][] = [];
    const copy = a.fork(0, { mutate: false, probe: { birth: (p, child) => void births.push([p, child]) } });
    expect(copy.state.mutate).toBe(false);
    // The copy still holds what its tank held.
    expect(copy.state.fixed).toEqual(OTHERS);
    expect(a.state.fixed).toEqual(OTHERS);
    expect(at(copy)).toBe(at(a));
    days(copy, 6);
    expect(births.length).toBeGreaterThan(100);
    for (const [p, child] of births) expect(genome(child)).toBe(genome(p));
    copy.check();
    days(a, 6);
    expect(a.hash()).not.toBe(copy.hash());
  });
});
