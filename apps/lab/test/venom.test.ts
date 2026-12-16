import { describe, expect, it } from "vitest";
import { chemicalDose, popcount8, venom, type VenomMode } from "../src/venom/model.ts";

describe("Round 16 venom lock-and-key chemical arms races", () => {
  it("computes exact Hamming mismatch and bounded non-negative chemical dose", () => {
    expect(popcount8(0b10101010 ^ 0b10101010)).toBe(0);
    expect(popcount8(0b11110000 ^ 0b00001111)).toBe(8);
    // Perfect detox match (h=0) with equal loads cancels dose completely
    expect(chemicalDose(0xab, 4, 0xab, 4, false)).toBe(0);
    // Complete mismatch (h=8) gives maximum dose 8 * toxinLoad
    expect(chemicalDose(0x00, 7, 0xff, 7, false)).toBe(56);
    // Key-independent neutral_tags always evaluates at h=4
    expect(chemicalDose(0xab, 4, 0xab, 4, true)).toBe(16);
    expect(chemicalDose(0x00, 4, 0xff, 4, true)).toBe(16);
  });

  it("enforces exact matter conservation and mode invariants across all 4 arms", () => {
    const modes: VenomMode[] = ["evolve", "neutral_tags", "static_chemistry", "predation_off"];
    for (const mode of modes) {
      const w = venom(1599, { mode });
      const initMatter = w.totalMatter;
      const founderToxinKeys = new Set(w.bodies.map((b) => b.genome.toxinKey));
      for (let i = 0; i < 1200; i++) {
        w.step();
        w.check();
        expect(w.matter()).toBe(initMatter);
      }
      expect(w.bodies.length).toBeGreaterThan(10);
      if (mode === "predation_off") {
        expect(w.predationBites).toBe(0);
        expect(w.chemicalSpits).toBe(0);
      }
      if (mode === "static_chemistry") {
        // Functional keys must remain a subset of founder keys (mutations go to shadow loci only)
        for (const b of w.bodies) expect(founderToxinKeys.has(b.genome.toxinKey)).toBe(true);
      }
    }
  }, 60_000);
});
