import { describe, expect, it } from "vitest";
import {
  ACTUATOR_BUDGET,
  FOUNDER_GAIT_GENOME,
  actSum,
  assayReciprocalHabitatCOT,
  cloneGaitGenome,
  gait,
  type GaitMode,
} from "../src/gait/model.ts";
import { applyImplicitQuadDrag } from "../src/propel/model.ts";

describe("Round 17 gait multi-actuator embodied locomotion", () => {
  it("guarantees non-increasing water-relative KE under implicit quadratic drag and mechanical crossover across habitats", () => {
    // 1. Implicit quadratic drag never increases KE across speeds, orientations, masses & drag coefficients
    for (const speed of [1, 15, 60, 180]) {
      for (const mEff of [3, 10, 30]) {
        for (const ca of [0.002, 0.05, 0.25]) {
          const [wx, wy, wz] = applyImplicitQuadDrag(speed * 0.6, speed * 0.5, speed * 0.62, 1, 0, 0, ca, ca * 1.5, mEff);
          const ke0 = 0.5 * mEff * (speed * 0.6) ** 2 + 0.5 * mEff * (speed * 0.5) ** 2 + 0.5 * mEff * (speed * 0.62) ** 2;
          const ke1 = 0.5 * mEff * (wx * wx + wy * wy + wz * wz);
          expect(ke1).toBeLessThanOrEqual(ke0 + 1e-9);
        }
      }
    }

    // 2. Reciprocal habitat crossover: leg specialist beats fin specialist on seabed, fin beats leg in mid-water!
    const legSpec = cloneGaitGenome(FOUNDER_GAIT_GENOME);
    legSpec.act = { fin: 0, jet: 0, leg: ACTUATOR_BUDGET };
    const finSpec = cloneGaitGenome(FOUNDER_GAIT_GENOME);
    finSpec.act = { fin: ACTUATOR_BUDGET, jet: 0, leg: 0 };

    const legBed = assayReciprocalHabitatCOT(legSpec, true);
    const finBed = assayReciprocalHabitatCOT(finSpec, true);
    const legWater = assayReciprocalHabitatCOT(legSpec, false);
    const finWater = assayReciprocalHabitatCOT(finSpec, false);

    // On seabed: legs produce positive displacement with lower cost-of-transport than fins!
    expect(legBed.dist).toBeGreaterThan(20);
    expect(legBed.cot).toBeLessThan(finBed.cot);
    // In mid-water: legs produce ZERO thrust (normalLoad === 0 => tractionForce === 0), fins swim cleanly!
    expect(legWater.dist).toBe(0);
    expect(finWater.dist).toBeGreaterThan(20);
    expect(finWater.cot).toBeLessThan(legWater.cot);
  });

  it("enforces exact integer matter conservation, simplex budget, and unilateral contact across all 4 arms", () => {
    const modes: GaitMode[] = ["evolve", "single_actuator", "no_bed_traction", "free_thrust"];
    for (const mode of modes) {
      const w = gait(1699, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        w.check();
        expect(w.matter()).toBe(initMatter);
        for (const b of w.bodies) {
          expect(actSum(b.genome.act)).toBe(ACTUATOR_BUDGET);
          if (mode === "no_bed_traction" || mode === "free_thrust") {
            expect(b.tractionForce).toBe(0);
          }
        }
      }
      expect(w.bodies.length).toBeGreaterThan(10);
    }
  }, 90_000);
});
