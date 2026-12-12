import { describe, expect, it } from "vitest";
import {
  balance,
  LIFE,
  liquid,
  solid,
  step,
  STOCK,
} from "../src/nacre/kernel.ts";
import { faces, links, sites, origin, relocate } from "../src/nacre/lattice.ts";
import { inspect, pairsOf, read } from "../src/nacre/graph.ts";
import { tidepool } from "../src/nacre/source.ts";
import {
  advance,
  alter,
  done,
  EMPTY,
  experiment,
  passage,
  PERIOD,
  pose,
  residual,
  specimen,
  stage,
  WRITE,
  type Trial,
} from "../src/nacre/protocol.ts";
import { Playback } from "../src/nacre/run.ts";
import { compare, lift, openWater } from "../src/nacre/water.ts";
import { END, recovered, replacement, update } from "../src/nacre/after.ts";

function untilEmpty(w: Trial) {
  for (let i = 0; i <= WRITE; i++) advance(w);
  expect(stage(w)).toBe("drain");
}
const histogram = (a: Uint16Array) => Array.from(a).sort((x, y) => x - y);

describe("Nacre", () => {
  it("reads the old Tidepool graph and separates a rival with the same occupancy, degrees and size", () => {
    expect(tidepool()).toBe("22");
    const a = specimen("22"),
      b = specimen("33");
    expect(a.degree.map((n) => Number(n > 0))).toEqual(
      b.degree.map((n) => Number(n > 0)),
    );
    expect(a.degree.slice().sort()).toEqual(b.degree.slice().sort());
    for (const code of ["22", "33", "2", "3", "23", "32"]) {
      const pairs = pairsOf(specimen(code, pose(3, 2)).bonds);
      const expected = code === "32" ? "23" : code;
      expect(
        read(pairs.reverse().map(([u, v]) => [900 - v, 900 - u])).code,
      ).toBe(expected);
      expect(read([...pairs, [901, 902]]).code).toBeNull();
      expect(read(pairs.slice(1)).code).toBeNull();
    }
  });

  it("stores a finite shared field, with equal budgets and different layouts after transport", () => {
    expect([sites.length, links.length, faces.length]).toEqual([
      366, 1241, 1356,
    ]);
    expect(
      faces.every(
        (f) => f.edges.length === f.corners.length && f.edges.length >= 3,
      ),
    ).toBe(true);
    const traces = ["22", "33"].map((code) => {
      const s = specimen(code);
      for (let i = 0; i < WRITE; i++) step(s, "print");
      const p = pose(2, 1),
        { moved, clipped } = relocate(s.trace, origin, p);
      expect(clipped).toBe(0);
      expect(relocate(moved, p, origin).moved).toEqual(s.trace);
      expect(new Set(moved)).toEqual(new Set([0, LIFE]));
      for (let i = 0; i < LIFE; i++) step(s, "drain");
      expect(s.trace.some(Boolean)).toBe(false);
      return moved;
    });
    expect(traces[0]).not.toEqual(traces[1]);
    expect(histogram(traces[0])).toEqual(histogram(traces[1]));
  });

  it("retires all matter, washes before rewriting, and accounts for every grain every tick", () => {
    const w = experiment("22", 1);
    let empty = 0;
    while (!done(w)) {
      advance(w);
      expect(residual(w)).toBe(0);
      if (stage(w) === "drain") {
        empty++;
        expect([
          w.bed.units,
          solid(w.bed),
          liquid(w.bed),
          w.bed.born,
          w.bed.lost,
        ]).toEqual([0, 0, 0, 0, 0]);
        expect(w.spent).toBe(24 + w.round * STOCK);
        expect(w.bed.trace.some(Boolean)).toBe(true);
      }
      if (stage(w) === "stand") expect(w.bed.trace.some(Boolean)).toBe(false);
    }
    expect(empty).toBe(2 * EMPTY);
    expect(w.sealed).toBe(0);
    expect(() => passage(w)).toThrow("No unused stock");
  });

  it("swapping only charge swaps the entire subsequent state", () => {
    const a = experiment("22", 11),
      b = experiment("33", 11);
    untilEmpty(a);
    untilEmpty(b);
    a.bed.trace.set(b.bed.trace);
    while (!done(a)) {
      advance(a);
      advance(b);
    }
    expect(a).toEqual(b);
  });

  it("distinguishes rearrangement from erasure and checks that delay fully erases", () => {
    const [moved, turned, shuffled, erased, delayed] = (
      ["move", "turn", "scramble", "blank", "delay"] as const
    ).map((m) => {
      const w = experiment("22", 1, m);
      untilEmpty(w);
      return w;
    });
    for (const w of [turned, shuffled]) {
      expect(w.bed.trace).not.toEqual(moved.bed.trace);
      expect(histogram(w.bed.trace)).toEqual(histogram(moved.bed.trace));
    }
    for (const w of [moved, turned, shuffled, erased, delayed]) {
      passage(w);
      passage(w);
    }
    expect(inspect(turned.bed.bonds).code).toBe("23");
    expect(inspect(moved.bed.bonds).code).toBe("22");
    expect(inspect(shuffled.bed.bonds).code).toBeNull();
    expect(erased.bed).toEqual(delayed.bed);
  });

  it("a changed bridge propagates twice and seeking or undoing never leaks a future", () => {
    const p = new Playback(experiment("22", 1, "move", 3));
    p.seek(p.end);
    const sham = structuredClone(p.state);
    expect(inspect(sham.bed.bonds).code).toBe("22");
    p.toggle();
    expect(p.now).toBe(PERIOD);
    expect(p.recorded(2)).toBeUndefined();
    expect(alter(p.state.bed, p.state.at)).toBe(false);
    p.seek(p.end);
    for (let i = 1; i <= 3; i++)
      expect(inspect(p.recorded(i)!.bed.bonds).code).toBe("23");
    const result = structuredClone(p.state);
    p.seek(PERIOD - 1);
    p.seek(p.end);
    expect(p.state).toEqual(result);
    p.toggle();
    p.seek(p.end);
    expect(p.state).toEqual(sham);
  });

  it("tests the entire spontaneous network against a clean substrate at the same position", () => {
    const s = openWater(59, 400);
    expect(s.trace.some(Boolean)).toBe(true);
    const w = lift(s, 59);
    expect(w.bed.trace.some(Boolean)).toBe(false);
    const g = structuredClone(w);
    g.glass = true;
    for (const t of [g, w]) {
      passage(t);
      passage(t);
    }
    expect(compare(s.bonds, g.bed.bonds)).toEqual([36, 36, 36]);
    expect(compare(s.bonds, w.bed.bonds)).toEqual([36, 29, 29]);
    const shuffle = lift(s, 59, "scramble");
    untilEmpty(shuffle);
    expect(shuffle.at).toEqual(origin);
  });

  it("replaces an unprimed tank directly, leaving only its charge and the common clock", () => {
    const s = openWater(102, 400);
    const counts = (["intact", "shuffled", "none"] as const).map((mode) => {
      let bed = replacement(s, mode);
      expect(bed.time).toBe(400);
      if (mode !== "none")
        expect(histogram(bed.trace)).toEqual(histogram(s.trace));
      expect(bed.trace).not.toBe(s.trace);
      for (let t = 1; t <= END; t++) {
        bed = update(bed, 102, t);
        expect(bed.units).toBe(t <= EMPTY ? 0 : STOCK);
        expect(balance(bed)).toBe(0);
      }
      return recovered(s, bed);
    });
    expect(counts[0]).toEqual({
      original: 22,
      built: 28,
      recovered: 13,
      pairs: 13,
      joined: 7,
    });
    expect(counts[1]).toEqual({
      original: 22,
      built: 9,
      recovered: 0,
      pairs: 13,
      joined: 0,
    });
    expect(counts[2].recovered).toBe(0);
  });
});
