import { expect, it, describe } from "vitest";
import { audit } from "../src/wake/audit.ts";
import { N, points, edges, patches, shift, link } from "../src/wake/water.ts";
import { LIFE, RANGE, STOCK, tick } from "../src/wake/physics.ts";
import { start, stack } from "../src/wake/source.ts";
import {
  advance,
  experiment,
  changeBridge,
  triple,
  graph,
} from "../src/wake/watch.ts";
import {
  route,
  to,
  intervene,
  make,
  same,
  findLoose,
} from "../src/wake/measure.ts";
import { Replay } from "../src/wake/replay.ts";
const setup = { source: "22", seed: 1, policy: "flow", phase: 0 } as const;

describe("Wake", () => {
  it("translates shared patches through both periodic seams", () => {
    expect([N, edges.length, patches.length]).toEqual([1296, 4968, 5832]);
    let defects = 0;
    for (const [j, p] of patches.entries())
      for (const [d, f] of p.next.entries()) {
        const q = patches[f];
        if (
          q.next[(d + 3) % 6] !== j ||
          !p.edges.every((k) => {
            const { a, b } = edges[k];
            return q.edges.includes(link(shift(a, d), shift(b, d)));
          })
        )
          defects++;
      }
    expect(defects).toBe(0);
    expect(points.every((p) => p.edges.length >= 7)).toBe(true);
  });
  it("tracks every identity through dissolution, recovery and reassembly without observer feedback", () => {
    const s = start(1),
      w = experiment(1);
    for (let t = 1; t <= 455; t++) {
      tick(s);
      advance(w);
      const { loose, bound, cooling } = audit(s);
      expect(loose + bound + cooling).toBe(STOCK);
      if (t === 94) {
        expect(bound).toBe(0);
        expect(cooling).toBe(24);
        expect(s.packets.length).toBe(228);
      }
      if (t === 97) expect(s.active.size).toBe(0);
      if (t === 98) expect(s.active.size).toBeGreaterThan(0);
      if (t === 138) expect(s.active.size).toBe(0);
    }
    expect(s).toEqual(w.sea);
  });
  it("releases from local excitation even under constant forcing, independently of pulse traversal order", () => {
    const w = experiment(1, "22", "steady");
    const a = to(w, 110).records.find((r) => r.code === "22")!;
    expect(a.tick).toBeGreaterThan(94);
    const s = start(1, "22", "steady");
    for (const e of s.bonded) s.voltage[e] += 290;
    const other = structuredClone(s);
    other.bonded = new Set([...s.bonded].reverse());
    let found = 0;
    for (let i = 1; i < a.tick; i++) {
      const p = tick(s),
        q = tick(other);
      if (p.flashes.length) {
        found = i;
        expect(q.flashes.sort((x, y) => x.e - y.e)).toEqual(
          p.flashes.sort((x, y) => x.e - y.e),
        );
        break;
      }
    }
    expect(found).toBeGreaterThan(0);
    expect(found).toBeLessThan(a.tick);
  });
  it("observes a fork and a fresh relay, requiring disjoint material and expired signals", () => {
    const w = to(make(setup), 460);
    const { a, bs, cs, fork } = route(w.records, "22");
    expect(fork).toBe(true);
    expect(bs).toHaveLength(2);
    const b = bs[0],
      c = cs.find((e) => e.parent === b.id)!;
    expect([a!.tick, b.tick, c.tick]).toEqual([94, 202, 338]);
    expect(new Set([...a!.grains, ...b.grains, ...c.grains]).size).toBe(72);
    expect(c.first - a!.tick).toBeGreaterThan(LIFE + RANGE);
    expect(triple(a!, b, { ...c, grains: [a!.grains[0]] })).toBe(false);
    for (const e of [a!, b, c]) expect(graph(e.edges).code).toBe("22");
  });
  it("rejects a mixed source without perturbing any physical degree of freedom", () => {
    const w = to(make(setup), 94);
    const clean = structuredClone(w);
    for (const v of w.marks.values()) v.push({ ...v[0], from: 999 });
    to(w, 220);
    to(clean, 220);
    expect(w.sea).toEqual(clean.sea);
    expect(route(w.records, "22").bs).toHaveLength(0);
    expect(route(clean.records, "22").bs).toHaveLength(2);
  });
  it("holds the chamber fixed when just one bridge moves", () => {
    const w = to(make(setup), 201),
      prior = structuredClone(w.sea);
    expect(changeBridge(w, 46)).toBe(true);
    expect(w.sea.grain).toEqual(prior.grain);
    expect(w.sea.trace).toEqual(prior.trace);
    expect(w.sea.degree.slice().sort()).toEqual(prior.degree.slice().sort());
    expect(w.sea.voltage.slice().sort()).toEqual(prior.voltage.slice().sort());
    expect(stack("23", 46).every((e) => w.sea.voltage[e])).toBe(true);
    expect(changeBridge(w, 46)).toBe(false);
    audit(w.sea);
  });
  it("matches the independent observation and the viewer after all four interventions, even after seeking", () => {
    const original = to(make(setup), 460),
      b = route(original.records, "22").bs[0];
    for (const mode of ["untouched", "muted", "dispersed", "edited"] as const) {
      const w = to(make(setup), 201);
      intervene(w, b, mode);
      to(w, 349);
      const r = new Replay(setup, mode);
      r.seek(349);
      r.seek(81);
      r.seek(349);
      expect(r.w.sea).toEqual(w.sea);
      expect(r.w.records).toEqual(w.records);
      expect(r.scene[2]?.code).toBe(
        mode === "untouched" ? "22" : mode === "edited" ? "23" : undefined,
      );
      if (mode === "muted")
        expect(w.records.some((e) => e.tick === 338 && e.code === "22")).toBe(
          true,
        );
    }
  }, 15000);
  it("starts without a single link and records the whole 15-link chain in seed 201", () => {
    const w = experiment(201, "sea");
    expect(w.sea.bonded.size + w.sea.active.size).toBe(0);
    to(w, 830);
    const [a, b, c] = findLoose(w.records, true).verified[0];
    expect([a.tick, b.tick, c.tick, a.edges.length, a.cycles]).toEqual([
      601, 722, 825, 15, 2,
    ]);
    expect(new Set([...a.grains, ...b.grains, ...c.grains]).size).toBe(42);
    const fork = to(experiment(201, "sea"), b.tick - 1);
    intervene(fork, b, "muted");
    to(fork, c.tick - 1);
    expect(c.edges.every((k) => fork.sea.voltage[k])).toBe(false);
    expect(advance(fork).some((e) => same(e.edges, c.edges))).toBe(false);
  });
});
