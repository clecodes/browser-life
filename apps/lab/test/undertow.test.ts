import { Replay } from "../src/undertow/replay.ts";
import { describe, expect, it } from "vitest";
import { Study as Succession } from "../src/succession/study.ts";
import { Study, measure, witnessed } from "../src/undertow/study.ts";
import { series, settings } from "../src/undertow/series.ts";
import { FORK, SWITCH } from "../src/undertow/tide.ts";

function state(u: Study) {
  const t = u.tide;
  return {
    sea: t.s,
    genes: t.bit,
    labels: t.variantId,
    until: t.until,
    shell: t.depth,
    samples: t.landed,
    votes: t.votes,
    actions: t.actions,
    costs: t.counts,
  };
}
describe("Undertow", () => {
  it("starts on the same physical trajectory as Succession and delays interventions", () => {
    const s = new Succession({ seed: 4 }).run(SWITCH).water.s;
    const u = new Study({ seed: 4 }).run(SWITCH);
    expect(u.tide.s.voltage).toEqual(s.voltage);
    expect(u.tide.s.grain).toEqual(s.grain);
    expect(u.tide.s.trace).toEqual(s.trace);
    expect(u.tide.actions).toHaveLength(0);
    expect(u.tide.mutations).toBeGreaterThan(0);
    expect(state(new Study(settings("main", "brace", 4)).run(SWITCH))).toEqual(
      state(u),
    );
  });
  it("freezes a common state before changing weather, cues or donor rules", () => {
    const u = new Study({ seed: 29 }).run(FORK);
    for (const name of ["invert", "RS", "alwaysR"]) {
      const v = new Study(settings("fork", name, 29)).run(FORK);
      expect(state(v)).toEqual(state(u));
      const mutations = v.tide.mutations;
      measure(v.run());
      expect(v.tide.mutations).toBe(mutations);
    }
  }, 15000);
  it("distinguishes an inherited choice from an unwilling partner or missing charge", () => {
    const u = new Study({ seed: 29 }).run(672);
    expect(u.tide.s.voltage[2415]).toBe(0);
    u.run(719);
    expect(u.tide.s.voltage[2415]).toBe(1);
    expect(witnessed(u).size).toBe(0);
    u.run(802);
    const [[build, pair]] = witnessed(u);
    expect(build.next).toBeUndefined();
    expect(pair.first).toMatchObject({
      tick: 672,
      rough: true,
      port: 2415,
      donor: { choice: 0, other: 1, inherited: true },
    });
    expect(pair.second).toMatchObject({
      tick: 719,
      rough: false,
      port: 2415,
      born: pair.first.born,
      donor: {
        edge: pair.first.donor.edge,
        label: pair.first.donor.label,
        choice: 1,
        other: 0,
      },
    });
    u.run(952);
    expect(build.next?.tick).toBe(952);
    expect(measure(u.run())).toEqual(measure(new Study({ seed: 29 }).run()));
  });
  it("tracks a distinct paid redirect through the two actual joint rims", () => {
    const u = new Study({ seed: 89 }).run(2184);
    const a = u.tide.actions.find((a) => a.tick === 2184 && a.from === 2139);
    expect(a).toMatchObject({ kind: "redirect", edge: 2135 });
    expect(u.tank.w.bonds.has(2139)).toBe(false);
    expect(u.tank.w.bonds.get(2135)?.born).toBe(2184);
    expect(measure(u.run(2255)).movedPairs).toBe(1);
  });
  it("keeps neutral mutations when payments are disabled and leaves ordinary binding available", () => {
    const u = new Study(settings("main", "blocked", 29)).run();
    const r = measure(u);
    expect(u.tide.counts.spent).toBe(0);
    expect(r.mutations).toBeGreaterThan(0);
    expect(r.deepest).toBeGreaterThan(3);
    expect(() => settings("fork", series.main[0], 1)).toThrow();
    expect(() => u.run(0)).toThrow();
  });
});

it("one wrong reading changes exactly one offer while preserving all history before it", () => {
  const base = new Replay({ seed: 9015 }, "single");
  const b = base.first!;
  expect(b).toMatchObject({
    tick: 567,
    port: 2723,
    donor: { edge: 3585, choice: 1 },
  });
  const changed = new Replay(
    { seed: 9015, misread: { tick: b.tick, port: b.port, edge: b.donor.edge } },
    "single",
  );
  base.seek(566);
  changed.seek(566);
  expect(state(base.current)).toEqual(state(changed.current));
  base.seek(567);
  changed.seek(567);
  expect(base.current.tide.s.voltage[b.port]).toBe(1);
  expect(changed.current.tide.s.voltage[b.port]).toBe(0);
  base.seek(2400);
  changed.seek(2400);
  expect([base, changed].map((r) => measure(r.current).rims)).toEqual([21, 3]);
}, 15000);
