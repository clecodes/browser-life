import { describe, expect, it } from "vitest";
import {
  C_VENOM_UPKEEP,
  armsrace,
  chemicalDose,
  type ArmsRaceMode,
} from "../src/armsrace/model.ts";

describe("Round 32 armsrace Red Queen chemical coevolution", () => {
  it("enforces bit-for-bit physical isolation of realized-pedigree shadow keys and deactivates unpaid loads", () => {
    // 1. Bit-for-bit physical state equality across arbitrarily perturbed shadow keys
    const a = armsrace(3299, { mode: "evolve", shadowSalt: 0x51a077 });
    const b = armsrace(3299, { mode: "evolve", shadowSalt: 0xdeadbeef });
    for (let tick = 0; tick < 300; tick++) {
      a.step(); b.step();
      expect(a.bodies.length).toBe(b.bodies.length);
      expect(a.births).toBe(b.births);
      expect(a.deaths).toBe(b.deaths);
      expect(a.venomRejects).toBe(b.venomRejects);
      expect(a.engulfments).toBe(b.engulfments);
      expect(a.nips).toBe(b.nips);
      for (let i = 0; i < a.bodies.length; i++) {
        expect(a.bodies[i].x).toBe(b.bodies[i].x);
        expect(a.bodies[i].y).toBe(b.bodies[i].y);
        expect(a.bodies[i].mass).toBe(b.bodies[i].mass);
        expect(a.bodies[i].energy).toBe(b.bodies[i].energy);
        expect(a.bodies[i].genome.toxinKey).toBe(b.bodies[i].genome.toxinKey);
        expect(a.bodies[i].genome.detoxKey).toBe(b.bodies[i].genome.detoxKey);
      }
    }
    // Verify shadow keys actually differed!
    expect(a.bodies.some((ba, i) => ba.genome.shadowToxinKey !== b.bodies[i].genome.shadowToxinKey)).toBe(true);

    // 2. Unpaid chemical upkeep strictly sets activeToxin = activeDetox = 0
    const u = armsrace(3298, { mode: "evolve", noMutation: true });
    u.bodies[0].genome.toxinLoad = 7;
    u.bodies[0].genome.detoxLoad = 7;
    u.bodies[0].energy = C_VENOM_UPKEEP * 4; // strictly below 14 * C_VENOM_UPKEEP
    u.step();
    expect(u.upkeepDenied).toBeGreaterThanOrEqual(1);
    expect(chemicalDose(0xff, 0x00, 0, 0)).toBe(0);
    expect(chemicalDose(0xff, 0x00, 7, 7)).toBe(56);
    expect(chemicalDose(0xff, 0xff, 7, 7)).toBe(0);
  });

  it("enforces exact matter conservation, nonnegative energy, gut bounds, and control invariants across all 4 arms", () => {
    const modes: ArmsRaceMode[] = ["evolve", "keys_frozen", "venom_off", "fast_mut"];
    for (const mode of modes) {
      const w = armsrace(3201, { mode });
      const initMatter = w.totalMatter;
      const founderKeys = new Set(w.bodies.map((b) => b.genome.toxinKey));
      for (let tick = 0; tick < 600; tick++) {
        w.step();
        w.check();
      }
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
      if (mode === "venom_off") {
        expect(w.venomRejects).toBe(0);
        expect(w.venomDissipated).toBe(0);
      }
      if (mode === "keys_frozen") {
        for (const b of w.bodies) expect(founderKeys.has(b.genome.toxinKey)).toBe(true);
      }
    }
  });
});
