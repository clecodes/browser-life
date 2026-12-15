// Round 10, Kin: no rule changes. These hold the last tank to that, and
// check the founders and the readings the panel counts with.
import { describe, expect, it } from "vitest";
import { FOUNDER, world, type Body, type Probe } from "../src/emergence/r10/model";
import { world as world9 } from "../src/emergence/r09/model";
import { eatsKin, way } from "../src/emergence/r10/ways";
import { DAY } from "../src/tidepool/water";

const days = (tank: { step(): void }, n: number) => {
  for (let i = 0; i < n * DAY; i++) tank.step();
};
const founders = (mouth: number) => [{ genome: { ...FOUNDER, mouth }, count: 160 }];
const veer = (seed: number, mouth: number, more: Record<string, unknown> = {}) => world(seed, { arm: "inert", bud: false, sink: 0, founders: founders(mouth), ...more });

describe("Kin", () => {
  it("is round 9's Veer tank when the founders are the usual ones", () => {
    const a = veer(7, FOUNDER.mouth),
      b = world9(7, { arm: "inert", bud: false, sink: 0 });
    days(a, 3);
    days(b, 3);
    expect(a.hash()).toBe(b.hash());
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

  it("never has a swallow from narrow founders with mutation off, and they live", () => {
    let swallowed = 0;
    const probe: Probe = { bite: (_b, _kind, _at, _amount, victim) => void (victim && swallowed++) };
    const tank = veer(3, 9, { mutate: false, probe });
    days(tank, 25);
    tank.check();
    const B = tank.bodies as Body[];
    expect(swallowed).toBe(0);
    expect(B.length).toBeGreaterThan(150);
    expect(B.every((m) => m.mouth === 9 && m.adult === FOUNDER.adult)).toBe(true);
    expect(B.some((m) => way(m) === 1)).toBe(false);
    expect(B.filter((m) => way(m) === 3).length).toBeGreaterThan(20);
  });

  it("holds the mouth still in `locked` and lets everything else move", () => {
    const locked = veer(3, 9, { fixed: ["mouth"] }),
      narrow = veer(3, 9);
    days(locked, 25);
    days(narrow, 25);
    const L = locked.bodies as Body[],
      N = narrow.bodies as Body[];
    expect(L.every((m) => m.mouth === 9)).toBe(true);
    expect(new Set(L.map((m) => m.adult)).size).toBeGreaterThan(1);
    expect(new Set(N.map((m) => m.mouth)).size).toBeGreaterThan(1);
  });

  it("calls every grown body with 8 units kept a hunter or a sipper, never a mix", () => {
    const tank = veer(5, FOUNDER.mouth);
    days(tank, 30);
    const B = tank.bodies as Body[];
    const read = B.map(way);
    expect(read.some((k) => k === 1)).toBe(true);
    expect(read.some((k) => k === 3)).toBe(true);
    expect(read.every((k) => k === 0 || k === 1 || k === 3)).toBe(true);
  });

  it("replays, and a copy with mutation off keeps the tank's bodies and stops changing them", () => {
    const a = veer(9, 9),
      b = veer(9, 9);
    days(a, 6);
    days(b, 6);
    expect(a.hash()).toBe(b.hash());
    const copy = a.fork(0, { mutate: false });
    expect(copy.state.mutate).toBe(false);
    const before = new Set((copy.bodies as Body[]).map((m) => m.adult * 16 + m.mouth));
    days(copy, 6);
    for (const m of copy.bodies as Body[]) expect(before.has(m.adult * 16 + m.mouth)).toBe(true);
    copy.check();
  });
});
