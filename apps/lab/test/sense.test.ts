import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FOUNDER_GENOME,
  evalController,
  sense,
  type SenseMode,
} from "../src/sense/model.ts";

describe("Sense (Round 6 — Sensory Evolution & Local Sensorimotor Control)", () => {
  it("contains zero findNearestTarget or SENSE_RADIUS target-seeking code", () => {
    const src = readFileSync(new URL("../src/sense/model.ts", import.meta.url), "utf8");
    expect(src).not.toContain("findNearestTarget");
    expect(src).not.toContain("SENSE_RADIUS");
  });

  it("initializes founders as zero-weight blind cruisers with zero directional bias", () => {
    const rPos = evalController(FOUNDER_GENOME.weights, [1, 1, 1, 1, 1, 1], 0, 0, 0, 0, "evolve");
    const rNeg = evalController(FOUNDER_GENOME.weights, [-1, -1, -1, -1, -1, 0], 0, 0, 0, 0, "evolve");
    expect(rPos.yawCmd).toBe(0);
    expect(rPos.pitchCmd).toBe(0);
    expect(rNeg.yawCmd).toBe(0);
    expect(rNeg.pitchCmd).toBe(0);
    expect(rPos.throttle).toBeGreaterThan(0.5);
  });

  it("conserves exact integer matter across all 5 control modes", () => {
    const modes: SenseMode[] = [
      "evolve",
      "blind_random",
      "memory_off",
      "shuffled_wiring",
      "omniscient_ref",
    ];
    for (const mode of modes) {
      const g = sense(301, { mode });
      const init = g.matter();
      g.check();
      for (let i = 0; i < 600; i++) {
        g.step();
        if (i % 150 === 149) {
          g.check();
          expect(g.matter()).toBe(init);
        }
      }
      g.check();
      expect(g.matter()).toBe(init);
    }
  });

  it("replays deterministically for the same seed", () => {
    const a = sense(305, { mode: "evolve" });
    const b = sense(305, { mode: "evolve" });
    for (let i = 0; i < 350; i++) {
      a.step();
      b.step();
    }
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.totalMeals).toBe(b.totalMeals);
    expect(a.nutrientTotal()).toBe(b.nutrientTotal());
  });
});
