import { describe, expect, it } from "vitest";
import type { Contacts } from "../src/programme/rounds/06.ts";
import { times } from "../src/programme/rhythm-types.ts";
import { PORTS, timing } from "../src/programme/timing.ts";
import { key, N } from "../src/wake/water.ts";

// Call the physical hooks in mobile's order. All energy comes from start().
// The fixture chooses contacts and binding draws instead of moving particles.
function tank(code = 0) {
  const v = () => new Int32Array(PORTS + 1);
  const c: Contacts = {
    east: v(),
    west: v(),
    birth: v(),
    weak: v(),
    pair: v(),
    pos: v(),
    grid: new Int32Array(N),
  };
  const hazard = new Int32Array(256);
  const timer = timing(1, "fixed" + code, hazard);
  const { rules, bed } = timer;
  rules.init(c);
  let now = 0;
  function to(t: number) {
    while (now < t) rules.start(++now);
  }
  function bind(u: number, b: number, draw = 0) {
    if (c.east[u] || c.west[b]) throw Error("Occupied port");
    if (!rules.accept(u, b, draw, 1)) return false;
    c.east[u] = b;
    c.west[b] = u;
    c.birth[u] = now;
    rules.joined(u, 0);
    return true;
  }
  function drop(u: number) {
    rules.drop(u);
    c.west[c.east[u]] = 0;
    c.east[u] = 0;
  }
  function addRung(u: number, b: number) {
    c.pair[u] = b;
    c.pair[b] = u;
    c.weak[u] = c.weak[b] = now;
  }
  function leave(u: number, n: number) {
    const spent = bed.charge[u] - n;
    if (spent && !bed.debit(u, spent)) throw Error("Short fixture");
  }
  to(1);
  return { c, to, bind, drop, addRung, leave, hazard, ...timer };
}

describe("Rhythm mobile charge", () => {
  it("refuses partial, fractional, empty-port and duplicate payments", () => {
    const x = tank();
    x.bind(1, 2);
    x.to(12);
    const q = x.bed.charge[1];
    expect(q).toBeGreaterThan(0);
    for (const n of [-1, 0, 1.5, q + 1]) expect(x.bed.debit(1, n)).toBe(false);
    expect(x.bed.debit(2, 1)).toBe(false);
    expect(x.bed.debit(1, q)).toBe(true);
    expect(x.bed.debit(1, 1)).toBe(false);
    expect(x.counters()).toMatchObject({
      spent: q,
      dose: q,
      stored: 0,
      lostCharge: q,
      residual: 0,
    });
  });

  it.each([
    [0, times[0][0]],
    [1, times[0][1]],
  ])("bills exactly the movement phases of pin %i", (code, length) => {
    const x = tank(code);
    x.bind(1, 2);
    x.to(40);
    const q = x.bed.charge[1];
    x.drop(1);
    // Seed 1's initial link deposits the remainder on site zero.
    expect(x.bed.rails.get(0)?.energy).toBe(q - 32);
    expect(x.bind(3, 4, 1)).toBe(true);
    expect(x.until[3]).toBe(40 + length);
    expect(x.counters()).toMatchObject({
      spent: 64,
      heldTicks: 0,
      uses: 1,
      repairPaid: 1,
    });
    for (let j = 1; j <= length; j++) {
      x.to(40 + j);
      expect(x.rules.held(3)).toBe(true);
      expect(x.counters().heldTicks).toBe(j);
    }
    x.to(41 + length);
    expect(x.rules.held(3)).toBe(false);
    expect(x.counters()).toMatchObject({
      spent: 64 + length,
      heldTicks: length,
      timingCost: 32 + length,
      residual: 0,
    });
  });

  it("bills a pin on the break tick and stops billing its replacement", () => {
    const x = tank(1);
    x.bind(1, 2);
    x.to(40);
    x.drop(1);
    expect(x.bind(3, 4, 1)).toBe(true);
    x.to(41);
    x.drop(3);
    expect(x.rules.held(3)).toBe(false);
    x.bind(3, 5);
    x.to(45);
    expect(x.counters()).toMatchObject({
      heldTicks: 1,
      repairPaid: 1,
      residual: 0,
    });
  });
});

describe("Rhythm repair reservations", () => {
  function reserve(code: number, amount = 32) {
    const x = tank(code);
    x.bind(1, 2);
    x.to(40);
    x.leave(1, amount);
    x.drop(1);
    return x;
  }
  it.each([
    [0, times[1][0]],
    [2, times[1][1]],
  ])(
    "repairs only the same facing ports on the scheduled tick for rule %i",
    (code, delay) => {
      const x = reserve(code);
      const due = 40 + delay;
      expect(x.retry[1]).toBe(due);
      expect(x.partner[1]).toBe(2);
      x.to(due - 1);
      expect(x.bind(1, 2, 1)).toBe(false);
      x.to(due);
      expect(x.bind(1, 3, 1)).toBe(false);
      expect(x.bind(4, 2, 1)).toBe(false);
      expect(x.bind(1, 2, 512)).toBe(true);
      expect(x.c.birth[1]).toBe(due);
      expect(x.repaired[1]).toBe(1);
      expect(x.partner[1]).toBe(0);
      expect(x.counters()).toMatchObject({
        repairs: 1,
        repairPaid: 1,
        timingCost: 32,
        uses: 0,
        residual: 0,
      });
    },
  );
  it("loses missed reservations, never grants short credit and counts only converted misses", () => {
    const short = reserve(0, 31);
    short.to(41);
    expect(short.bind(1, 2, 1)).toBe(false);
    expect(short.counters().repairPaid).toBe(0);
    const miss = reserve(0);
    miss.to(41);
    expect(miss.bind(1, 2, 513)).toBe(false);
    miss.to(42);
    expect(miss.bind(1, 2, 1)).toBe(false);
    expect(miss.partner[1]).toBe(0);
    const ordinary = reserve(0);
    ordinary.to(41);
    expect(ordinary.bind(1, 2)).toBe(true);
    for (const x of [miss, ordinary])
      expect(x.counters()).toMatchObject({
        repairs: 0,
        repairPaid: 1,
        residual: 0,
      });
  });
  it.each([
    [1, 3],
    [3, 2],
  ])("cancels after a replacement on either port (%i → %i)", (u, b) => {
    const x = reserve(2);
    x.to(41);
    x.bind(u, b);
    expect(x.retry[1]).toBe(0);
    x.to(42);
    x.drop(u);
    x.to(40 + times[1][1]);
    expect(x.bind(1, 2, 1)).toBe(false);
    expect(x.counters()).toMatchObject({
      repairPaid: 1,
      repairs: 0,
      timingCost: 32,
    });
  });
  it("uses paid repair before a second charge to a live rail", () => {
    const x = reserve(0, 96);
    x.to(41);
    const rail = x.bed.rails.get(0)!;
    const energy = rail.energy,
      spent = x.counters().spent;
    expect(x.bind(1, 2, 1)).toBe(true);
    expect(rail.energy).toBe(energy);
    expect(x.rules.held(1)).toBe(false);
    expect(x.counters()).toMatchObject({
      repairs: 1,
      spent,
      timingCost: 32,
      paid: 64,
      uses: 0,
      residual: 0,
    });
  });
});

describe("Rhythm weak contacts", () => {
  it("spends rung work before testing the same link for a repair reservation", () => {
    function repeat() {
      const x = tank();
      x.bind(1, 2);
      x.to(39 - times[2][0]);
      x.addRung(3, 1);
      x.to(38);
      x.leave(1, 32);
      x.to(39);
      expect(x.rung(0, 39, 1)).toBe(1024);
      expect(x.bed.charge[1]).toBeLessThan(32);
      x.drop(1);
      expect(x.retry[1]).toBe(0);
      const result = x.counters();
      expect(result).toMatchObject({
        cuts: 1,
        repairPaid: 0,
        timingCost: 8,
        residual: 0,
      });
      return result;
    }
    expect(repeat()).toEqual(repeat());
  });

  it.each([
    [0, times[2][0]],
    [4, times[2][1]],
  ])(
    "requires both continuous ages and retains the birth schedule for rule %i",
    (code, length) => {
      for (const rungFirst of [true, false]) {
        const x = tank(code);
        if (rungFirst) x.addRung(1, 3);
        else x.bind(1, 2);
        x.to(6);
        if (rungFirst) x.bind(1, 2);
        else x.addRung(1, 3);
        x.codes[1] ^= 4;
        x.to(6 + length - 1);
        expect(x.counters().cuts).toBe(0);
        x.to(6 + length);
        expect(x.rung(0, 6 + length, 1)).toBe(1024);
        expect(x.counters()).toMatchObject({
          cuts: 1,
          timingCost: 8,
          spent: 8,
          residual: 0,
        });
      }
    },
  );
  it("skips free losses and bills only the first mature, funded side in local priority", () => {
    // On grain 2 the eastern link is 2 and the western is 1.
    const due = 1 + times[2][0],
      order = [2, 1, 5, 4],
      toss = key(1, due, 12 * 4096 + 2) & 1023;
    for (const skip of [-1, 0, 1, 2, 3, 4]) {
      const x = tank();
      for (const u of order) x.bind(u, u + 1);
      x.addRung(5, 2);
      x.to(due - 1);
      for (const u of order.slice(0, Math.max(0, skip))) x.leave(u, 0);
      const free = skip === -1;
      x.hazard[due] = toss + Number(free);
      const paid = order[skip];
      const before = order.map((u) => x.bed.charge[u]);
      const dose = x.counters().dose;
      x.to(due);
      const light = (x.counters().dose - dose) / 4;
      expect(order.map((u) => x.bed.charge[u])).toEqual(
        before.map((q, i) => q + light - (order[i] === paid ? 8 : 0)),
      );
      expect(x.rung(0, due, 2)).toBe(paid ? 1024 : x.hazard[due]);
      expect(x.counters()).toMatchObject({
        cuts: +!!paid,
        timingCost: paid ? 8 : 0,
        residual: 0,
      });
    }
  });
});
