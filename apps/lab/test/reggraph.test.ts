import { describe, expect, it } from "vitest";
import {
  C_EDGE_UPKEEP,
  EDGE_ENERGY_FLOOR,
  evaluateRegNetwork,
  reggraph,
  type RegEdge,
  type RegGraphMode,
} from "../src/reggraph/model.ts";

describe("Round 34 reggraph physics, affordability & neutral isolation", () => {
  it("enforces zero-sum shares, unpaid-edge shutoff, and bit-for-bit neutral_edges === constitutive_only isolation", () => {
    // 1. Zero-sum bounds under opposing and saturating edges
    const edges: RegEdge[] = [
      { cue: 0, thresh: 1, pair: 0, weight: 2 },
      { cue: 0, thresh: 1, pair: 0, weight: 2 },
      { cue: 0, thresh: 1, pair: 1, weight: -2 },
    ];
    const rFull = evaluateRegNetwork([3, 3, 2], edges, 3, [7, 0, 0, 0]);
    expect(rFull.shares[0] + rFull.shares[1] + rFull.shares[2]).toBe(8);
    expect(rFull.shares.every((v) => v >= 0 && v <= 4)).toBe(true);
    const rZeroPaid = evaluateRegNetwork([3, 3, 2], edges, 0, [7, 0, 0, 0]);
    expect(rZeroPaid.shares).toEqual([3, 3, 2]);

    // 2. Partial affordability boundary: energy permits paying exactly 1 of 3 edges
    const w = reggraph(3401, { mode: "evolve" });
    const b = w.bodies[0];
    b.genome.baseShares = [3, 3, 2];
    b.genome.edges = [
      { cue: 3, thresh: 1, pair: 0, weight: 1 },
      { cue: 3, thresh: 1, pair: 0, weight: 1 },
      { cue: 3, thresh: 1, pair: 0, weight: 1 },
    ];
    b.y = 58; // bed contact = 7
    b.energy = EDGE_ENERGY_FLOOR + C_EDGE_UPKEEP * 1.5; // pays 1 edge only!
    w.resolveRegulation(100, w.getShafts(), 1.0);
    expect(b.paidEdges).toBe(1);
    expect(b.shares).toEqual([4, 2, 2]);
    expect(b.energy).toBeCloseTo(EDGE_ENERGY_FLOOR + C_EDGE_UPKEEP * 0.5, 10);

    // 2b. Exact affordability boundaries for 1..6 edges without padding!
    for (let k = 1; k <= 6; k++) {
      b.genome.edges = Array.from({ length: 6 }, () => ({ cue: 3, thresh: 1, pair: 0, weight: 1 }));
      b.energy = EDGE_ENERGY_FLOOR + k * C_EDGE_UPKEEP;
      w.resolveRegulation(100, w.getShafts(), 1.0);
      expect(b.paidEdges).toBe(k);
      expect(b.energy).toBeGreaterThanOrEqual(EDGE_ENERGY_FLOOR);
    }

    // Zero energy: pays 0 edges, base shares unmodified
    b.energy = 0;
    w.resolveRegulation(100, w.getShafts(), 1.0);
    expect(b.paidEdges).toBe(0);
    expect(b.shares).toEqual([3, 3, 2]);

    // 3. Bit-for-bit physical isolation: neutral_edges (even with perturbed neutralSalt!) === constitutive_only
    const wConst = reggraph(3402, { mode: "constitutive_only" });
    const wNeutA = reggraph(3402, { mode: "neutral_edges", neutralSalt: 0x111111 });
    const wNeutB = reggraph(3402, { mode: "neutral_edges", neutralSalt: 0x999999 });
    for (let k = 0; k < 400; k++) {
      wConst.step(); wNeutA.step(); wNeutB.step();
    }
    expect(wNeutA.bodies.length).toBe(wConst.bodies.length);
    expect(wNeutB.bodies.length).toBe(wConst.bodies.length);
    for (let i = 0; i < wConst.bodies.length; i++) {
      const a = wConst.bodies[i], nA = wNeutA.bodies[i], nB = wNeutB.bodies[i];
      expect(nA.id).toBe(a.id);
      expect(nA.x).toBe(a.x); expect(nA.y).toBe(a.y); expect(nA.z).toBe(a.z);
      expect(nA.mass).toBe(a.mass); expect(nA.energy).toBe(a.energy);
      expect(nB.energy).toBe(a.energy);
      expect(nA.genome.baseShares).toEqual(a.genome.baseShares);
    }
    // Verify neutral_edges actually carries mutating edges while staying physically identical
    expect(wNeutA.bodies.some((x) => x.genome.edges.length > 0)).toBe(true);
  });

  it("enforces exact matter conservation and gut bounds across all 4 arms", () => {
    const modes: RegGraphMode[] = ["evolve", "cue_scrambled", "constitutive_only", "neutral_edges"];
    for (const mode of modes) {
      const w = reggraph(3401, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        if (i % 50 === 49) w.check();
      }
      w.check();
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
    }
  }, 60_000);
});
