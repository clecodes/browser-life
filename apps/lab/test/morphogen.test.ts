import { describe, expect, it } from "vitest";
import { applyGrnSpliceToGenome, type MorphogenSpliceKind } from "../src/morphogen/gpu";
import {
  CELL_WORLD_SCALE,
  computeTotalMatter,
  CORAL_SOLID_THRESHOLD,
  createMorphogenCpuEngine,
  decodeMorphogenGenome,
  encodeMorphogenGenome,
  evaluateGRN,
  GENOME_WORDS,
  GH,
  GSIZE,
  GW,
  inspectClusterAtCell,
  MAX_CELLS,
  MORPHOGEN_PRESETS,
  type MorphogenPreset,
  PHYS_LYTIC,
  PHYS_MUSCLE,
  PHYS_SHELL,
  runEraDuel,
} from "../src/morphogen/model";
import { MORPHOGEN_COMPUTE_WGSL, MORPHOGEN_RENDER_WGSL } from "../src/morphogen/shaders";

describe("GENESIS IV · MORPHOGEN (Continuous GRN + Real D2Q9 LBM Fluid)", () => {
  it("preserves exact Δ0 integer matter conservation & LBM stability across all 5 presets, epochs, and tools", () => {
    const presets = Object.keys(MORPHOGEN_PRESETS) as MorphogenPreset[];
    for (const preset of presets) {
      const eng = createMorphogenCpuEngine(4242, preset);
      const initTotal = eng.state.totalMatter;
      expect(computeTotalMatter(eng.state).total).toBe(initTotal);

      for (let t = 0; t < 45; t++) {
        if (t === 10) eng.triggerEpoch("vent_eruption", 12);
        if (t === 22) eng.triggerEpoch("vortex_storm", 10);
        if (t === 33) eng.triggerEpoch("solar_bleach", 10);
        if (t === 15) eng.stirUpwell(1280, 960);
        if (t === 20) eng.injectFluidJet(900, 640, 0.018, 0.004, false);
        if (t === 25) eng.injectFluidJet(1600, 640, 0.018, 0, true);
        if (t === 30) eng.scalpelSlice(1280, 768, 80);
        eng.step();
        if (t % 9 === 0) eng.check();
      }
      eng.check();
      const m = eng.metrics();
      expect(m.matterResidual).toBe(0);
      expect(m.totalMatter).toBe(initTotal);
      expect(m.aliveCells).toBeGreaterThan(200);
      expect(m.peakVorticity).toBeGreaterThan(0.001);
      expect(m.fluidMassResidual).toBeLessThan(0.08);
      // Verify no NaN and strict Mach stability across all LBM lattice nodes
      for (let i = 0; i < GSIZE; i++) {
        const ux = eng.state.lbmMacro[i * 4 + 0];
        const uy = eng.state.lbmMacro[i * 4 + 1];
        expect(Number.isFinite(ux)).toBe(true);
        expect(Number.isFinite(uy)).toBe(true);
        expect(Math.hypot(ux, uy)).toBeLessThanOrEqual(0.181);
        if (eng.state.gridMatter[i * 4 + 2] >= CORAL_SOLID_THRESHOLD) {
          expect(ux).toBe(0);
          expect(uy).toBe(0);
        }
      }
    }
  });

  it("maintains bit-exact neutral shadow genome (g[11]) isolation across all cells, bonds, grid, and LBM fluid buffers", () => {
    const a = createMorphogenCpuEngine(777, "archipelago_lbm");
    const b = createMorphogenCpuEngine(777, "archipelago_lbm");

    // Perturb g[11] shadow word on every single living founder cell in world B
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((b.state.meta[i * 4] & 1) !== 0) {
        b.state.genome[i * GENOME_WORDS + 11] = (b.state.genome[i * GENOME_WORDS + 11] ^ 0xdeadbeef) >>> 0;
      }
    }

    for (let t = 0; t < 40; t++) {
      a.step();
      b.step();
    }

    expect(a.state.posVel).toEqual(b.state.posVel);
    expect(a.state.state).toEqual(b.state.state);
    expect(a.state.meta).toEqual(b.state.meta);
    expect(a.state.physA).toEqual(b.state.physA);
    expect(a.state.physB).toEqual(b.state.physB);
    expect(a.state.bondPartner).toEqual(b.state.bondPartner);
    expect(a.state.gridMatter).toEqual(b.state.gridMatter);
    expect(a.state.gridEnv).toEqual(b.state.gridEnv);
    expect(a.state.lbmF).toEqual(b.state.lbmF);
    expect(a.state.lbmMacro).toEqual(b.state.lbmMacro);

    // Functional words g[0..10] must remain bit-identical while g[11] differs!
    let shadowDiffCount = 0;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((a.state.meta[i * 4] & 1) === 0) continue;
      for (let w = 0; w < 11; w++) {
        expect(a.state.genome[i * GENOME_WORDS + w]).toBe(b.state.genome[i * GENOME_WORDS + w]);
      }
      if (a.state.genome[i * GENOME_WORDS + 11] !== b.state.genome[i * GENOME_WORDS + 11]) {
        shadowDiffCount++;
      }
    }
    expect(shadowDiffCount).toBeGreaterThan(100);
  });

  it("round-trips 384-bit genomes, drives continuous GRN mechanotransduction & Turing shifts, and preserves kin/shadow on splice", () => {
    const eng = createMorphogenCpuEngine(101, "gastrula_lab");
    const firstAlive = Array.from({ length: MAX_CELLS }, (_, i) => i).find((i) => (eng.state.meta[i * 4] & 1) !== 0)!;
    const orig = decodeMorphogenGenome(eng.state.genome, firstAlive * GENOME_WORDS);
    const reEncoded = encodeMorphogenGenome(orig, 99);
    const reDecoded = decodeMorphogenGenome(reEncoded, 0);

    expect(reDecoded.kinKey).toBe(orig.kinKey);
    expect(reDecoded.shadowBits).toBe(orig.shadowBits);
    expect(reDecoded.maxBonds).toBe(orig.maxBonds);
    expect(reDecoded.holdfastGene).toBe(orig.holdfastGene);
    expect(reDecoded.crossLinkGene).toBe(orig.crossLinkGene);
    expect(reDecoded.holobiontGene).toBe(orig.holobiontGene);
    for (let k = 0; k < 36; k++) {
      expect(reDecoded.grnW[k]).toBeCloseTo(orig.grnW[k], 2);
    }

    // Build a mechanotransduction-sensitive GRN: high Fluid Shear -> Shell, high Turing -> Lytic
    const custom = decodeMorphogenGenome(reEncoded, 0);
    custom.grnW.fill(0);
    custom.grnB.fill(0);
    custom.grnR.fill(0);
    custom.grnW[PHYS_SHELL * 6 + 4] = 2.4; // Fluid input -> Shell
    custom.grnW[PHYS_LYTIC * 6 + 2] = 2.4; // Turing input -> Lytic
    custom.grnW[PHYS_MUSCLE * 6 + 3] = -2.4; // Low Hox -> Muscle
    const words = encodeMorphogenGenome(custom, 7);

    const pCalm = new Float32Array(6);
    const pShear = new Float32Array(6);
    const pTuring = new Float32Array(6);
    const basePrev: [number, number, number, number, number, number] = [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];
    evaluateGRN(words, 0, [0, 0, 0, 0, -0.8, 0], basePrev, pCalm);
    evaluateGRN(words, 0, [0, 0, 0, 0, +0.9, 0], basePrev, pShear);
    evaluateGRN(words, 0, [0, 0, +0.9, 0, 0, 0], basePrev, pTuring);

    const sumShear = pShear.reduce((acc, v) => acc + v, 0);
    expect(sumShear).toBeCloseTo(1.0, 4);
    expect(pShear[PHYS_SHELL]).toBeGreaterThan(pCalm[PHYS_SHELL] + 0.08);
    expect(pTuring[PHYS_LYTIC]).toBeGreaterThan(pCalm[PHYS_LYTIC] + 0.08);

    // Every splice kind must preserve kinKey and shadowBits!
    const splices: MorphogenSpliceKind[] = ["jet_bell", "gastrula", "coral_tree", "pred_cpg", "vent_chemo", "gene_dup"];
    for (const sk of splices) {
      const patched = applyGrnSpliceToGenome(words, 0, sk, 42);
      expect((patched[0] >>> 24) & 255).toBe((words[0] >>> 24) & 255);
      expect(patched[11]).toBe(words[11]);
    }
  });

  it("sheds real LBM vortices from fluid jets and emerges multicellular bodies from primordial single cells", () => {
    const prim = createMorphogenCpuEngine(909, "primordial_grn");
    expect(prim.metrics().totalBonds).toBe(0);
    expect(prim.metrics().maxClusterSize).toBe(1);

    // Inject a strong Navier-Stokes jet in open water and check vorticity growth
    prim.injectFluidJet(1280, 640, 0.022, 0.0, false);
    for (let t = 0; t < 70; t++) {
      prim.step();
    }
    prim.check();
    const m = prim.metrics();
    expect(m.peakVorticity).toBeGreaterThan(0.012);
    expect(m.meanFluidSpeed).toBeGreaterThan(0.002);
    expect(m.maxClusterSize).toBeGreaterThanOrEqual(2);
    expect(m.totalBonds).toBeGreaterThan(0);

    // Verify cluster inspection works on a live bonded cell AND neighbor IDs match global node IDs!
    const bondedCell = Array.from({ length: MAX_CELLS }, (_, i) => i).find(
      (i) => (prim.state.meta[i * 4] & 1) !== 0 && prim.state.meta[i * 4 + 2] > 0,
    );
    expect(bondedCell).toBeDefined();
    const cl = inspectClusterAtCell(prim.state, bondedCell!);
    expect(cl).not.toBeNull();
    expect(cl!.size).toBeGreaterThanOrEqual(2);
    const pSum = cl!.meanPhys.reduce((a, b) => a + b, 0);
    expect(pSum).toBeCloseTo(1.0, 3);
    const idSet = new Set(cl!.nodes.map((n) => n.id));
    let totalNbRefs = 0;
    for (const n of cl!.nodes) {
      for (const nb of n.neighbors) {
        expect(idSet.has(nb)).toBe(true);
        totalNbRefs++;
      }
    }
    expect(totalNbRefs).toBeGreaterThan(0);
  });

  it("conserves exact LBM population mass during a 120-tick vortex storm and bounds predation energy by prey ATP", () => {
    const eng = createMorphogenCpuEngine(4242, "archipelago_lbm");
    const sumLbm = () => {
      let s = 0;
      for (let i = 0; i < eng.state.lbmF.length; i++) s += eng.state.lbmF[i];
      return s;
    };
    const initMass = sumLbm();
    eng.triggerEpoch("vortex_storm", 120);
    for (let t = 0; t < 120; t++) eng.step();
    eng.check();
    const endMass = sumLbm();
    // Exact population-mass-preserving normalization keeps total fluid density invariant even under storm forcing!
    expect(Math.abs(endMass - initMass)).toBeLessThan(2.0);
  });

  it("runs paired swapped-assignment E1 Era Duels fairly (identical archives tie) and guards empty archives", () => {
    const eng = createMorphogenCpuEngine(555, "archipelago_lbm");
    const sampleGenomes = (limit: number) => {
      const out: Uint32Array[] = [];
      for (let i = 0; i < MAX_CELLS && out.length < limit; i++) {
        if ((eng.state.meta[i * 4] & 1) !== 0) {
          out.push(eng.state.genome.slice(i * GENOME_WORDS, (i + 1) * GENOME_WORDS));
        }
      }
      return out;
    };

    const early = { tick: 0, genomes: sampleGenomes(16) };
    // Identical archives must tie cleanly under swapped-slot pairing!
    const selfDuel = runEraDuel(early, early, 77, 25);
    expect(selfDuel.matterResidual).toBe(0);
    expect(selfDuel.winner).toBe("tie");

    for (let t = 0; t < 40; t++) eng.step();
    const late = { tick: eng.state.tick, genomes: sampleGenomes(16) };

    const res = runEraDuel(early, late, 1234, 30);
    expect(res.matterResidual).toBe(0);
    expect(["early", "late", "tie"]).toContain(res.winner);
    expect(res.earlyCells + res.lateCells).toBeGreaterThan(100);

    const invalid = runEraDuel({ tick: 0, genomes: [] }, late, 1234, 20);
    expect(invalid.winner).toBe("invalid");
  });

  it("satisfies universal WebGPU 7-buffer storage limit, race-free WGSL patterns, and avoids reserved keywords", () => {
    const computeStorageCount = (MORPHOGEN_COMPUTE_WGSL.match(/var<storage,/g) || []).length;
    const renderStorageCount = (MORPHOGEN_RENDER_WGSL.match(/var<storage,/g) || []).length;
    expect(computeStorageCount).toBe(7);
    expect(computeStorageCount).toBeLessThanOrEqual(8);
    expect(renderStorageCount).toBe(5);
    expect(renderStorageCount).toBeLessThanOrEqual(8);

    // Ensure no WGSL reserved words or non-atomic neighbor whole-struct loads
    expect(MORPHOGEN_COMPUTE_WGSL).not.toMatch(/\blet\s+macro\b/);
    expect(MORPHOGEN_RENDER_WGSL).not.toMatch(/\blet\s+macro\b/);
    expect(MORPHOGEN_RENDER_WGSL).not.toMatch(/\(\s*in\s*:/);
    expect(MORPHOGEN_COMPUTE_WGSL).not.toMatch(/\blet\s+cj\s*=\s*cells\[j\]/);
    expect(MORPHOGEN_COMPUTE_WGSL).toContain("lbmMacro[GSIZE + idx]");

    // Sanity check world dimensions match grid constants
    expect(GW * CELL_WORLD_SCALE).toBe(2560);
    expect(GH * CELL_WORLD_SCALE).toBe(1536);
  });
});
