import { describe, expect, it } from "vitest";
import {
  createGenesisCpuEngine,
  decodeGenome,
  encodeGenome,
  inspectClusterAtCell,
  type GenesisPreset,
} from "../src/genesis/model.ts";

describe("Genesis zero-class cellular multicellularity engine", () => {
  it("conserves exact integer matter every tick across all 5 presets", () => {
    const presets: GenesisPreset[] = [
      "cambrian_reef",
      "abyssal_vents",
      "coral_architects",
      "predator_bloom",
      "primordial_soup",
    ];
    for (let p = 0; p < presets.length; p++) {
      const eng = createGenesisCpuEngine(7001 + p, presets[p]);
      const initMatter = eng.buf.totalMatter;
      eng.check();
      for (let t = 0; t < 80; t++) {
        eng.step();
        eng.check();
      }
      const m = eng.metrics();
      expect(m.totalMatter).toBe(initMatter);
      expect(m.matterResidual).toBe(0);
      expect(m.aliveCells).toBeGreaterThan(200);
      expect(m.births).toBeGreaterThan(0);
    }
  });

  it("spontaneously evolves multicellular clusters from 100% single unbonded primordial cells", () => {
    const eng = createGenesisCpuEngine(7109, "primordial_soup");
    const m0 = eng.metrics();
    expect(m0.totalBonds).toBe(0);
    expect(m0.maxClusterSize).toBe(1);

    for (let t = 0; t < 180; t++) {
      eng.step();
      eng.check();
    }
    const m1 = eng.metrics();
    expect(m1.matterResidual).toBe(0);
    expect(m1.totalBonds).toBeGreaterThan(0);
    expect(m1.maxClusterSize).toBeGreaterThanOrEqual(2);
    expect(m1.roleEntropy).toBeGreaterThan(0.5);
  });

  it("preserves exact matter conservation across all sandbox tools & scalpel bond slicing", () => {
    const eng = createGenesisCpuEngine(7203, "cambrian_reef");
    for (let t = 0; t < 60; t++) eng.step();
    eng.check();

    // Upwell, eddy, anoxic pulse
    eng.stirUpwell(1280, 900);
    eng.check();
    eng.addEddy(1280, 760, 3.0);
    eng.pulseRedox(1280, 1100, true);
    for (let t = 0; t < 20; t++) {
      eng.step();
      eng.check();
    }

    // Find a bonded cell, inspect its cluster, mutate it, then slice its bonds with Scalpel!
    let target = -1;
    for (let i = 0; i < 4000; i++) {
      if ((eng.buf.meta[i * 4] & 1) === 1 && eng.buf.meta[i * 4 + 2] >= 2) {
        target = i;
        break;
      }
    }
    expect(target).toBeGreaterThanOrEqual(0);
    const cl = inspectClusterAtCell(eng.buf, target);
    expect(cl).not.toBeNull();
    expect(cl!.size).toBeGreaterThanOrEqual(2);
    expect(eng.mutateCluster(target, "radial")).toBe(true);
    eng.check();

    const bondsBefore = eng.metrics().totalBonds;
    const cuts = eng.scalpelSlice(eng.buf.posVel[target * 4], eng.buf.posVel[target * 4 + 1], 60);
    expect(cuts).toBeGreaterThan(0);
    expect(eng.metrics().totalBonds).toBeLessThan(bondsBefore);
    eng.check();

    // Verify 128-bit genome encode/decode fidelity
    const sample = cl!.genome;
    const [g0, g1, g2, g3] = encodeGenome(sample, 42);
    const dec = decodeGenome(g0, g1, g2, g3);
    expect(dec.cleaveAngleDeg).toBe(sample.cleaveAngleDeg);
    expect(dec.kinKey).toBe(sample.kinKey);
    expect(dec.baseRole).toBe(sample.baseRole);
  });
});
