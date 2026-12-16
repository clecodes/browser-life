import { describe, expect, it } from "vitest";
import {
  apportionColumnPhotons,
  larva,
  metaDistance,
  type LarvaMode,
} from "../src/larva/model.ts";
import { getLightShafts } from "../src/plume/model.ts";
import { X, Z } from "../src/tidepool/water.ts";

describe("Round 15 larva biphasic dispersal & paid cue-gated metamorphosis", () => {
  it("matches per-tick integer incident photon budget identically between patchy and uniform modes", () => {
    const patchy = new Int32Array(X * Z);
    const uniform = new Int32Array(X * Z);
    for (const t of [0, 120, 480, 1234, 9999]) {
      const shafts = getLightShafts(t);
      for (const sun of [0, 35, 72, 100]) {
        const totP = apportionColumnPhotons(sun, shafts, false, patchy);
        const totU = apportionColumnPhotons(sun, shafts, true, uniform);
        let sumP = 0, sumU = 0;
        for (let i = 0; i < X * Z; i++) {
          expect(patchy[i]).toBeGreaterThanOrEqual(0);
          sumP += patchy[i];
          sumU += uniform[i];
        }
        expect(totP).toBe(sun * X * Z);
        expect(totU).toBe(sun * X * Z);
        expect(sumP).toBe(sumU);
      }
    }
  });

  it("enforces exact matter conservation and irreversible paid finite-duration metamorphosis across all 4 modes", () => {
    const modes: LarvaMode[] = ["evolve", "uniform_world", "no_ontogeny", "age_only"];
    for (const mode of modes) {
      const w = larva(1499, { mode });
      const initMatter = w.totalMatter;
      const seenAdults = new Set<number>();
      for (let step = 0; step < 1200; step++) {
        w.step();
        w.check();
        expect(w.matter()).toBe(initMatter);
        for (const b of w.bodies) {
          if (b.stage === "adult") seenAdults.add(b.id);
          // Once adult, a body must NEVER revert back to larva or remodeling!
          if (seenAdults.has(b.id)) expect(b.stage).toBe("adult");
          if (b.stage === "remodeling") {
            expect(b.remodelTotal).toBeGreaterThanOrEqual(6);
            expect(b.remodelLeft).toBeGreaterThanOrEqual(0);
          }
          expect(metaDistance(b.genome) % 2).toBe(0);
        }
      }
      expect(w.bodies.length).toBeGreaterThan(0);
      if (mode === "no_ontogeny") expect(w.metaEnergySpent).toBe(0);
      if (mode === "evolve") expect(w.metaCompleted).toBeGreaterThan(0);
    }
  });
});
