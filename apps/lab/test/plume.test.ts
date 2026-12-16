import { describe, expect, it } from "vitest";
import {
  plume,
  computeShaftNormalization,
  evalShaftMultiplier,
  makeGradientFollowerGenome,
  assaySignedOrientation,
  FOUNDER_GENOME,
} from "../src/plume/model";
import { X, Z } from "../src/tidepool/water";

describe("Round 11 plume sub-cell continuous sensory fields", () => {
  it("normalizes shifting sunlit shafts to exact mean 1.0 matching uniform_world", () => {
    for (const tick of [0, 350, 912, 2400]) {
      const { shafts, meanRaw } = computeShaftNormalization(tick);
      let sum = 0;
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          sum += evalShaftMultiplier((x + 0.5) * 512, (z + 0.5) * 512, shafts, meanRaw);
        }
      }
      expect(sum / (X * Z)).toBeCloseTo(1.0, 10);
    }
  });

  it("conserves exact integer matter across all 4 modes and replays deterministically", () => {
    for (const mode of ["evolve", "blind_random", "replay_shuffled", "uniform_world"] as const) {
      const g = plume(1101, { mode });
      const init = g.totalMatter;
      expect(g.matter()).toBe(init);
      for (let i = 0; i < 1800; i++) {
        g.step();
        if (i % 150 === 0) g.check();
      }
      g.check();
      expect(g.matter()).toBe(init);
      expect(g.bodies.length).toBeGreaterThan(10);
    }
    const a = plume(1102, { mode: "evolve" });
    const b = plume(1102, { mode: "evolve" });
    for (let i = 0; i < 600; i++) { a.step(); b.step(); }
    expect(a.bodies.length).toBe(b.bodies.length);
    for (let i = 0; i < a.bodies.length; i++) {
      expect(a.bodies[i].x).toBe(b.bodies[i].x);
      expect(a.bodies[i].genome).toEqual(b.bodies[i].genome);
    }
  }, 90_000);

  it("passes signed chemotaxis & phototaxis assay sanity (follower attracts & flips negative under crossed L↔R; zero-weight founder is near 0)", () => {
    const follower = makeGradientFollowerGenome();
    const fc = assaySignedOrientation(follower, "chemo", false, 42);
    const fcCross = assaySignedOrientation(follower, "chemo", true, 42);
    const fl = assaySignedOrientation(follower, "light", false, 42);
    const flCross = assaySignedOrientation(follower, "light", true, 42);
    const zeroC = assaySignedOrientation(FOUNDER_GENOME, "chemo", false, 42);

    expect(fc.approach).toBeGreaterThan(0.15);
    expect(fcCross.approach).toBeLessThan(-0.10);
    expect(fl.approach).toBeGreaterThan(0.08);
    expect(flCross.approach).toBeLessThan(-0.05);
    expect(Math.abs(zeroC.approach)).toBeLessThan(0.05);
  });
});
