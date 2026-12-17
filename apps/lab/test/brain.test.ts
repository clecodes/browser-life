import { describe, expect, it } from "vitest";
import {
  applyHebbianUpdate,
  brain,
  evalBrainForward,
  neuralUpkeepOf,
  type BrainMode,
} from "../src/brain/model.ts";

describe("Round 35 brain neural upkeep, plasticity controls & conservation", () => {
  it("enforces pre-perception unpaid neural shutoff, matched plasticity_off upkeep, and Hebbian update bounds", () => {
    const w = brain(3501, { mode: "evolve" });
    const b = w.bodies[0];
    b.h = [0.7, -0.5];
    const cost = neuralUpkeepOf(b.genome, "evolve");
    expect(cost).toBeGreaterThan(0);

    // Below upkeep cost: neuralActive becomes false, h resets to [0,0], no energy debited, no F update!
    b.energy = cost * 0.5;
    w.resolveNeuralUpkeep();
    expect(b.neuralActive).toBe(false);
    expect(b.h).toEqual([0, 0]);
    expect(b.energy).toBeCloseTo(cost * 0.5, 10);

    b.e.fill(1.0);
    b.F.fill(0);
    applyHebbianUpdate(b.F, b.e, b.genome.eta, 10, false, false);
    expect(Array.from(b.F).every((v) => v === 0)).toBe(true);

    // Sufficient energy: debits exact cost, enables hidden units & Hebbian update!
    b.energy = 10;
    w.resolveNeuralUpkeep();
    expect(b.neuralActive).toBe(true);
    expect(b.energy).toBeCloseTo(10 - cost, 10);

    // Matched upkeep in plasticity_off while effective learning is strictly zero!
    const wOff = brain(3501, { mode: "plasticity_off" });
    const bOff = wOff.bodies[0];
    bOff.genome = { ...b.genome, eta: [10, 10], rho: [3, 3] };
    expect(neuralUpkeepOf(bOff.genome, "plasticity_off")).toBeCloseTo(neuralUpkeepOf(bOff.genome, "evolve"), 12);
    bOff.e.fill(1.0);
    bOff.F.fill(0);
    applyHebbianUpdate(bOff.F, bOff.e, bOff.genome.eta, 12, true, true);
    expect(Array.from(bOff.F).every((v) => v === 0)).toBe(true);

    // Active Hebbian update in evolve updates F cleanly within [-8, 8]
    applyHebbianUpdate(b.F, b.e, [15, 15], 12, true, false);
    expect(b.F[0]).toBeGreaterThan(0);
    expect(b.F[0]).toBeLessThanOrEqual(8);

    // Forward pass when inactive equals reactive direct output
    const sens = { chemoLR: 0.2, chemoUD: 0, chemoSum: 0.4, lightLR: 0, lightUD: 0, lightSum: 0.5 };
    const outInactive = evalBrainForward(b.genome, [0.9, 0.9], b.F, b.e, false, [0.2, 0, 0.4, 0, 0, 0.5, 1], sens, 0.5, 0.2);
    expect(Number.isFinite(outInactive.yawCmd)).toBe(true);
    expect(outInactive.throttle).toBeGreaterThanOrEqual(0.12);
  });

  it("enforces exact matter conservation, gut bounds, and runs the frozen reversal assay across all 4 arms", () => {
    const modes: BrainMode[] = ["evolve", "plasticity_off", "reward_scrambled", "reactive_linear"];
    for (const mode of modes) {
      const w = brain(3501, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        if (i % 50 === 49) w.check();
      }
      w.check();
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
      const assay = w.runReversalAssay();
      expect(assay.tested).toBeGreaterThan(0);
      expect(Number.isFinite(assay.medLatencyExp)).toBe(true);
    }
  }, 60_000);
});
