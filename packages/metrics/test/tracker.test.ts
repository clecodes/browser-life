import { describe, expect, it } from "vitest";
import { Tracker } from "@bl/metrics";

type Ev = { kind: "birth" | "death" | "fission" | "fusion" };

function comp(idx: number) {
  return { idx, cells: 4, mass: 1000, biomass: 1000, cx: idx, cy: 0, tile: 0, lineage: "1:1", purity: 1, mu: 60, sigma: 20 };
}
function census(step: number, labels: number[], idxs: number[]) {
  // deno-lint-ignore no-explicit-any
  return { step, labels: Int32Array.from(labels), components: idxs.map(comp), lineages: [], livingCells: 0 } as any;
}
const tally = (evs: Ev[]) => {
  const c = { birth: 0, death: 0, fission: 0, fusion: 0 };
  for (const e of evs) c[e.kind]++;
  return c;
};
// births (1 individual), fission (1 -> 2), fusion (2 -> 1), death (1 -> 0)
// The first census seeds no births, so it is empty and a component appears later.
const seq = () => [
  census(1, [-1, -1, -1, -1, -1, -1], []),
  census(2, [0, 0, 0, 0, -1, -1], [0]),
  census(3, [0, 0, 1, 1, -1, -1], [0, 1]),
  census(4, [0, 0, 0, 0, -1, -1], [0]),
  census(5, [-1, -1, -1, -1, -1, -1], []),
];

describe("Tracker event counts", () => {
  it("starts at zero", () => {
    expect(new Tracker().eventCounts()).toEqual({ birth: 0, death: 0, fission: 0, fusion: 0 });
  });

  it("matches the tally of the events update() returned", () => {
    const t = new Tracker();
    const all: Ev[] = [];
    for (const c of seq()) all.push(...t.update(c));
    const counts = t.eventCounts();
    for (const k of ["birth", "death", "fission", "fusion"] as const) expect(counts[k]).toBeGreaterThan(0);
    expect(t.eventCounts()).toEqual(tally(all));
  });

  it("returns a fresh object each call", () => {
    const t = new Tracker();
    t.update(seq()[0]);
    const a = t.eventCounts();
    const before = { ...a };
    a.birth += 99;
    expect(t.eventCounts()).toEqual(before);
  });

  it("round-trips through JSON and keeps counting identically", () => {
    const t = new Tracker();
    const [c1, c2, c3, c4] = seq();
    t.update(c1);
    t.update(c2);
    t.update(c3);
    const r = Tracker.fromJSON(t.toJSON());
    expect(r.eventCounts()).toEqual(t.eventCounts());
    expect(r.eventCounts().birth).toBeGreaterThan(0);
    t.update(c4);
    r.update(c4);
    expect(r.eventCounts()).toEqual(t.eventCounts());
    expect(r.toJSON()).toEqual(t.toJSON());
  });

  it("serialises counts equal to eventCounts()", () => {
    const t = new Tracker();
    for (const c of seq()) t.update(c);
    expect(t.toJSON().counts).toEqual(t.eventCounts());
  });

  it("serialises counts in a fixed key order, before and after a restore", () => {
    // The observer state is encoded into checkpoints under a digest, so key order is part of the bytes.
    const t = new Tracker();
    for (const c of seq()) t.update(c);
    const want = JSON.stringify({ birth: 1, death: 1, fission: 1, fusion: 1 });
    expect(JSON.stringify(t.toJSON().counts)).toBe(want);
    expect(JSON.stringify(Tracker.fromJSON(t.toJSON()).toJSON().counts)).toBe(want);
    expect(Object.keys(new Tracker().toJSON())).toEqual(["opt", "prevLabels", "prevIds", "nextId", "alive", "fissions", "fusions", "counts"]);
  });

  it("does not alias the saved state", () => {
    const t = new Tracker();
    const [c1, c2] = seq();
    t.update(c1);
    t.update(c2);
    const saved = t.toJSON();
    const snapshot = { ...saved.counts };
    const r = Tracker.fromJSON(saved);
    r.update(seq()[2]);
    expect(saved.counts).toEqual(snapshot);
  });
});
