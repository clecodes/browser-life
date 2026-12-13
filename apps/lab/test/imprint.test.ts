import { describe, expect, it } from "vitest";
import { Study, measure, witnesses } from "../src/imprint/study.ts";
import { series, settings } from "../src/imprint/series.ts";
import { Tape, preset } from "../src/imprint/replay.ts";
import { target } from "../src/imprint/lens.ts";

describe("Imprint experimental controls", () => {
  it("keeps all forks identical through the shared past", () => {
    const baseline = new Study({ seed: 3 }).run(1200);
    const before = baseline.tide;
    for (const group of ["fork", "relearn"] as const) {
      for (const arm of series[group]) {
        const run = new Study(settings(group, arm, 3)).run(1200);
        expect(run.tide.births).toEqual(before.births);
        expect(run.tide.probes).toEqual(before.probes);
        expect(run.tide.s.voltage).toEqual(before.s.voltage);
        expect(measure(run).first).toBe(0);
      }
    }
  }, 20000);
  it("replays the same surveys in segments and in the browser observer", () => {
    const cfg = preset("wrong"),
      run = new Study(cfg).run(1190).run(1200).run(1206).run();
    const tape = new Tape(cfg, "wrong");
    const final = measure(run);
    expect(measure(tape.run)).toEqual(final);
    expect(tape.scores[1200].first).toBe(0);
    expect(tape.scores[2400]).toMatchObject({
      first: final.first,
      hits: final.correct,
      carriers: final.carriers,
      changed: final.changed,
      rims: final.rims,
      lost: final.lost,
      paid: final.paid,
    });
    const { b, initial } = tape.story!;
    expect(initial.predicted).not.toBe(initial.rough);
    expect(b.received).toBe(1);
    expect(
      run.tide.probes
        .filter((p) => p.edge === b.edge && p.born === b.tick && p.learned)
        .slice(0, 2)
        .map((p) => p.after),
    ).toEqual([0, -1]);
    expect(target(tape, b.launch - 1)).toEqual({
      edge: b.parent,
      born: b.parentBorn,
    });
    expect(target(tape, b.launch)).toBeUndefined();
    expect(target(tape, b.tick)).toEqual({ edge: b.edge, born: b.tick });
    expect(target(tape, tape.story!.child.event.tick)).toBeUndefined();
  });
  it.each(["early", "build"] as const)(
    "checks the %s payment by clearing one received value",
    (name) => {
      const cfg = preset(name),
        tape = new Tape(cfg, name);
      const { b, obs, initial, bid, child } = tape.story!;
      const blank = new Tape(
        { ...cfg, reset: { edge: b.edge, tick: b.tick } },
        undefined,
        tape.story,
      );
      expect(obs[0].weight).toBe(0);
      expect(b.received).not.toBe(0);
      expect(initial.predicted).toBe(initial.rough);
      expect(blank.story!.initial.predicted).toBe(initial.zero);
      expect(blank.story!.bid).toMatchObject({
        tick: bid!.tick,
        edge: bid!.edge,
        age: bid!.age,
        port: bid!.port,
        choice: 0,
        pivotal: true,
      });
      expect(bid!.choice).toBe(1);
      expect(tape.scores[bid!.tick].paid - blank.scores[bid!.tick].paid).toBe(
        1,
      );
      expect(blank.story!.child.event.tick).toBe(child.event.tick);
      expect(
        witnesses(blank.run).some(
          (w) => w.b.edge === b.edge && w.b.tick === b.tick,
        ),
      ).toBe(false);
      if (name === "early") {
        expect(tape.portEvents.map((a) => a.kind)).toEqual([
          "brace",
          "hit",
          "hit",
          "hit",
        ]);
        expect(blank.portEvents[0].tick - bid!.tick).toBe(75);
      } else
        expect(tape.portEvents[0]).toMatchObject({
          kind: "shear",
          tick: bid!.tick + 1,
        });
    },
  );
  it("retains zero and missing predictions, and never lets a neutral bit change dynamics", () => {
    const late = new Study({ seed: 2, mode: "erase" }).run();
    const control = new Study({ seed: 2, mode: "neutral" }).run();
    const a = measure(late),
      b = measure(control);
    expect(a.first).toBeGreaterThan(0);
    expect(a.correct).toBe(a.zero);
    expect(b.carriers).toBe(0);
    expect(b.depth).not.toEqual(a.depth);
    expect({ ...b, depth: a.depth }).toEqual(a);
    expect(() => late.run(2401)).toThrow();
    expect(() => settings("relearn", "neutral", 3)).toThrow();
  });
});
