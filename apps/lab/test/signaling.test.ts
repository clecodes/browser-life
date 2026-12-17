import { describe, expect, it } from "vitest";
import {
  C_SIG_UPKEEP,
  C_VENOM_UPKEEP,
  R_SIG,
  assaySignalCueSwap,
  evalBiteGate,
  evalSignalingPolicy,
  hueTune,
  signaling,
  type SignalingMode,
} from "../src/signaling/model.ts";

describe("Round 33 signaling physics, locality & control invariants", () => {
  it("enforces sequential pre-field upkeep priority, zero-oracle hidden-toxin invariance, and cue-swap receiver ablation", () => {
    // 1. Sequential upkeep payment priority: toxin -> detox -> signal at zero, below, and exact boundaries
    const w = signaling(3301, { mode: "evolve" });
    const b = w.bodies[0];
    b.genome.toxinLoad = 4; // cost 0.016
    b.genome.detoxLoad = 3; // cost 0.012
    b.genome.sigAmp = 5;    // cost 0.015

    // Zero energy: all three inactive
    b.energy = 0;
    w.resolveChemicalAndSignalUpkeep();
    expect(b.activeToxin).toBe(0);
    expect(b.activeDetox).toBe(0);
    expect(b.activeSig).toBe(0);

    // Just enough for toxin + detox (0.028), below signal (0.043)
    b.energy = 4 * C_VENOM_UPKEEP + 3 * C_VENOM_UPKEEP + 0.001;
    w.resolveChemicalAndSignalUpkeep();
    expect(b.activeToxin).toBe(4);
    expect(b.activeDetox).toBe(3);
    expect(b.activeSig).toBe(0);

    // Just below exact cost for all three (0.043 - 1e-6): signal denied
    b.energy = 0.043 - 1e-6;
    w.resolveChemicalAndSignalUpkeep();
    expect(b.activeToxin).toBe(4);
    expect(b.activeDetox).toBe(3);
    expect(b.activeSig).toBe(0);

    // Exact cost for all three (0.043, zero padding!)
    b.energy = 0.043;
    w.resolveChemicalAndSignalUpkeep();
    expect(b.activeToxin).toBe(4);
    expect(b.activeDetox).toBe(3);
    expect(b.activeSig).toBe(5);
    expect(b.energy).toBeGreaterThanOrEqual(0);

    // 2. signal_off suppresses emission while charging identical attempted upkeep
    const wOff = signaling(3301, { mode: "signal_off" });
    const bOff = wOff.bodies[0];
    bOff.genome.toxinLoad = 0; bOff.genome.detoxLoad = 0; bOff.genome.sigAmp = 5;
    bOff.energy = 10;
    wOff.resolveChemicalAndSignalUpkeep();
    expect(bOff.paidSig).toBe(5);
    expect(bOff.activeSig).toBe(0);
    expect(bOff.energy).toBeCloseTo(10 - 5 * C_SIG_UPKEEP, 10);

    // 3. deception_blocked locks emission to min(paidSig, activeToxin) while charging full sigAmp upkeep
    const wHon = signaling(3301, { mode: "deception_blocked" });
    const bHon = wHon.bodies[0];
    bHon.genome.toxinLoad = 1; bHon.genome.detoxLoad = 0; bHon.genome.sigAmp = 5;
    bHon.energy = 10;
    wHon.resolveChemicalAndSignalUpkeep();
    expect(bHon.paidSig).toBe(5);
    expect(bHon.activeToxin).toBe(1);
    expect(bHon.activeSig).toBe(1);
    expect(bHon.energy).toBeCloseTo(10 - C_VENOM_UPKEEP - 5 * C_SIG_UPKEEP, 10);

    // 4. Zero-oracle hidden-toxin invariance + R_SIG = 384 boundary check
    const wLoc = signaling(3302, { mode: "evolve" });
    wLoc.snow.length = 0;
    for (const body of wLoc.bodies) { body.activeSig = 0; body.energy = 50; }
    const em = wLoc.bodies[0];
    const rx = wLoc.bodies[1];
    em.x = 2000; em.y = 800; em.z = 1200; em.activeSig = 4; em.genome.sigHue = 3; em.genome.toxinLoad = 0;
    rx.genome.rHue = 3;
    wLoc.rebuildEmitterFields();
    const sIn1 = wLoc.sampleSignal(em.x + 150, em.y, em.z, rx.genome.rHue, rx.id);
    const sOut = wLoc.sampleSignal(em.x + R_SIG + 64, em.y, em.z, rx.genome.rHue, rx.id);
    expect(sIn1).toBeGreaterThan(0);
    expect(sOut).toBe(0);

    // Flip hidden emitter toxinLoad 0 -> 7 at matched signal: receptor reading & policy command MUST be bit-identical!
    em.genome.toxinLoad = 7;
    wLoc.rebuildEmitterFields();
    const sIn2 = wLoc.sampleSignal(em.x + 150, em.y, em.z, rx.genome.rHue, rx.id);
    expect(sIn2).toBe(sIn1);
    const sens = { chemoLR: 0.1, chemoUD: 0, chemoSum: 0.2, lightLR: 0, lightUD: 0, lightSum: 0.5 };
    const cmd1 = evalSignalingPolicy(rx.genome.w, sens, sIn1, sIn1, 0.5, 0.2);
    const cmd2 = evalSignalingPolicy(rx.genome.w, sens, sIn2, sIn2, 0.5, 0.2);
    expect(cmd2).toEqual(cmd1);
    expect(hueTune(0, 7)).toBe(0.5);
    expect(hueTune(0, 2)).toBe(0);

    // 5. Frozen-policy cue-swap assay & receiver ablation
    const testPred = wLoc.bodies[2];
    testPred.genome.ax.jaw = 5; testPred.genome.lat.jaw = 3;
    testPred.genome.w[16] = -10; testPred.genome.w[17] = 5; // closes when sigMouth > 0.11
    expect(evalBiteGate(testPred.genome.w, 0)).toBe(true);
    expect(evalBiteGate(testPred.genome.w, 0.6)).toBe(false);
    const unablated = assaySignalCueSwap([testPred], false);
    const ablated = assaySignalCueSwap([testPred], true);
    expect(unablated.deltaBiteRate).toBe(-1);
    expect(ablated.deltaBiteRate).toBe(0);
  });

  it("enforces exact matter conservation, gut bounds, and nonnegative energy across all 4 arms", () => {
    const modes: SignalingMode[] = ["evolve", "signal_off", "deception_blocked", "predator_blind"];
    for (const mode of modes) {
      const w = signaling(3301, { mode });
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
