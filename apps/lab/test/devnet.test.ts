import { describe, expect, it } from "vitest";
import {
  FOUNDER_DEV_GENOME,
  buildDevGeometry,
  cloneDevGenome,
  devnet,
  homogenizeDevGenome,
  validateDevGenome,
  type DevMode,
} from "../src/devnet/model.ts";

describe("Round 18 devnet variable-length modular developmental grammar", () => {
  it("eliminates free geometry from identical-module subdivision at fixed body mass", () => {
    const base = cloneDevGenome(FOUNDER_DEV_GENOME);
    const m = { attachParent: -1, angle: 0, aspect: 4, mix: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 }, activateMass: 3 };
    base.modules = [m];
    const g1 = buildDevGeometry(base, 12);

    const dup = cloneDevGenome(base);
    for (let k = 1; k < 5; k++) {
      dup.modules.push({ attachParent: k - 1, angle: 0, aspect: 4, mix: { ...m.mix }, activateMass: 3 });
    }
    const g5 = buildDevGeometry(dup, 12);

    expect(g5.expressedCount).toBe(5);
    // Subdividing identical mass into 5 identical modules MUST NOT grant free photo, thrust, drag reduction, or jaw crush!
    expect(g5.geom.photoAreaTop).toBeCloseTo(g1.geom.photoAreaTop, 6);
    expect(g5.geom.thrustLever).toBeCloseTo(g1.geom.thrustLever, 6);
    expect(g5.geom.frontalDrag).toBeCloseTo(g1.geom.frontalDrag, 6);
    expect(g5.geom.netDensity).toBe(g1.geom.netDensity);
    expect(g5.geom.jawCrushFactor).toBeLessThanOrEqual(g1.geom.jawCrushFactor + 1e-6);

    // Homogenization preserves genome validity and module count
    const hom = homogenizeDevGenome(FOUNDER_DEV_GENOME);
    expect(validateDevGenome(hom)).toBe(true);
    expect(hom.modules.length).toBe(FOUNDER_DEV_GENOME.modules.length);
  });

  it("enforces exact matter conservation, acyclic parent indices, and mode constraints across all 4 arms", () => {
    const modes: DevMode[] = ["evolve", "fixed_genome", "neutral_duplication", "uniform_world"];
    for (const mode of modes) {
      const w = devnet(1799, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 1200; i++) {
        w.step();
        w.check();
        expect(w.matter()).toBe(initMatter);
        for (const b of w.bodies) {
          if (mode === "fixed_genome") expect(b.genome.modules.length).toBe(2);
          if (mode === "neutral_duplication") expect(b.expressedCount).toBeLessThanOrEqual(2);
        }
      }
      expect(w.bodies.length).toBeGreaterThan(10);
    }
  }, 60_000);
});
