import { expect, it } from "vitest";
import { END, type Transfer } from "../src/programme/rhythm-types";
import { founders, histogram } from "../src/programme/timing";
import { rhythm, transfers } from "../src/programme/rounds/12";
import { mobile, type Copy, type Contacts } from "../src/programme/rounds/06";
import { site } from "../src/wake/water";
import { relay } from "../src/programme/rounds/11";
const mid = END / 2;
function first(t: number): Transfer {
  return {
    depth: 1,
    ids: [1, 2, 3, 4, 5, 6],
    sequences: ["ABA", "BAB"],
    formed: t - 3,
    first: t - 5,
    released: t,
    previous: 0,
    parentCodes: [4, 3],
    childCodes: [4, 3],
    births: [t - 3, t - 5],
    parentBirths: [10, 11],
    repaired: [false, false],
    pinned: [false, false],
  };
}
function next(parent: Transfer, t: number, ids = [7, 8, 9]): Transfer {
  return {
    ...first(t),
    depth: 2,
    ids: [...parent.ids, ...ids],
    sequences: [...parent.sequences, "ABA"],
    parentBirths: parent.births,
    previous: parent.released,
  };
}

it("makes exactly balanced founders and reassigns the entire joint distribution deterministically", () => {
  const a = founders(7),
    b = founders(8);
  expect(histogram(a)).toEqual(Array(8).fill(48));
  expect(a).toEqual(founders(7, histogram(b)));
  expect(a).not.toEqual(b);
  const freq = [12, 0, 13, 9, 16, 4, 244, 86];
  expect(histogram(founders(7, freq))).toEqual(freq);
  expect(() => founders(7, [1, 2, 3])).toThrow();
});

it("gives one success per released product, even when that source releases two disjoint children", () => {
  const observer = transfers(),
    a = first(mid + 1);
  observer.add(a);
  observer.add(next(a, mid + 21));
  observer.add(next(a, mid + 45, [10, 11, 12]));
  expect(observer.metrics()).toEqual({
    repeatSource: 1,
    cohort: 3,
    again: 1,
    chance: 1 / 3,
  });
});

it("uses a complete follow up and distinguishes a repeated source from serial transmission", () => {
  const observer = transfers(),
    a = first(END - 384);
  observer.add(a);
  observer.add(next(a, END));
  expect(observer.metrics()).toEqual({
    repeatSource: 0,
    cohort: 1,
    again: 1,
    chance: 1,
  });
  for (const release of [mid, END - 383]) {
    const t = transfers(),
      b = first(release);
    t.add(b);
    t.add(next(b, release + 24));
    expect(t.metrics().again).toBe(0);
  }
  const t = transfers(),
    b = first(mid + 1);
  t.add(b);
  t.add(next(b, mid + 386));
  expect(t.metrics().again).toBe(0);
});

it("rejects the wrong identities, simultaneous reuse, a new bond stamp or a duplicate", () => {
  for (const fault of ["identity", "time", "stamp", "previous", "duplicate"]) {
    const obs = transfers(),
      a = first(mid + 1),
      child = next(a, mid + 30);
    obs.add(a);
    if (fault === "time") child.first = a.released;
    if (fault === "identity") child.ids[1] = 18;
    if (fault === "stamp") child.parentBirths = [a.births[0], mid + 9];
    if (fault === "previous") child.previous++;
    expect(() => obs.add(fault === "duplicate" ? a : child)).toThrow();
  }
});

// Hold two facing strands in place. Seed 8182 gives natural rungs by
// tick 5, no immediate re-dock on separation, and draws below 255 on
// the specified loss ticks. All bond births and detector state are mobile's.
function docking(fault: "none" | "source" | "child" | "reuse") {
  const copies: Copy[] = [];
  let c: Contacts;
  function place(lower: number[]) {
    c.grid.fill(0);
    for (const [h, row] of [
      lower,
      [4, 5, 6],
      [1, 2, 3, 7, 8, 9].filter((u) => !lower.includes(u)),
    ].entries())
      row.forEach(
        (u, i) => (c.grid[(c.pos[u] = site(i, 0, h === 2 ? 4 : h))] = u),
      );
  }
  const sim = mobile(8182, {
    n: 9,
    onCopy: (record) => copies.push(record),
    surface: {
      init(contacts) {
        c = contacts;
        place([1, 2, 3]);
      },
      start(t) {
        // Replace disassembled source material with identical fresh types.
        if (t === 10) place([fault === "reuse" ? 1 : 7, 8, 9]);
      },
      held: () => true,
      drop() {},
      joined() {},
      accept: (_u, _v, _draw, rate) => !!rate,
    },
    loss(t) {
      const rates = new Uint8Array(10);
      if (t === 6 && fault === "source") rates[1] = 255;
      if (t === 8 && fault === "child") rates[4] = 255;
      if (t === 9) rates[1] = rates[2] = 255;
      return rates;
    },
    backbone(u, _v, _paired, t) {
      if (t === 1 || t === 6) return +(u === 1 || u === 2);
      if (t === 5 || t === 8) return +(u === 4);
      if (t === 7) return +(u === 5);
      return +(t === 15);
    },
    rung: (_temp, t) => (t === 8 || t === 16 ? 1024 : 0),
  });
  function to(t: number) {
    while (sim.w.sea.t < t) sim.step();
    sim.check();
    return sim.extras!();
  }
  return { to, copies, contacts: c! };
}

it("rejects a source rebuilt at the same ports between the two child births", () => {
  const x = docking("source");
  expect(x.to(7)).toMatchObject({ early_docked: 1, early_eligible: 0 });
  expect(x.contacts.east[1]).toBe(2);
  expect(x.contacts.birth[1]).toBe(6);
  expect(x.contacts.birth[4]).toBe(5);
  expect(x.to(8).early_released).toBe(0);
  expect(x.copies).toEqual([]);
});

it("discards a pending child if its bond breaks and rebinds on the release tick", () => {
  const x = docking("child");
  expect(x.to(7)).toMatchObject({ early_eligible: 1, early_released: 0 });
  expect(x.to(8).early_released).toBe(0);
  expect(x.contacts.east[4]).toBe(5);
  expect(x.contacts.birth[4]).toBe(8);
  expect(x.contacts.pair[4]).toBe(0);
  expect(x.copies).toEqual([]);
});

it("recognises a serial release only when all three new grains are fresh", () => {
  for (const fault of ["none", "reuse"] as const) {
    const x = docking(fault);
    expect(x.to(8).early_exact).toBe(1);
    expect(x.copies[0]).toMatchObject({
      ids: [1, 2, 3, 4, 5, 6],
      first: 5,
      formed: 7,
      released: 8,
    });
    const fresh = fault === "none";
    expect(x.to(15)).toMatchObject({
      early_docked: 2,
      early_eligible: fresh ? 2 : 1,
    });
    expect(x.contacts.east[fresh ? 7 : 1]).toBe(8);
    expect(x.to(16).early_serial).toBe(+fresh);
    expect(x.copies).toHaveLength(fresh ? 2 : 1);
    if (fresh)
      expect(x.copies[1]).toMatchObject({
        ids: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        depth: 2,
        previous: 8,
        released: 16,
      });
  }
});

it("replays the same mobile states, charges, contacts and verified births with sparse display updates", () => {
  const full = rhythm(8, "evolve"),
    sampled = rhythm(8, "evolve", 48);
  for (let t = 1; t <= 768; t++) {
    full.step();
    sampled.step();
    if (t % 48 === 0) {
      expect(sampled.w.bonds).toEqual(full.w.bonds);
      expect(sampled.w.sea.grain).toEqual(full.w.sea.grain);
    }
  }
  full.check();
  sampled.check();
  expect(full.history).toEqual(sampled.history);
  expect(
    full.history.find((x) => x.released === 338 && x.depth === 2)?.ids,
  ).toEqual([132, 371, 365, 13, 172, 360, 368, 257, 27]);
  expect(sampled.codes).toEqual(full.codes);
  expect(sampled.charge).toEqual(full.charge);
  expect(sampled.extras()).toEqual(full.extras());
}, 15000);

it("keeps the Relay benchmark physically identical and ignores the dormant register", () => {
  const g = rhythm(3, "relay", 48),
    legacy = relay(3, "intact");
  for (let tick = 1; tick <= 960; tick++) {
    g.step();
    legacy.step();
  }
  expect(g.w.bonds).toEqual(legacy.w.bonds);
  expect(g.rails).toEqual(legacy.rails);
  expect(g.extras().timingCost).toBe(0);
  const previous = legacy.extras!();
  for (const name of [
    "dose",
    "stored",
    "spent",
    "lostCharge",
    "early_exact",
    "early_serial",
  ])
    expect(g.extras()[name]).toBe(previous[name]);
}, 15000);

it("clones, shuffles and mutates under separate policies while accounting for all register changes", () => {
  for (const arm of [
    "clone",
    "random",
    "shuffle",
    "fixed6",
    "frozen",
    "evolve",
  ]) {
    const g = rhythm(5, arm, 48);
    const initial = g.codes.slice();
    for (let i = 1; i <= 768; i++) g.step();
    const a = g.extras();
    if (["fixed6", "frozen"].includes(arm)) {
      expect(a.writes).toBe(0);
      expect(g.codes).toEqual(initial);
    } else {
      expect(a.writes).toBeGreaterThan(0);
      if (arm === "clone") {
        expect(a.mutations).toBe(0);
        expect(a.matches).toBe(a.writes);
      }
      if (arm === "evolve") {
        expect(a.mutations).toBeGreaterThan(0);
        expect(a.matches + a.mutations).toBe(a.writes);
      }
      for (const name of ["H", "R", "L"]) {
        expect(a["selection" + name] + a["mutation" + name] + 0.5).toBeCloseTo(
          a["long" + name],
          12,
        );
        expect(a["donor" + name] + a["retention" + name]).toBeCloseTo(
          a["selection" + name],
          12,
        );
      }
    }
    g.check();
  }
}, 20000);

it("the isolated change in L breaks one rung earlier, leaving the final separation unchanged", () => {
  for (const omit of [false, true]) {
    const g = rhythm(
      7,
      "evolve",
      48,
      omit ? { tick: 8928, port: 367 } : undefined,
    );
    for (let t = 1; t <= 8978; t++) {
      g.step();
      if (t === 8952) {
        expect(g.codes[367]).toBe(omit ? 5 : 1);
        expect([367, 4, 358].map((i) => g.contacts.pair[i])).toEqual([
          omit ? 116 : 0,
          281,
          253,
        ]);
      }
    }
    expect(
      g.history.some(
        (x) =>
          x.depth === 2 &&
          x.released === 8978 &&
          x.ids.slice(-3).join() === "367,4,358",
      ),
    ).toBe(true);
    g.check();
  }
}, 30000);

it("follows three consecutive releases using twelve distinct grains in the fixed 011 example", () => {
  const g = rhythm(32023, "fixed6", 48);
  for (let t = 1; t <= 548; t++) g.step();
  g.check();
  let child = g.history.find((e) => e.depth === 3 && e.released === 548)!;
  expect(child.sequences).toEqual(["BBA", "AAB", "BBA", "AAB"]);
  expect(new Set(child.ids).size).toBe(12);
  for (const previous of [344, 150]) {
    expect(child.previous).toBe(previous);
    const source = g.history.find(
      (e) =>
        e.released === previous &&
        e.ids.join() === child.ids.slice(0, -3).join(),
    )!;
    expect(source.births).toEqual(child.parentBirths);
    expect(Math.min(...child.births)).toBeGreaterThan(previous);
    child = source;
  }
  expect(g.extras().writes).toBe(0);
});
