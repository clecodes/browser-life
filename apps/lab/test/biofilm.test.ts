import { describe, expect, it } from "vitest";
import { biofilm, type BiofilmMode } from "../src/biofilm/model.ts";

describe("Round 24 biofilm benthic ECM mats & conservative N retention", () => {
  it("dissolves lifeless dynamic ECM deterministically to exact zero within finite bound", () => {
    const a = biofilm(2401, { mode: "evolve", lifelessTest: true });
    const b = biofilm(2401, { mode: "evolve", lifelessTest: true });
    const initMatter = a.totalMatter;
    expect(a.ecmTotal()).toBeGreaterThan(0);
    const maxBound = 256 * 10;
    for (let i = 0; i < maxBound; i++) {
      a.step();
      b.step();
      if (i % 64 === 0) { a.check(); expect(a.matter()).toBe(initMatter); }
      if (a.ecmTotal() === 0) break;
    }
    a.check();
    b.check();
    expect(a.ecmTotal()).toBe(0);
    expect(b.ecmTotal()).toBe(0);
    expect(Array.from(a.bedSediment)).toEqual(Array.from(b.bedSediment));
  }, 30_000);

  it("enforces exact integer matter conservation, gut-cap, and well_mixed_N invariants across all 4 arms", () => {
    const modes: BiofilmMode[] = ["evolve", "matrix_ghost", "well_mixed_N", "static_mat"];
    for (const mode of modes) {
      const w = biofilm(2401, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        if (i % 15 === 0) {
          w.check();
          expect(w.matter()).toBe(initMatter);
        }
      }
      w.check();
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(10);
      if (mode === "static_mat") expect(w.ecmDeposited).toBe(0);
    }
  }, 90_000);
});
