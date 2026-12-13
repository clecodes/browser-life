import { describe, expect, it } from "vitest";
import { Tide, rough, SWITCH } from "../src/undertow/tide.ts";
import { join, THRESHOLD, water } from "../src/wake/physics.ts";
import { stack } from "../src/wake/source.ts";
import {
  centre,
  edges,
  key,
  patches,
  shift,
  site,
  X,
} from "../src/wake/water.ts";
import { advance, observe } from "../src/wake/watch.ts";
import { audit } from "../src/wake/audit.ts";

// Two six-grain rings and, optionally, one bridge. In the offset fixture
// only the two sites touching the bridge share a column.
const links = stack("22");
const lower = links.slice(0, 6);
const bridge = links[6];
const upper = links.slice(7, 13);
const offset = stack("22", shift(centre, 0, 2)).slice(7, 13);

function pair(
  seed: number,
  {
    connected = true,
    roof = upper,
    load = false,
    clock = SWITCH,
    charge = 128,
  } = {},
) {
  const s = water(seed);
  s.t = clock;
  const sides = [...lower, ...roof];
  for (const k of connected ? [...sides, bridge] : sides) {
    if (!join(s, k)) throw Error("Broken fixture");
    s.voltage[k] = charge;
  }
  const w = observe(s);
  const tide = new Tide(s, { seed, water: load ? "rough" : "smooth" });
  function run(until = s.t + 1) {
    while (s.t < until) {
      tide.begin();
      advance(w, undefined, tide);
    }
    expect(new Set(w.bonds.keys())).toEqual(s.bonded);
    tide.audit();
    audit(s);
  }
  return { s, tide, sides, run };
}

describe("Undertow local physics", () => {
  it("moves a half-width load around the seam in either direction", () => {
    for (const water of ["band", "reverse"] as const) {
      const dt = water === "band" ? 16 : 8,
        d = water === "band" ? 1 : -1;
      const read = (t: number, q: number) =>
        rough({ seed: 1, water }, t, site(q, 4, 1));
      const t = SWITCH + 1;
      const profile = Array.from({ length: X }, (_, q) => read(t, q));
      expect(profile.filter(Boolean)).toHaveLength(X / 2);
      profile.forEach((x, q) => {
        expect(read(t + dt, q + d)).toBe(x);
        expect(read(t + X * dt, q)).toBe(x);
      });
    }
  });
  it("joins only with consent from both sides and debits each donor once", () => {
    // Seed 22 opens only this port's bidding lottery on tick 481.
    for (const load of [false, true]) {
      const { s, tide, run } = pair(22, { connected: false, load });
      for (const k of lower) tide.bit[k] = 1 | 8;
      for (const k of upper) tide.bit[k] = 8;
      run();
      expect(tide.adhesionCost).toBe(load ? 32 : 0);
      expect(tide.counts.spent).toBe(load ? 32 : 0);
      expect(s.voltage[bridge]).toBe(+load);
      const decidingVote = tide.votes.find((v) => upper.includes(v.donor.edge));
      expect(decidingVote).toMatchObject({
        port: bridge,
        rough: load,
        cue: load,
        donor: { code: 8, choice: +load, other: +!load },
      });
      for (const ring of [lower, upper]) {
        expect(ring.filter((k) => s.voltage[k] < 128)).toHaveLength(+load);
      }
      if (load) {
        expect(tide.offers[0]).toMatchObject({ edge: bridge, live: true });
        expect(tide.bit[bridge]).toBe(0);
        expect(tide.variantId[bridge]).toBe(0);
      }
    }
  });
  it("withdraws the old bridge through the break log and loses its stored charge", () => {
    const { s, tide, sides, run } = pair(16);
    for (const k of sides) tide.bit[k] = 2;
    run();
    expect(tide.lastChange!.broken).toEqual([bridge]);
    expect(s.bonded).toEqual(new Set(sides));
    expect(tide.counts).toMatchObject({
      dissolved: 1,
      withdrawn: 128,
      spent: 0,
    });
    expect(tide.lost).toBe(128);
  });
  it("a brace resists shear through its last tick without early renewal", () => {
    const { s, tide, sides, run } = pair(16, { load: true, clock: 597 });
    for (const k of sides) tide.bit[k] = 4 << 3;
    // Seed 16 samples upkeep at 598, 608, 618 and 645. Extra blows at
    // 621 and 645 meet a brace. The next one at 647 does not.
    run(645);
    expect(tide.counts).toMatchObject({
      braced: 1,
      spent: 16,
      protectedHits: 2,
      shear: 0,
    });
    expect(tide.until[bridge]).toBe(645);
    expect(s.bonded.has(bridge)).toBe(true);
    run(647);
    expect(tide.counts.shear).toBe(1);
    expect(tide.lastChange!.broken).toContain(bridge);
    expect(s.bonded.has(bridge)).toBe(false);
    expect(tide.until[bridge]).toBe(0);
  });
  it("can only redirect across a rectangle with both lateral bonds", () => {
    const { s, tide, sides, run } = pair(16);
    for (const k of sides) tide.bit[k] = 7;
    run();
    expect(tide.counts).toMatchObject({
      redirected: 1,
      failed: 0,
      spent: 32,
      withdrawn: 128,
    });
    expect(tide.lastChange!.broken).toEqual([bridge]);
    const target = tide.offers[0].edge;
    expect(target).not.toBe(bridge);
    expect(edges[target].axis).toBe(3);
    expect(
      edges[bridge].faces.some(
        (f) =>
          patches[f].edges.includes(target) &&
          patches[f].edges.every(
            (e) => e === bridge || e === target || sides.includes(e),
          ),
      ),
    ).toBe(true);
    expect(s.bonded).toEqual(new Set([...sides, target]));
    expect(tide.bit[target]).toBe(0);

    const skew = pair(16, { roof: offset });
    for (const k of skew.sides) skew.tide.bit[k] = 7;
    skew.run();
    expect(skew.tide.counts.redirected).toBe(0);
    expect(skew.s.bonded.has(bridge)).toBe(true);
  });
  it("a refused redirect can lose the old bridge without paying for a new one", () => {
    const { s, tide, sides, run } = pair(16);
    for (const k of sides) tide.bit[k] = 6;
    run();
    expect(tide.counts).toMatchObject({
      redirected: 0,
      failed: 1,
      spent: 0,
      withdrawn: 128,
    });
    expect(tide.offers).toHaveLength(0);
    expect(s.bonded).toEqual(new Set(sides));
  });
  it("lets an incoming signal restore a withdrawn port before the move can be paid", () => {
    const { s, tide, sides, run } = pair(299);
    for (const k of sides) tide.bit[k] = 7;
    // One step upstream of every face. A full set arrives during the move.
    s.packets = edges[bridge].faces.map((f) => ({
      face: patches[f].next[3],
      d: 0,
      left: 1,
      power: 10,
      rate: 0,
      priority: 1,
      mutant: 0,
      variant: 0,
      bit: 37,
      adhesionVariant: 11,
    }));
    run();
    expect(tide.lastChange!.broken).toEqual([bridge]);
    expect(tide.lastChange!.lit).toEqual(new Set([bridge]));
    expect(s.voltage[bridge]).toBe(1);
    expect(tide.bit[bridge]).toBe(37);
    expect(tide.variantId[bridge]).toBe(11);
    expect(tide.counts).toMatchObject({ failed: 1, redirected: 0, spent: 0 });
    expect(tide.offers).toHaveLength(0);
  });
  it("inherits both rows from one winning packet and mutates at most one locus per birth", () => {
    const { s, tide, run } = pair(16, { clock: 300, charge: THRESHOLD - 1 });
    let id = 0;
    for (const e of s.bonded) {
      tide.variantId[e] = ++id;
      tide.bit[e] = id * 3;
    }
    let copies = 0,
      mutations = 0;
    for (let i = 0; i < 45; i++) {
      run();
      for (const e of tide.lastChange!.lit) {
        const faces = edges[e].faces;
        const p =
          tide.landed[faces[key(s.seed, s.t, 150000 + e) % faces.length]]!;
        expect(p.bit).toBe(p.adhesionVariant * 3);
        const diff = tide.bit[e] ^ p.bit;
        if (diff) {
          expect([1, 2, 4, 6, 8, 16, 32, 48]).toContain(diff);
          expect(tide.variantId[e]).not.toBe(p.adhesionVariant);
          mutations++;
        } else {
          expect(tide.variantId[e]).toBe(p.adhesionVariant);
          copies++;
        }
      }
    }
    expect(copies).toBeGreaterThan(0);
    expect(mutations).toBeGreaterThan(0);
    expect(tide.mutations).toBe(mutations);
  });
});
