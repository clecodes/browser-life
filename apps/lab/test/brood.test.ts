import { describe, expect, it } from "vitest";
import { brood, type BroodMode } from "../src/brood/model.ts";

describe("Round 23 brood vertical symbiont packaging & anonymous natal nesting", () => {
  it("enforces exact matter, gut-cap, carrying, and horizontal_only invariants across all 4 arms", () => {
    const modes: BroodMode[] = ["evolve", "horizontal_only", "exchange_off", "solitary_only"];
    for (const mode of modes) {
      const w = brood(2301, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        if (i % 10 === 0) {
          w.check();
          expect(w.matter()).toBe(initMatter);
        }
      }
      w.check();
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(10);
      if (mode === "horizontal_only") {
        expect(w.verticalAcquisitions).toBe(0);
        expect(w.natalRetentions).toBe(0);
      }
      if (mode === "solitary_only") {
        expect(w.horizontalAcquisitions).toBe(0);
        expect(w.verticalAcquisitions).toBe(0);
        expect(w.natalRetentions).toBe(0);
      }
      if (mode === "exchange_off" || mode === "solitary_only") {
        expect(w.energyExchanged).toBe(0);
        expect(w.nutrientExchanged).toBe(0);
      }
    }
  }, 90_000);

  it("retains newborn resident daughter during same-tick host division when resident precedes host", () => {
    const w = brood(2399, { mode: "evolve", noMutation: true });
    // Ensure index 0 (resident) divides BEFORE index 1 (host) in the same tick
    const res = w.bodies[0];
    const host = w.bodies[1];
    const delta = (18 - host.mass) + (2 - res.mass);
    let rem = delta;
    for (let i = 2; i < w.bodies.length && rem > 0; i++) {
      const take = Math.min(rem, Math.max(0, w.bodies[i].mass - 1));
      w.bodies[i].mass -= take;
      rem -= take;
    }
    if (rem < 0) w.nutrient[0] += -rem;
    res.mass = 2;
    host.mass = 18;
    expect(w.matter()).toBe(w.totalMatter);
    res.genome.divMass = 2;
    res.genome.prop = 1;
    res.energy = 80;
    host.genome.divMass = 18;
    host.genome.prop = 8;
    host.genome.packBias = 4;
    host.energy = 240;
    res.hostId = host.id;
    host.residents = [res.id];
    res.x = host.x; res.y = host.y; res.z = host.z;
    const beforeVert = w.verticalAcquisitions;
    w.step();
    w.check();
    expect(w.verticalAcquisitions).toBeGreaterThan(beforeVert);
    // Both original resident and its newborn daughter should remain carried (not silently dropped!)
    const carriedCount = w.bodies.filter((b) => b.hostId !== -1).length;
    expect(carriedCount).toBeGreaterThanOrEqual(2);
  });
});
