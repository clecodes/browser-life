import { describe, expect, it } from "vitest";
import {
  CATABOLISM_RETURN,
  CHEM_POTENTIAL,
  TISSUE_BUILD_COST,
  chemnet,
  reactionYield,
  type ChemnetMode,
} from "../src/chemnet/model.ts";

describe("Round 31 chemnet conserved 4-species stoichiometry", () => {
  it("closes every thermodynamic loop with zero perpetual motion and exhausts chemical fuel in darkness", () => {
    // Every downhill step obeys Y(in->out) <= G[in] - G[out], and full cascade + catabolism < TISSUE_BUILD_COST
    for (let i = 1; i <= 3; i++) {
      for (let o = 0; o < i; o++) {
        expect(reactionYield(i, o)).toBeLessThanOrEqual(CHEM_POTENTIAL[i] - CHEM_POTENTIAL[o]);
      }
    }
    const maxCascade = reactionYield(3, 2) + reactionYield(2, 1) + reactionYield(1, 0);
    expect(maxCascade).toBeLessThanOrEqual(CHEM_POTENTIAL[3] - CHEM_POTENTIAL[0]);
    expect(CATABOLISM_RETURN + maxCascade).toBeLessThan(TISSUE_BUILD_COST);

    // Darkness exhaustion test: with zero photons, stored energy + living population decline cleanly without matter error
    const dark = chemnet(3199, { mode: "evolve", darkness: true });
    const initMatter = dark.totalMatter;
    const initE = dark.bodies.reduce((s, b) => s + b.energy, 0);
    for (let tick = 0; tick < 1500; tick++) {
      dark.step();
      if (tick % 50 === 0) dark.check();
    }
    dark.check();
    expect(dark.matter()).toBe(initMatter);
    const endE = dark.bodies.reduce((s, b) => s + b.energy, 0);
    expect(endE).toBeLessThan(initE * 0.5);
  });

  it("enforces exact 4-species stoichiometry, single withdrawal, gut bounds, and control invariants across all 4 arms", () => {
    const modes: ChemnetMode[] = ["evolve", "catalysis_off", "single_pool", "well_mixed_chem"];
    for (const mode of modes) {
      const w = chemnet(3101, { mode });
      const initMatter = w.totalMatter;
      for (let tick = 0; tick < 600; tick++) {
        w.step();
        w.check();
      }
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
      if (mode === "catalysis_off" || mode === "single_pool") expect(w.reactionsTotal).toBe(0);
      if (mode === "single_pool") {
        expect(w.chemSpeciesTotal(1) + w.chemSpeciesTotal(2) + w.chemSpeciesTotal(3)).toBe(0);
      }
    }
  });
});
