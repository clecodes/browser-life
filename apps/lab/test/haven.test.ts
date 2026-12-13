import { it, expect, describe } from "vitest";
import { GardenRun, field, phase, pose } from "../src/haven/garden.ts";
import { Tank } from "../src/haven/tank.ts";
import { Comparison } from "../src/haven/replay.ts";
import { copy, intervene } from "../src/haven/fork.ts";
import { Lee, WaterEffects, CAP, SHEAR, junctions } from "../src/haven/lee.ts";
import { water, STOCK } from "../src/wake/physics.ts";
import { edges, centre, N, shift, current } from "../src/wake/water.ts";
import { advance, observe } from "../src/wake/watch.ts";
import { stack } from "../src/wake/source.ts";
import { audit } from "../src/wake/audit.ts";

describe("Haven", () => {
  it("moves no water in the untreated Wake reference", () => {
    const t = new Tank({
      seed: 43,
      founders: "loose",
      effect: "bare",
      shear: 0,
    }).run(450);
    const w = observe(water(43, "flow", phase(43)));
    for (let i = 0; i < 450; i++) advance(w);
    expect(t.w).toEqual(w);
    expect(N).toBeLessThan(2000);
    expect(edges.length).toBeLessThan(10000);
  });
  it("tracks a delayed, finite field with both travelling and settled contributions", () => {
    const b = new Lee();
    b.emit(1, centre, 0, "broad");
    b.emit(2, centre, 0, "broad");
    const near = shift(centre, 0, 2);
    b.settle(2);
    expect(b.at(near)).toBe(0);
    b.settle(3);
    expect(b.at(near)).toBe(1);
    expect(b.erase(new Set([centre]), 1)).toBe(5);
    for (let t = 4; t < 163; t++) b.settle(t);
    expect(b.at(near)).toBe(1);
    for (let t = 163; t <= 168; t++) b.settle(t);
    expect(Math.max(...b.depth)).toBe(0);
  });
  it("holds occupied sites and budget fixed while exchanging junctions", () => {
    for (let turn = 0; turn < 12; turn++) {
      const forms = (["22", "33"] as const).map((k) =>
        pose(stack(k), centre, turn),
      );
      const occupied = (list: number[]) =>
        new Set(list.flatMap((k) => [edges[k].a, edges[k].b]));
      expect(occupied(forms[0]).size).toBe(24);
      expect(occupied(forms[0])).toEqual(occupied(forms[1]));
      const [a, b] = forms.map(junctions);
      expect([
        a.length,
        b.length,
        a.filter((i) => b.includes(i)).length,
      ]).toEqual([6, 6, 2]);
      for (let d = 0; d < 6; d++) {
        const fieldHere = field(
          { seed: turn, code: "22", garden: "home", effect: "all" },
          d,
          turn,
        );
        const before = fieldHere.depth.slice(),
          sorted = before.slice().sort();
        expect(before.reduce((s, x) => s + x, 0)).toBe(960);
        for (let k = 0; k < 6; k++) {
          fieldHere.rotate(shift(centre, d, 4));
          if (
            fieldHere.depth
              .slice()
              .sort()
              .some((v, i) => v !== sorted[i])
          )
            throw Error("Lost coverage");
        }
        expect(fieldHere.depth.every((v, i) => v === before[i])).toBe(true);
      }
    }
  });
  it("leaves the entire first launch untouched, and the field alone cannot rebuild", () => {
    const setup = {
      seed: 301,
      code: "22",
      garden: "home",
      effect: "shelter",
    } as const;
    const g = new GardenRun(setup).run(1);
    const other = new GardenRun({ ...setup, garden: "rival" }).run(1);
    expect(g.w).toEqual(other.w);
    expect(g.cover).toBe(6 * CAP);
    expect(other.cover).toBeLessThan(g.cover);
    expect(g.run().hit?.tick).toBe(102);
    expect(other.run().hit).toBeUndefined();
    expect(other.formed).toBe(g.formed);
    const silent = new GardenRun({ ...setup, silent: true }).run();
    expect([silent.formed, silent.packets]).toEqual([0, 0]);
  });
  it("gives strangers identical rules in equally deep water regardless of origin", () => {
    const a = new Lee(),
      b = new Lee(),
      s = water(5, "flow");
    const d = current(phase(5));
    for (let t = 1; t <= 6; t++) {
      a.emit(t, centre, d, 4);
      b.emit(t, shift(centre, d, 8), (d + 3) % 6, 4);
    }
    for (let t = 1; t <= 10; t++) {
      a.settle(t);
      b.settle(t);
    }
    expect(a.depth).toEqual(b.depth);
    const effects = [a, b].map((bed) => new WaterEffects(s, bed, "all", SHEAR));
    for (let e = 0; e < edges.length; e++) {
      if (
        effects[0].wear(e, 97) !== effects[1].wear(e, 97) ||
        effects[0].allowBare(e) !== effects[1].allowBare(e)
      )
        throw Error("Origin used");
    }
    for (let i = 0; i < N; i++)
      expect(effects[0].flow(i, shift(i, d))).toBe(
        effects[1].flow(i, shift(i, d)),
      );
  });
  it("forks at discharge without changing the competitor or the electrical state", () => {
    const t = new Tank({
      seed: 653,
      founders: "rivals",
      effect: "shelter",
    }).run(98);
    const fork = copy(t);
    expect(fork.effects.s).toBe(fork.w.sea);
    expect(fork.effects.bed).toBe(fork.bed);
    expect(intervene(fork, fork.writers[0].root!)).toBe(2940);
    expect(fork.w).toEqual(t.w);
    expect(fork.bed.depth).not.toEqual(t.bed.depth);
    t.run(460);
    fork.run(460);
    expect(t.writers.map((f) => f.descendants.length)).toEqual([1, 1]);
    expect(fork.writers.map((f) => f.descendants.length)).toEqual([0, 1]);
    const a = t.writers[0];
    expect(
      new Set([a.root!, ...a.descendants, ...a.third].flatMap((e) => e.grains))
        .size,
    ).toBe(72);
  });
  it("conserves every grain through combined competition and replay", () => {
    const t = new Tank({ seed: 912, founders: "rivals", effect: "all" });
    for (let k = 1; k <= 750; k++) {
      t.step();
      const a = audit(t.w.sea);
      expect(a.bound + a.cooling + a.loose).toBe(STOCK);
    }
    expect(t.effects.stayed * t.effects.moved).toBeGreaterThan(0);
    const c = new Comparison("duel");
    c.seek(182);
    const before = structuredClone(c.pair[1].w);
    c.seek(95);
    c.seek(182);
    expect(c.pair[1].w).toEqual(before);
    expect(c.trajectory.map((r) => r[182])).toEqual([27, 26]);
  });
  it("holds new emissions in common across selective erasures", () => {
    const c = new Comparison("fork", 1);
    expect(c.outcomes[1].hit).toBe(1166);
    const lost = new Comparison("fork", 2);
    expect(lost.outcomes[1].hit).toBeUndefined();
    lost.seek(1048);
    const alt = lost.pair[1] as Tank;
    expect(alt.effects.preserved!.intact.depth).toEqual(lost.pair[0].bed.depth);
    expect(alt.bed.depth).not.toEqual(lost.pair[0].bed.depth);
  }, 20000);
  it("replays a naturally formed structure and tests the same site after erasure", () => {
    const c = new Comparison("strand");
    c.seek(c.at);
    expect([c.removed, c.target.length]).toEqual([710, 13]);
    expect(c.outcomes[0]).toEqual({ hit: 4274, third: 4399 });
    expect(c.outcomes[1].hit).toBeUndefined();
  }, 20000);
});
