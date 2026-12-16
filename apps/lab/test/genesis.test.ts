import { describe, expect, it } from "vitest";
import {
  CELL_WORLD_SCALE,
  CORAL_SOLID_THRESHOLD,
  GH,
  GW,
  MAX_BONDS,
  MAX_CELLS,
  ROLE_ANOXIC,
  ROLE_CALC,
  ROLE_MUSCLE,
  ROLE_PHAGO,
  ROLE_PHOTO,
  ROLE_SENSOR,
  captureEraArchive,
  createGenesisCpuEngine,
  decodeGenome,
  encodeGenome,
  inspectClusterAtCell,
  runEraDuel,
  type GenesisEpochKind,
  type GenesisPreset,
} from "../src/genesis/model.ts";

describe("Genesis v3 zero-class cellular multicellularity engine", () => {
  it("conserves exact integer matter every tick across all 6 presets (including 3-Basin Archipelago) and all 3 Epochs", () => {
    const presets: GenesisPreset[] = [
      "archipelago_reef",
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
      for (let t = 0; t < 70; t++) {
        if (t === 18) eng.triggerEpoch(epochs[p % epochs.length]);
        eng.step();
        eng.check();
      }
      const m = eng.metrics();
      expect(m.totalMatter).toBe(initMatter);
      expect(m.matterResidual).toBe(0);
      expect(m.aliveCells).toBeGreaterThan(200);
      expect(m.births).toBeGreaterThan(0);
      if (presets[p] === "archipelago_reef") {
        // All 3 basins populated
        expect(m.basinCounts[0]).toBeGreaterThan(20);
        expect(m.basinCounts[1]).toBeGreaterThan(20);
        expect(m.basinCounts[2]).toBeGreaterThan(20);
      }
    }
  });

  it("enforces bit-exact shadow-genome isolation (g3) across all v3 archipelago, cross-link, holobiont & reflex mechanics", () => {
    const a = createGenesisCpuEngine(7331, "archipelago_reef");
    const b = createGenesisCpuEngine(7331, "archipelago_reef");

    for (let i = 0; i < MAX_CELLS; i++) {
      if ((b.buf.meta[i * 4] & 1) === 1) {
        b.buf.genome[i * 4 + 3] = (b.buf.genome[i * 4 + 3] ^ 0xffffffff) >>> 0;
      }
    }

    for (let t = 0; t < 110; t++) {
      a.step();
      b.step();
    }
    a.check();
    b.check();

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

  it("spontaneously evolves multicellular clusters, morphospace diversity & role entropy from 100% single cells", () => {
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

  it("encodes/decodes all 128-bit v3 traits (detoxKey, holdfast, crossLink, holobiont, reflexGain) & morphogen core GRN", () => {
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
      detoxKey: 13,
      holdfastGene: true,
      crossLinkGene: true,
      holobiontGene: true,
      reflexGain: 3,
      shadowBits: 0xdeadbeef,
    };
    const [g0, g1, g2, g3] = encodeGenome(orig, 77);
    const dec = decodeGenome(g0, g1, g2, g3);

    expect(dec.detoxKey).toBe(13);
    expect(dec.holdfastGene).toBe(true);
    expect(dec.crossLinkGene).toBe(true);
    expect(dec.holobiontGene).toBe(true);
    expect(dec.reflexGain).toBe(3);
    expect(dec.coreRole).toBe(ROLE_CALC);
    expect(dec.shadowBits).toBe(0xdeadbeef);

    const eng = createGenesisCpuEngine(7401, "cambrian_reef");
    let interior = -1;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((eng.buf.meta[i * 4] & 1) === 1 && eng.buf.meta[i * 4 + 2] >= 2) {
        interior = i;
        break;
      }
    }
    expect(interior).toBeGreaterThanOrEqual(0);
    const existingKin = eng.buf.genome[interior * 4 + 0] & 0xff000000;
    eng.buf.genome[interior * 4 + 0] = ((g0 & 0x00ffffff) | existingKin) >>> 0;
    eng.buf.genome[interior * 4 + 1] = g1;
    eng.buf.genome[interior * 4 + 2] = g2;
    eng.buf.state[interior * 4 + 0] = 160;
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

  it("enforces asymmetric Red Queen lock-and-key predation (exact match vs toxic recoil) and electrical pain/reflex conduction", () => {
    const runBiteProbe = (detoxKey: number) => {
      const eng = createGenesisCpuEngine(7801, "primordial_soup");
      // Clear all cells except 1 (predator), 2 (prey), 3 (prey's bonded neighbor)
      for (let i = 0; i < MAX_CELLS; i++) {
        if ((eng.buf.meta[i * 4] & 1) === 1 && i !== 1 && i !== 2 && i !== 3) {
          eng.buf.meta[i * 4] = 0;
          eng.buf.gridMatter[0]++;
        }
      }
      const gPred = encodeGenome({
        cleaveAngleDeg: 0, adhesionProb: 0, maxBonds: 0, symmetryMirror: false,
        muscleAmp: 0, muscleFreq: 0.1, phaseLag: 0, kinKey: 0x00,
        baseRole: ROLE_PHAGO, interiorRole: ROLE_PHAGO, anoxicRole: ROLE_PHAGO, tipRole: ROLE_PHAGO,
        divEnergy: 210, morphSecretion: 0, detoxKey,
      });
      const gPrey = encodeGenome({
        cleaveAngleDeg: 0, adhesionProb: 1, maxBonds: 3, symmetryMirror: false,
        muscleAmp: 0.5, muscleFreq: 0.1, phaseLag: 0, kinKey: 0xf5, // toxinKey = 0x5
        baseRole: ROLE_MUSCLE, interiorRole: ROLE_MUSCLE, anoxicRole: ROLE_MUSCLE, tipRole: ROLE_MUSCLE,
        divEnergy: 210, morphSecretion: 0, reflexGain: 3,
      });
      const place = (idx: number, g: [number, number, number, number], role: number, x: number, y: number, lin: number) => {
        eng.buf.meta[idx * 4 + 0] = (1 | (role << 1) | ((g[0] >>> 24) << 8)) >>> 0;
        eng.buf.meta[idx * 4 + 1] = lin;
        eng.buf.meta[idx * 4 + 2] = 0;
        eng.buf.meta[idx * 4 + 3] = 0;
        eng.buf.posVel[idx * 4 + 0] = x;
        eng.buf.posVel[idx * 4 + 1] = y;
        eng.buf.posVel[idx * 4 + 2] = 0;
        eng.buf.posVel[idx * 4 + 3] = 0;
        eng.buf.state[idx * 4 + 0] = 120;
        eng.buf.genome[idx * 4 + 0] = g[0];
        eng.buf.genome[idx * 4 + 1] = g[1];
        eng.buf.genome[idx * 4 + 2] = g[2];
        eng.buf.genome[idx * 4 + 3] = g[3];
      };
      place(1, gPred, ROLE_PHAGO, 1200, 600, 1);
      place(2, gPrey, ROLE_MUSCLE, 1208, 600, 2);
      place(3, gPrey, ROLE_MUSCLE, 1224, 600, 2);
      // Bond 2 <-> 3
      eng.buf.bondPartner[2 * MAX_BONDS] = 3;
      eng.buf.bondRestLen[2 * MAX_BONDS] = 16;
      eng.buf.meta[2 * 4 + 2] = 1;
      eng.buf.bondPartner[3 * MAX_BONDS] = 2;
      eng.buf.bondRestLen[3 * MAX_BONDS] = 16;
      eng.buf.meta[3 * 4 + 2] = 1;

      eng.step();
      eng.check();
      const tornFlag = eng.buf.meta[2 * 4 + 3] & 1;
      const excPreyAfterBite = (eng.buf.meta[2 * 4 + 3] >>> 4) & 255;
      const predE = eng.buf.state[1 * 4 + 0];
      const preyE = eng.buf.state[2 * 4 + 0];
      // Step once more to confirm electrical reflex conducts to bonded neighbor!
      eng.step();
      eng.check();
      const neighborExc = (eng.buf.meta[3 * 4 + 3] >>> 4) & 255;
      return { predE, preyE, tornFlag, excPreyAfterBite, neighborExc };
    };

    const match = runBiteProbe(0x5); // mismatch = 0 (exact match!)
    const recoil = runBiteProbe(0xa); // 0x5 ^ 0xa = 0xf -> mismatch = 4 (toxic recoil!)
    expect(match.preyE).toBeLessThan(recoil.preyE - 25); // matched strike deals far more damage
    expect(match.predE).toBeGreaterThan(recoil.predE + 30); // matched gains ATP; mismatched suffers toxic recoil!
    expect(match.tornFlag).toBe(1); // matched strike marks prey bond for symmetric next-tick tearing
    expect(recoil.tornFlag).toBe(0); // mismatched strike does NOT tear bond
    expect(recoil.excPreyAfterBite).toBeGreaterThan(200); // bitten prey fires electrical pain spike
    expect(recoil.neighborExc).toBeGreaterThan(150); // action potential conducted down bond to neighbor!
  });

  it("forms closed kin loops (Euler cycles), cross-clade holobiont bonds, and coral holdfast anchors with Δ0 conservation", () => {
    const eng = createGenesisCpuEngine(7901, "primordial_soup");
    // Clear all cells except 1..5
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((eng.buf.meta[i * 4] & 1) === 1 && (i < 1 || i > 5)) {
        eng.buf.meta[i * 4] = 0;
        eng.buf.gridMatter[0]++;
      }
    }
    const gKinRing = encodeGenome({
      cleaveAngleDeg: 60, adhesionProb: 1, maxBonds: 4, symmetryMirror: false,
      muscleAmp: 0.1, muscleFreq: 0.1, phaseLag: 0, kinKey: 0x25,
      baseRole: ROLE_PHOTO, interiorRole: ROLE_PHOTO, anoxicRole: ROLE_PHOTO, tipRole: ROLE_PHOTO,
      divEnergy: 210, morphSecretion: 0, crossLinkGene: true, bondRestLen: 16,
    });
    const gHoloA = encodeGenome({
      cleaveAngleDeg: 0, adhesionProb: 1, maxBonds: 3, symmetryMirror: false,
      muscleAmp: 0, muscleFreq: 0.1, phaseLag: 0, kinKey: 0x05, // toxin=5
      baseRole: ROLE_PHOTO, interiorRole: ROLE_PHOTO, anoxicRole: ROLE_PHOTO, tipRole: ROLE_PHOTO,
      divEnergy: 210, morphSecretion: 0, holobiontGene: true, detoxKey: 0xa, holdfastGene: true, bondRestLen: 16,
    });
    const gHoloB = encodeGenome({
      cleaveAngleDeg: 0, adhesionProb: 1, maxBonds: 3, symmetryMirror: false,
      muscleAmp: 0, muscleFreq: 0.1, phaseLag: 0, kinKey: 0xfa, // kinDiff=8, toxin=0xa
      baseRole: ROLE_MUSCLE, interiorRole: ROLE_MUSCLE, anoxicRole: ROLE_MUSCLE, tipRole: ROLE_MUSCLE,
      divEnergy: 210, morphSecretion: 0, holobiontGene: true, detoxKey: 0x5, bondRestLen: 16,
    });

    const place = (idx: number, g: [number, number, number, number], role: number, x: number, y: number, lin: number) => {
      eng.buf.meta[idx * 4 + 0] = (1 | (role << 1) | ((g[0] >>> 24) << 8)) >>> 0;
      eng.buf.meta[idx * 4 + 1] = lin;
      eng.buf.meta[idx * 4 + 2] = 0;
      eng.buf.meta[idx * 4 + 3] = 0;
      eng.buf.posVel[idx * 4 + 0] = x;
      eng.buf.posVel[idx * 4 + 1] = y;
      eng.buf.posVel[idx * 4 + 2] = 0;
      eng.buf.posVel[idx * 4 + 3] = 0;
      eng.buf.state[idx * 4 + 0] = 120;
      eng.buf.genome[idx * 4 + 0] = g[0];
      eng.buf.genome[idx * 4 + 1] = g[1];
      eng.buf.genome[idx * 4 + 2] = g[2];
      eng.buf.genome[idx * 4 + 3] = g[3];
    };
    const link = (a: number, b: number) => {
      const ca = eng.buf.meta[a * 4 + 2];
      const cb = eng.buf.meta[b * 4 + 2];
      eng.buf.bondPartner[a * MAX_BONDS + ca] = b;
      eng.buf.bondRestLen[a * MAX_BONDS + ca] = 15;
      eng.buf.meta[a * 4 + 2] = ca + 1;
      eng.buf.bondPartner[b * MAX_BONDS + cb] = a;
      eng.buf.bondRestLen[b * MAX_BONDS + cb] = 15;
      eng.buf.meta[b * 4 + 2] = cb + 1;
    };

    // Cells 1-2-3 form a 3-cell open V-chain whose ends 1 and 3 are 14u apart -> should close into a triangle!
    place(1, gKinRing, ROLE_PHOTO, 900, 500, 10);
    place(2, gKinRing, ROLE_PHOTO, 907, 488, 10);
    place(3, gKinRing, ROLE_PHOTO, 914, 500, 10);
    link(1, 2);
    link(2, 3);

    // Cells 4 (Photo, lin 20, holdfastGene=true right above solid coral floor!) and 5 (Muscle, lin 30) 14u apart -> holobiont dock + anchor!
    const floorY = (GH - 4) * CELL_WORLD_SCALE + 8;
    const fx = Math.floor(1500 / CELL_WORLD_SCALE);
    const fy = Math.floor(floorY / CELL_WORLD_SCALE);
    expect(eng.buf.gridMatter[((fy + 1) * GW + fx) * 4 + 2]).toBeGreaterThanOrEqual(CORAL_SOLID_THRESHOLD);
    place(4, gHoloA, ROLE_PHOTO, 1500, floorY, 20);
    place(5, gHoloB, ROLE_MUSCLE, 1514, floorY, 30);

    eng.step();
    eng.check();

    const m = eng.metrics();
    expect(m.closedLoops).toBeGreaterThanOrEqual(1);
    expect(m.holobiontBonds).toBeGreaterThanOrEqual(1);
    expect(m.anchoredCells).toBeGreaterThanOrEqual(1);
    const ringCl = inspectClusterAtCell(eng.buf, 1);
    expect(ringCl!.cycleCount).toBe(1);
    const holoCl = inspectClusterAtCell(eng.buf, 4);
    expect(holoCl!.lineageCount).toBe(2);
    expect(holoCl!.anchoredCount).toBe(1);
  });

  it("runs paired conserved E1 Era Duels and symmetric bond rupture without residual", () => {
    const eng = createGenesisCpuEngine(7203, "archipelago_reef");
    const early = captureEraArchive(eng.buf);
    for (let t = 0; t < 80; t++) eng.step();
    eng.check();
    const late = captureEraArchive(eng.buf);

    const duel = runEraDuel(early, late, 8801, 100);
    expect(duel.matterResidual).toBe(0);
    expect(duel.earlyCells + duel.lateCells).toBeGreaterThan(200);
    expect(["early", "late", "tie"]).toContain(duel.winner);

    // Empty archive must return "invalid" rather than a fabricated tie!
    const invalidDuel = runEraDuel(early, { tick: 100, genomes: [] }, 8801, 100);
    expect(invalidDuel.winner).toBe("invalid");
    expect(invalidDuel.duelTicks).toBe(0);

    // Confirm scalpel slicing, tools & exact epoch duration
    eng.stirUpwell(1280, 900);
    eng.addEddy(1280, 760, 3.0);
    eng.pulseRedox(1280, 1100, true);
    eng.triggerEpoch("reef_quake");
    expect(eng.epochRemaining).toBe(140);
    for (let t = 0; t < 15; t++) {
      eng.step();
      eng.check();
    }
    expect(eng.epochRemaining).toBe(125);
  });
});
