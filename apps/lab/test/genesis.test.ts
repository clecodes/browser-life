import { describe, expect, it } from "vitest";
import {
  CELL_WORLD_SCALE,
  GW,
  MAX_BONDS,
  MAX_CELLS,
  ROLE_ANOXIC,
  ROLE_CALC,
  ROLE_MUSCLE,
  ROLE_PHAGO,
  ROLE_PHOTO,
  ROLE_SENSOR,
  createGenesisCpuEngine,
  decodeGenome,
  encodeGenome,
  inspectClusterAtCell,
  type GenesisEpochKind,
  type GenesisPreset,
} from "../src/genesis/model.ts";

describe("Genesis zero-class cellular multicellularity engine", () => {
  it("conserves exact integer matter every tick across all 5 presets and all 3 conserved Epoch disturbances", () => {
    const presets: GenesisPreset[] = [
      "cambrian_reef",
      "abyssal_vents",
      "coral_architects",
      "predator_bloom",
      "primordial_soup",
    ];
    const epochs: GenesisEpochKind[] = ["vent_eruption", "solar_bleach", "reef_quake"];

    for (let p = 0; p < presets.length; p++) {
      const eng = createGenesisCpuEngine(7001 + p, presets[p]);
      const initMatter = eng.buf.totalMatter;
      eng.check();
      for (let t = 0; t < 80; t++) {
        if (t === 20) eng.triggerEpoch(epochs[p % epochs.length]);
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

  it("enforces bit-exact shadow-genome isolation (perturbing all 32 g3 bits never alters physical state)", () => {
    const a = createGenesisCpuEngine(7331, "cambrian_reef");
    const b = createGenesisCpuEngine(7331, "cambrian_reef");

    // Scramble every founder cell's shadow word g3 in world B
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((b.buf.meta[i * 4] & 1) === 1) {
        b.buf.genome[i * 4 + 3] = (b.buf.genome[i * 4 + 3] ^ 0xffffffff) >>> 0;
      }
    }

    for (let t = 0; t < 120; t++) {
      a.step();
      b.step();
    }
    a.check();
    b.check();

    // Every physical buffer must match bit-for-bit!
    expect(b.buf.posVel).toEqual(a.buf.posVel);
    expect(b.buf.state).toEqual(a.buf.state);
    expect(b.buf.meta).toEqual(a.buf.meta);
    expect(b.buf.bondPartner).toEqual(a.buf.bondPartner);
    expect(b.buf.bondRestLen).toEqual(a.buf.bondRestLen);
    expect(b.buf.bondRestAng).toEqual(a.buf.bondRestAng);
    expect(b.buf.bondPhaseOff).toEqual(a.buf.bondPhaseOff);
    expect(b.buf.gridMatter).toEqual(a.buf.gridMatter);
    expect(b.buf.gridEnv).toEqual(a.buf.gridEnv);
    expect(b.buf.gridFlow).toEqual(a.buf.gridFlow);

    let g3Diffs = 0;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((a.buf.meta[i * 4] & 1) === 0) continue;
      expect(b.buf.genome[i * 4 + 0]).toBe(a.buf.genome[i * 4 + 0]);
      expect(b.buf.genome[i * 4 + 1]).toBe(a.buf.genome[i * 4 + 1]);
      expect(b.buf.genome[i * 4 + 2]).toBe(a.buf.genome[i * 4 + 2]);
      if (b.buf.genome[i * 4 + 3] !== a.buf.genome[i * 4 + 3]) g3Diffs++;
    }
    expect(g3Diffs).toBeGreaterThan(100);
  });

  it("spontaneously evolves multicellular clusters, morphospace diversity & role entropy from 100% unbonded single cells", () => {
    const eng = createGenesisCpuEngine(7109, "primordial_soup");
    const m0 = eng.metrics();
    expect(m0.totalBonds).toBe(0);
    expect(m0.maxClusterSize).toBe(1);
    expect(m0.morphoDiversity).toBe(0);

    for (let t = 0; t < 240; t++) {
      eng.step();
      eng.check();
    }
    const m1 = eng.metrics();
    expect(m1.matterResidual).toBe(0);
    expect(m1.totalBonds).toBeGreaterThan(0);
    expect(m1.maxClusterSize).toBeGreaterThanOrEqual(3);
    expect(m1.morphoDiversity).toBeGreaterThanOrEqual(1);
    expect(m1.roleEntropy).toBeGreaterThan(0.5);
    expect(m1.shadowDiversity).toBeGreaterThan(0.2);
  });

  it("encodes/decodes all 128-bit traits and expresses 5-state morphogen/redox GRN fates accurately", () => {
    const orig = {
      cleaveAngleDeg: 60,
      adhesionProb: 12 / 15,
      maxBonds: 5,
      symmetryMirror: true,
      muscleAmp: 11 / 15,
      muscleFreq: 0.06 + (9 / 15) * 0.22,
      phaseLag: ((10 / 15) * 2 - 1) * 1.45,
      kinKey: 0xa7,
      baseRole: ROLE_PHOTO,
      interiorRole: ROLE_MUSCLE,
      anoxicRole: ROLE_ANOXIC,
      tipRole: ROLE_SENSOR,
      coreRole: ROLE_CALC,
      divEnergy: 115 + (8 / 15) * 95,
      morphSecretion: 9 / 15,
      morphThreshold: 0.15 + (6 / 15) * 0.8,
      contactInhibit: 10,
      propaguleBurst: true,
      bondRestLen: 11.5 + (10 / 15) * 11.0,
      bendStiffness: 0.12 + (11 / 15) * 0.4,
      buoyancyBias: ((4 / 15) * 2 - 1) * 0.06,
      sensorTarget: 4,
      bondStrength: 34 + (12 / 15) * 30,
      anoxicTol: 0.2 + (7 / 15) * 0.35,
      shadowBits: 0xdeadbeef,
    };
    const [g0, g1, g2, g3] = encodeGenome(orig, 77);
    const dec = decodeGenome(g0, g1, g2, g3);

    expect(dec.cleaveAngleDeg).toBe(orig.cleaveAngleDeg);
    expect(dec.maxBonds).toBe(orig.maxBonds);
    expect(dec.symmetryMirror).toBe(true);
    expect(dec.kinKey).toBe(orig.kinKey);
    expect(dec.baseRole).toBe(ROLE_PHOTO);
    expect(dec.interiorRole).toBe(ROLE_MUSCLE);
    expect(dec.anoxicRole).toBe(ROLE_ANOXIC);
    expect(dec.tipRole).toBe(ROLE_SENSOR);
    expect(dec.coreRole).toBe(ROLE_CALC);
    expect(dec.contactInhibit).toBe(10);
    expect(dec.propaguleBurst).toBe(true);
    expect(dec.sensorTarget).toBe(4);
    expect(dec.shadowBits).toBe(0xdeadbeef);
    expect(dec.bondRestLen).toBeCloseTo(orig.bondRestLen, 4);
    expect(dec.bendStiffness).toBeCloseTo(orig.bendStiffness, 4);
    expect(dec.morphThreshold).toBeCloseTo(orig.morphThreshold, 4);
    expect(dec.anoxicTol).toBeCloseTo(orig.anoxicTol, 4);

    // Verify live morphogen-gated coreRole differentiation in CPU engine
    const eng = createGenesisCpuEngine(7401, "cambrian_reef");
    // Find an alive interior cell (bc >= 2)
    let interior = -1;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((eng.buf.meta[i * 4] & 1) === 1 && eng.buf.meta[i * 4 + 2] >= 2) {
        interior = i;
        break;
      }
    }
    expect(interior).toBeGreaterThanOrEqual(0);
    // Keep interior's existing kinKey so its own cluster-mates don't treat it as foreign prey!
    const existingKin = eng.buf.genome[interior * 4 + 0] & 0xff000000;
    eng.buf.genome[interior * 4 + 0] = ((g0 & 0x00ffffff) | existingKin) >>> 0;
    eng.buf.genome[interior * 4 + 1] = g1;
    eng.buf.genome[interior * 4 + 2] = g2;
    eng.buf.state[interior * 4 + 0] = 160;
    const gx = Math.floor(eng.buf.posVel[interior * 4 + 0] / CELL_WORLD_SCALE);
    const gy = Math.floor(eng.buf.posVel[interior * 4 + 1] / CELL_WORLD_SCALE);
    const gIdx = gy * GW + gx;
    // Inject high O2 (> anoxicTol) and high morphogen (> morphThreshold)
    eng.buf.gridEnv[gIdx * 4 + 1] = 0.85;
    eng.buf.gridEnv[gIdx * 4 + 2] = 0.95;

    // Step up to 16 ticks until GRN fires for this cell
    for (let t = 0; t < 16; t++) {
      const cgx = Math.floor(eng.buf.posVel[interior * 4 + 0] / CELL_WORLD_SCALE);
      const cgy = Math.floor(eng.buf.posVel[interior * 4 + 1] / CELL_WORLD_SCALE);
      eng.buf.gridEnv[(cgy * GW + cgx) * 4 + 1] = 0.85;
      eng.buf.gridEnv[(cgy * GW + cgx) * 4 + 2] = 0.95;
      eng.step();
    }
    eng.check();
    expect((eng.buf.meta[interior * 4] >>> 1) & 7).toBe(ROLE_CALC);
  });

  it("preserves exact conservation across tools, genome splicing, bauplan inspection, phagocyte tearing & scalpel slicing", () => {
    const eng = createGenesisCpuEngine(7203, "predator_bloom");
    for (let t = 0; t < 60; t++) eng.step();
    eng.check();

    eng.stirUpwell(1280, 900);
    eng.check();
    eng.addEddy(1280, 760, 3.0);
    eng.pulseRedox(1280, 1100, true);
    // Verify exact epoch duration (140 ticks for reef_quake)
    eng.triggerEpoch("reef_quake");
    expect(eng.epochKind).toBe("reef_quake");
    expect(eng.epochRemaining).toBe(140);
    for (let t = 0; t < 20; t++) {
      eng.step();
      eng.check();
    }
    expect(eng.epochKind).toBe("reef_quake");
    expect(eng.epochRemaining).toBe(120);

    // Find a bonded cell, inspect its Bauplan schematic, verify shadow g3 is untouched by splice!
    let target = -1;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((eng.buf.meta[i * 4] & 1) === 1 && eng.buf.meta[i * 4 + 2] >= 2) {
        target = i;
        break;
      }
    }
    expect(target).toBeGreaterThanOrEqual(0);
    const cl = inspectClusterAtCell(eng.buf, target);
    expect(cl).not.toBeNull();
    expect(cl!.size).toBeGreaterThanOrEqual(3);
    expect(cl!.nodes.length).toBe(cl!.size);
    expect(cl!.elongation).toBeGreaterThanOrEqual(1);
    const shadowBefore = eng.buf.genome[target * 4 + 3];

    expect(eng.mutateCluster(target, "radial")).toBe(true);
    expect(eng.buf.genome[target * 4 + 3]).toBe(shadowBefore);
    eng.check();

    // Confirm scalpel slicing reduces bonds with Δ0 conservation
    const bondsBefore = eng.metrics().totalBonds;
    const cuts = eng.scalpelSlice(eng.buf.posVel[target * 4], eng.buf.posVel[target * 4 + 1], 60);
    expect(cuts).toBeGreaterThan(0);
    expect(eng.metrics().totalBonds).toBeLessThan(bondsBefore);
    eng.check();

    // Verify a direct foreign Phagocyte bite tears a prey's bond while preserving Δ0 conservation!
    let prey = -1;
    for (let i = 0; i < MAX_CELLS; i++) {
      if (
        (eng.buf.meta[i * 4] & 1) === 1 &&
        eng.buf.meta[i * 4 + 2] >= 1 &&
        ((eng.buf.meta[i * 4] >>> 1) & 7) !== ROLE_CALC
      ) {
        prey = i;
        break;
      }
    }
    let hunter = -1;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((eng.buf.meta[i * 4] & 1) === 1 && i !== prey && eng.buf.meta[i * 4 + 2] === 0) {
        hunter = i;
        break;
      }
    }
    expect(prey).toBeGreaterThanOrEqual(0);
    expect(hunter).toBeGreaterThanOrEqual(0);
    const preyKin = (eng.buf.genome[prey * 4 + 0] >>> 24) & 255;
    const foreignKin = (preyKin ^ 0xff) & 255;
    eng.buf.genome[hunter * 4 + 0] = ((eng.buf.genome[hunter * 4 + 0] & 0x00ffffff) | (foreignKin << 24)) >>> 0;
    eng.buf.meta[hunter * 4] = (1 | (ROLE_PHAGO << 1) | (foreignKin << 8)) >>> 0;
    eng.buf.posVel[hunter * 4 + 0] = eng.buf.posVel[prey * 4 + 0] + 6;
    eng.buf.posVel[hunter * 4 + 1] = eng.buf.posVel[prey * 4 + 1];
    eng.buf.state[prey * 4 + 0] = 120;
    eng.buf.state[hunter * 4 + 0] = 120;
    const preyBondsBefore = eng.buf.meta[prey * 4 + 2];
    const bitesBefore = eng.metrics().bites;
    eng.step();
    eng.check();
    expect(eng.metrics().bites).toBeGreaterThan(bitesBefore);
    expect(eng.buf.meta[prey * 4 + 2]).toBeLessThan(preyBondsBefore);
    expect(MAX_BONDS).toBe(6);
  });

  it("applies symmetric bond rupture independent of cell index order", () => {
    const runProbe = (strongIdx: number, weakIdx: number) => {
      const eng = createGenesisCpuEngine(7601, "primordial_soup");
      // Clear all cells except strongIdx & weakIdx, returning matter cleanly
      for (let i = 0; i < MAX_CELLS; i++) {
        if ((eng.buf.meta[i * 4] & 1) === 1 && i !== strongIdx && i !== weakIdx) {
          eng.buf.meta[i * 4] = 0;
          eng.buf.gridMatter[0]++;
        }
      }
      const gStrong = encodeGenome({
        cleaveAngleDeg: 0, adhesionProb: 1, maxBonds: 2, symmetryMirror: false,
        muscleAmp: 0, muscleFreq: 0.1, phaseLag: 0, kinKey: 10,
        baseRole: ROLE_PHOTO, interiorRole: ROLE_PHOTO, anoxicRole: ROLE_PHOTO, tipRole: ROLE_PHOTO,
        divEnergy: 200, morphSecretion: 0, bondStrength: 64, bondRestLen: 15,
      });
      const gWeak = encodeGenome({
        cleaveAngleDeg: 0, adhesionProb: 1, maxBonds: 2, symmetryMirror: false,
        muscleAmp: 0, muscleFreq: 0.1, phaseLag: 0, kinKey: 10,
        baseRole: ROLE_PHOTO, interiorRole: ROLE_PHOTO, anoxicRole: ROLE_PHOTO, tipRole: ROLE_PHOTO,
        divEnergy: 200, morphSecretion: 0, bondStrength: 34, bondRestLen: 15,
      });
      for (const [idx, g, px] of [[strongIdx, gStrong, 1200], [weakIdx, gWeak, 1245]] as const) {
        eng.buf.meta[idx * 4 + 0] = (1 | (ROLE_PHOTO << 1) | (10 << 8)) >>> 0;
        eng.buf.meta[idx * 4 + 2] = 1;
        eng.buf.posVel[idx * 4 + 0] = px;
        eng.buf.posVel[idx * 4 + 1] = 600;
        eng.buf.posVel[idx * 4 + 2] = 0;
        eng.buf.posVel[idx * 4 + 3] = 0;
        eng.buf.state[idx * 4 + 0] = 120;
        eng.buf.state[idx * 4 + 1] = 0;
        eng.buf.genome[idx * 4 + 0] = g[0];
        eng.buf.genome[idx * 4 + 1] = g[1];
        eng.buf.genome[idx * 4 + 2] = g[2];
        eng.buf.genome[idx * 4 + 3] = g[3];
      }
      eng.buf.bondPartner[strongIdx * MAX_BONDS] = weakIdx;
      eng.buf.bondRestLen[strongIdx * MAX_BONDS] = 15;
      eng.buf.bondPartner[weakIdx * MAX_BONDS] = strongIdx;
      eng.buf.bondRestLen[weakIdx * MAX_BONDS] = 15;
      eng.step();
      eng.check();
      return {
        strongVx: eng.buf.posVel[strongIdx * 4 + 2],
        weakVx: eng.buf.posVel[weakIdx * 4 + 2],
        bonds: eng.metrics().totalBonds,
      };
    };

    const fwd = runProbe(1, 2);
    const rev = runProbe(2, 1);
    expect(fwd.bonds).toBe(0);
    expect(rev.bonds).toBe(0);
    // Neither side receives a one-sided spring impulse (both rupture symmetrically!)
    expect(Math.abs(fwd.strongVx - rev.strongVx)).toBeLessThan(0.05);
    expect(Math.abs(fwd.strongVx)).toBeLessThan(0.3);
  });
});
