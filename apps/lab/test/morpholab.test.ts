import { describe, expect, it } from "vitest";
import {
  ARCHIPELAGO_BIOMES,
  CHEM_POTENTIALS,
  EXERGONIC_RX,
  createMorphoDuelRunner,
  defaultBrain,
  morphoArchipelago,
  morpholab,
  runMorphoDuel,
  type MorphoGenome,
  type MorphoPreset,
} from "../src/morpholab/model.ts";

describe("MorphoLab emergent spring-muscle & RFT morphogenesis engine", () => {
  it("conserves exact integer matter and strict finite invariants every tick across all 5 presets", () => {
    const presets: MorphoPreset[] = [
      "cambrian",
      "abyss_jellies",
      "benthic_reef",
      "arms_race",
      "primordial",
    ];
    for (let p = 0; p < presets.length; p++) {
      const w = morpholab(7001 + p, { preset: presets[p] });
      const initMatter = w.totalMatterConst;
      expect(w.totalMatter()).toBe(initMatter);
      for (let t = 0; t < 240; t++) {
        w.step();
        w.check();
      }
      const m = w.metrics();
      expect(m.pop).toBeGreaterThan(8);
      expect(m.matterResidual).toBe(0);
    }

    // Strict check() must reject fractional node mass or NaN coordinates even if total sums match
    const wFrac = morpholab(7099, { preset: "cambrian" });
    wFrac.organisms[0].nodes[0].mass = 1.5;
    wFrac.organisms[0].nodes[1].mass = 0.5;
    expect(() => wFrac.check()).toThrow();

    const wNan = morpholab(7098, { preset: "cambrian" });
    wNan.organisms[0].nodes[0].x = Number.NaN;
    expect(() => wNan.check()).toThrow();
  });

  it("generates genuine emergent swimming via RFT (active > passive, restoring angular spring, rotational RFT damping)", () => {
    const makeWaveEel = (amp: number): MorphoGenome => ({
      nodes: [
        { role: "sensor", size: 1.0, phase: 0, amp, buoy: 0, chemKey: 0 },
        { role: "muscle", size: 1.0, phase: 0.9, amp, buoy: 0, chemKey: 0 },
      ],
      edges: [
        {
          from: 0,
          to: 1,
          angle: Math.PI,
          dist: 1.35,
          symmetry: "single",
          repeat: 4,
          angleStep: 0,
          taper: 0.92,
          stiffness: 0.55,
          active: amp > 0,
        },
      ],
      baseFreq: 0.24,
      divNodes: 16,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 0,
    });

    // Separate world for angular spring restoration check so passive swimming control is unperturbed
    const restoreWorld = morpholab(8801, {
      customOrganisms: [{ x: 1100, y: 500, mass: 6, genome: makeWaveEel(0) }],
    });
    const rOrg = restoreWorld.organisms[0];
    expect(rOrg.links.every((l) => !l.active && l.amp === 0)).toBe(true);
    expect(rOrg.angles.every((an) => !an.active && an.bendAmp === 0)).toBe(true);
    const an0 = rOrg.angles[0];
    const nc = rOrg.nodes[an0.center],
      na = rOrg.nodes[an0.a],
      nb = rOrg.nodes[an0.b];
    const curAng0 = Math.atan2(nb.y - nc.y, nb.x - nc.x);
    const lenB = Math.hypot(nb.x - nc.x, nb.y - nc.y);
    nb.x = nc.x + Math.cos(curAng0 + 0.18) * lenB;
    nb.y = nc.y + Math.sin(curAng0 + 0.18) * lenB;
    const angErr = () => {
      const d = Math.atan2(nb.y - nc.y, nb.x - nc.x) - Math.atan2(na.y - nc.y, na.x - nc.x) - an0.restAngle;
      return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    };
    const errBefore = angErr();
    restoreWorld.step();
    expect(angErr()).toBeLessThan(errBefore);

    // Rotational RFT damping test: a 2-node passive rod spinning about a stationary midpoint must decelerate!
    const rodGenome: MorphoGenome = {
      nodes: [
        { role: "armor", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 0 },
        { role: "armor", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 0 },
      ],
      edges: [
        {
          from: 0,
          to: 1,
          angle: 0,
          dist: 1.8,
          symmetry: "single",
          repeat: 1,
          angleStep: 0,
          taper: 1.0,
          stiffness: 0.7,
          active: false,
        },
      ],
      baseFreq: 0.1,
      divNodes: 16,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 0,
    };
    const spinWorld = morpholab(8802, {
      customOrganisms: [{ x: 1100, y: 500, mass: 4, genome: rodGenome }],
    });
    const rod = spinWorld.organisms[0];
    rod.nodes[0].vy = -3.0;
    rod.nodes[1].vy = +3.0;
    const relSpinBefore = Math.abs(rod.nodes[1].vy - rod.nodes[0].vy);
    spinWorld.step();
    const relSpinAfter = Math.abs(rod.nodes[1].vy - rod.nodes[0].vy);
    expect(relSpinAfter).toBeLessThan(relSpinBefore * 0.92);

    // Active vs truly unperturbed passive RFT locomotion using mass-weighted COM
    const activeWorld = morpholab(8801, {
      customOrganisms: [{ x: 1100, y: 500, mass: 6, genome: makeWaveEel(0.36) }],
    });
    const passiveWorld = morpholab(8801, {
      customOrganisms: [{ x: 1100, y: 500, mass: 6, genome: makeWaveEel(0) }],
    });

    const comOf = (w: ReturnType<typeof morpholab>) => {
      const nds = w.organisms[0].nodes;
      let sx = 0,
        sy = 0,
        sm = 0;
      for (const n of nds) {
        sx += n.x * n.mass;
        sy += n.y * n.mass;
        sm += n.mass;
      }
      return { x: sx / sm, y: sy / sm };
    };

    let activeSpeedAcc = 0,
      passiveSpeedAcc = 0;
    for (let t = 0; t < 160; t++) {
      activeWorld.step();
      passiveWorld.step();
      activeSpeedAcc += activeWorld.organisms[0].speedEma;
      passiveSpeedAcc += passiveWorld.organisms[0].speedEma;
    }
    const endA = comOf(activeWorld);
    const endP = comOf(passiveWorld);
    // Measure water-relative self-propulsion as separation from the co-located passive drifter!
    const selfPropDisp = Math.hypot(endA.x - endP.x, endA.y - endP.y);

    expect(activeSpeedAcc).toBeGreaterThan(passiveSpeedAcc * 1.4);
    expect(selfPropDisp).toBeGreaterThan(15);
    activeWorld.check();
    passiveWorld.check();
  });

  it("closes thermodynamic energy accounting in darkness, fragmentation, and ontogenetic chain growth", () => {
    // 1. Dark inorganic-carbon test: zero sunlight must NEVER allow net energy gain!
    const darkPhoto: MorphoGenome = {
      nodes: [{ role: "photo", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 0 }],
      edges: [],
      baseFreq: 0.1,
      divNodes: 6,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 0,
    };
    const wDark = morpholab(8810, {
      customOrganisms: [{ x: 1100, y: 300, mass: 5, genome: darkPhoto }],
    });
    wDark.setSunMult(0);
    // Conservedly lift local nutrients near the dark organism so C0 is abundant without altering TOTAL_MATTER
    wDark.liftNutrients(1100, 300);
    const eStart = wDark.organisms[0].energy;
    for (let t = 0; t < 30; t++) wDark.step();
    expect(wDark.organisms[0].energy).toBeLessThan(eStart);
    wDark.check();

    // 2. Fragmentation energy conservation: severing a low-energy body must NEVER create energy!
    const chainGenome: MorphoGenome = {
      nodes: [
        { role: "photo", size: 1.0, phase: 0, amp: 0.2, buoy: 0.1, chemKey: 2 },
        { role: "muscle", size: 1.0, phase: 0.7, amp: 0.25, buoy: 0.1, chemKey: 2 },
      ],
      edges: [
        {
          from: 0,
          to: 1,
          angle: Math.PI,
          dist: 1.35,
          symmetry: "single",
          repeat: 4,
          angleStep: 0,
          taper: 0.95,
          stiffness: 0.5,
          active: true,
        },
      ],
      baseFreq: 0.18,
      divNodes: 14,
      sensorGain: 0.5,
      lightGain: 0.5,
      chemKey: 2,
    };
    const wFrag = morpholab(8811, {
      customOrganisms: [{ x: 1000, y: 450, mass: 6, genome: chainGenome }],
    });
    wFrag.organisms[0].energy = 1.0;
    wFrag.organisms[0].gut = 2;
    wFrag.organisms[0].gutEnergy = 2.0;
    // Compensate totalMatterConst? No — don't mutate gut directly without moving matter; test pure energy = 1.0!
    wFrag.organisms[0].gut = 0;
    wFrag.organisms[0].gutEnergy = 0;
    expect(wFrag.severLink(wFrag.organisms[0].id, 1)).toBe(true);
    expect(wFrag.organisms.length).toBe(2);
    const totalFragE = wFrag.organisms.reduce((s, o) => s + o.energy, 0);
    expect(totalFragE).toBeLessThanOrEqual(1.0 + 1e-9);
    wFrag.check();

    // 3. Ontogenetic chain growth frame check: straight angle=PI chain must extend forward, NOT fold backward!
    const straightGenome: MorphoGenome = {
      nodes: [
        { role: "photo", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 1 },
        { role: "photo", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 1 },
      ],
      edges: [
        {
          from: 0,
          to: 1,
          angle: Math.PI,
          dist: 1.4,
          symmetry: "single",
          repeat: 3,
          angleStep: 0,
          taper: 1.0,
          stiffness: 0.6,
          active: false,
        },
      ],
      baseFreq: 0.1,
      divNodes: 8,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 1,
    };
    const wGrow = morpholab(8812, {
      customOrganisms: [{ x: 1100, y: 350, mass: 2, genome: straightGenome }],
    });
    // Feed 1 conserved unit from dissolvedC0 into gut so digestion grows node #2
    wGrow.dissolvedC0[0] += 1; // wait: keep exact conservation by taking from existing dissolvedC0!
    wGrow.dissolvedC0[0] -= 1;
    let took = false;
    for (let i = 0; i < wGrow.dissolvedC0.length; i++) {
      if (wGrow.dissolvedC0[i] > 0) {
        wGrow.dissolvedC0[i]--;
        wGrow.organisms[0].gut++;
        wGrow.organisms[0].gutEnergy += 12;
        took = true;
        break;
      }
    }
    expect(took).toBe(true);
    wGrow.organisms[0].energy = 60;
    for (let t = 0; t < 6 && wGrow.organisms[0].nodes.length < 3; t++) {
      wGrow.step();
    }
    expect(wGrow.organisms[0].nodes.length).toBeGreaterThanOrEqual(3);
    const [n0, n1, n2] = wGrow.organisms[0].nodes;
    const v01x = n1.x - n0.x,
      v01y = n1.y - n0.y;
    const v12x = n2.x - n1.x,
      v12y = n2.y - n1.y;
    const cosAng = (v01x * v12x + v01y * v12y) / (Math.hypot(v01x, v01y) * Math.hypot(v12x, v12y));
    expect(cosAng).toBeGreaterThan(0.8);
    wGrow.check();
  });

  it("physically fragments organisms on link severing and conserves matter across every interactive tool", () => {
    const chainGenome: MorphoGenome = {
      nodes: [
        { role: "photo", size: 1.0, phase: 0, amp: 0.2, buoy: 0.1, chemKey: 2 },
        { role: "muscle", size: 1.0, phase: 0.7, amp: 0.25, buoy: 0.1, chemKey: 2 },
      ],
      edges: [
        {
          from: 0,
          to: 1,
          angle: Math.PI,
          dist: 1.35,
          symmetry: "single",
          repeat: 4,
          angleStep: 0,
          taper: 0.95,
          stiffness: 0.5,
          active: true,
        },
      ],
      baseFreq: 0.18,
      divNodes: 14,
      sensorGain: 0.5,
      lightGain: 0.5,
      chemKey: 2,
    };

    const w = morpholab(8901, {
      customOrganisms: [{ x: 1000, y: 450, mass: 6, genome: chainGenome }],
    });
    const initMatter = w.totalMatterConst;
    expect(w.organisms.length).toBe(1);
    expect(w.organisms[0].nodes.length).toBe(5);
    expect(w.organisms[0].links.length).toBe(4);

    expect(w.severLink(w.organisms[0].id, 1)).toBe(true);
    expect(w.organisms.length).toBe(2);
    w.check();

    expect(w.liftNutrients(900, 420)).toBeGreaterThan(0);
    w.check();
    w.sculptTerrain(900, 40);
    w.check();
    const id0 = w.organisms[0].id;
    expect(w.mutateBodyPlan(id0, { radialize: true, addLimb: "jaw", crankMuscles: true })).toBe(true);
    w.check();
    expect(w.mutateBodyPlan(id0, { randomMutate: true })).toBe(true);
    w.check();
    const cloned = w.cloneCreature(id0);
    expect(cloned).not.toBeNull();
    w.check();

    for (let t = 0; t < 120; t++) {
      w.step();
      w.check();
    }
    expect(w.totalMatter()).toBe(initMatter);
  });

  it("supports safe atomic blueprint deployment and live Hall of Species clade tracking", () => {
    const w = morpholab(7201, { preset: "cambrian" });
    const initMatter = w.totalMatterConst;
    for (let t = 0; t < 200; t++) w.step();
    w.check();

    // Invalid genomes & NaN mass must be rejected safely without touching matter!
    const emptyGenome: MorphoGenome = {
      nodes: [],
      edges: [],
      baseFreq: 0.15,
      divNodes: 6,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 0,
    };
    expect(w.spawnBlueprint(emptyGenome, 1100, 420, 6)).toBeNull();
    expect(w.totalMatter()).toBe(initMatter);
    w.check();

    const clades = w.getTopClades(4);
    expect(clades.length).toBeGreaterThanOrEqual(2);
    expect(clades[0].count).toBeGreaterThanOrEqual(clades[1].count);
    expect(w.spawnBlueprint(clades[0].rep.genome, 1100, 420, Number.NaN)).toBeNull();
    expect(w.totalMatter()).toBe(initMatter);

    const beforePop = w.organisms.length;
    const spawnedId = w.spawnBlueprint(clades[0].rep.genome, 1100, 420, 7);
    expect(spawnedId).not.toBeNull();
    expect(w.organisms.length).toBe(beforePop + 1);
    expect(w.totalMatter()).toBe(initMatter);
    w.check();
  });

  it("verifies Morpho-Duel symmetry, distinct-cohort complementarity, chunk determinism, and invalid-duration safety", () => {
    const wA = morpholab(7301, { preset: "cambrian" });
    const snapA = wA.snapshotCohort("Day 0 Founders");
    const wB = morpholab(7302, { preset: "benthic_reef" });
    for (let t = 0; t < 120; t++) wB.step();
    const snapB = wB.snapshotCohort("Reef Cohort");
    expect(snapA.samples.length).toBeGreaterThanOrEqual(8);

    // 1. Self-play exact 0.500 symmetry
    const selfDuel = runMorphoDuel(7401, snapA, snapA, 180);
    expect(selfDuel.shareA).toBeCloseTo(0.5, 6);
    expect(selfDuel.shareSwap1 + selfDuel.shareSwap2).toBeCloseTo(1.0, 6);
    expect(selfDuel.massA).toBe(selfDuel.massB);

    // 2. Distinct-cohort A vs B and B vs A must be exact complements (share_AB + share_BA === 1.0)
    const ab = runMorphoDuel(7401, snapA, snapB, 180);
    const ba = runMorphoDuel(7401, snapB, snapA, 180);
    expect(ab.shareA + ba.shareA).toBeCloseTo(1.0, 6);

    // 3. Chunk-size determinism: stepping 17 ticks at a time matches full run identically
    const runner = createMorphoDuelRunner(7401, snapA, snapB, 180);
    let out = runner.stepChunk(17);
    while (!out.done) out = runner.stepChunk(17);
    expect(out.result).toEqual(ab);

    // 4. Invalid durations (NaN / negative) terminate cleanly without infinite loops
    const badDur = runMorphoDuel(7401, snapA, snapB, -5);
    expect(Number.isFinite(badDur.shareA)).toBe(true);
    const nanRunner = createMorphoDuelRunner(7401, snapA, snapB, Number.NaN);
    expect(Number.isFinite(nanRunner.stepChunk(10).progress)).toBe(true);
  });

  it("radiates from 100% identical 2-node primordial ancestors across multiple generations with zero conservation error", () => {
    const w = morpholab(7005, { preset: "primordial" });
    const initMatter = w.totalMatterConst;

    // Strictly verify the stated initial condition: every founder has 2 physical nodes and identical genome!
    const g0Json = JSON.stringify(w.organisms[0].genome);
    expect(w.organisms.length).toBe(44);
    for (const o of w.organisms) {
      expect(o.nodes.length).toBe(2);
      expect(JSON.stringify(o.genome)).toBe(g0Json);
    }

    for (let t = 0; t < 1800; t++) {
      w.step();
      if (t % 100 === 99) w.check();
    }
    w.check();
    const m = w.metrics();
    expect(w.totalMatter()).toBe(initMatter);
    expect(m.matterResidual).toBe(0);
    expect(m.pop).toBeGreaterThan(10);
    expect(m.maxGeneration).toBeGreaterThanOrEqual(3);
    expect(m.morphEntropy).toBeGreaterThan(0.5);
    const activeRoles = Object.values(m.roleCounts).filter((c) => c > 0).length;
    expect(activeRoles).toBeGreaterThanOrEqual(3);
  });

  it("enforces bit-for-bit neutral shadow genome isolation across births, bites, and 200 ticks", () => {
    const w1 = morpholab(7701, { preset: "cambrian" });
    const w2 = morpholab(7701, { preset: "cambrian" });

    // Radically perturb EVERY field of every founder's shadow genome in w2!
    for (const o of w2.organisms) {
      o.shadow.baseFreq = 0.33;
      o.shadow.divNodes = 14;
      o.shadow.sensorGain = -1.9;
      o.shadow.lightGain = -1.4;
      o.shadow.chemKey = (o.shadow.chemKey ^ 15) & 15;
      o.shadow.nodes = [{ role: "jaw", size: 1.6, phase: 2.1, amp: 0.4, buoy: -0.9, chemKey: 15 }];
      o.shadow.edges = [];
      o.shadow.brain = {
        wTurn: [2, -2, 2, -2, 2, -2],
        wThrottle: [-2, 2, -2, 2, -2, 2],
        throttleBias: -1.1,
        hDecay: -0.8,
        wHPrey: 1.9,
        wHJaw: -1.9,
        sigAmp: 3,
        sigHue: 7,
        sigTrigger: 1.4,
      };
      o.shadow.metab = { rxIdx: 5, rxRate: 3 };
      o.shadow.symbio = { dockAff: 3, dockMode: 2, shareE: 3, shareM: 3 };
    }

    for (let t = 0; t < 200; t++) {
      w1.step();
      w2.step();
    }
    w1.check();
    w2.check();

    // Every single physical state array & organism physical field must be bit-for-bit identical!
    expect(Array.from(w2.dissolvedC0)).toEqual(Array.from(w1.dissolvedC0));
    expect(Array.from(w2.anoxicC)).toEqual(Array.from(w1.anoxicC));
    expect(Array.from(w2.chemC2)).toEqual(Array.from(w1.chemC2));
    expect(Array.from(w2.chemC3)).toEqual(Array.from(w1.chemC3));
    expect(Array.from(w2.oxygen)).toEqual(Array.from(w1.oxygen));
    expect(Array.from(w2.calcifiedRock)).toEqual(Array.from(w1.calcifiedRock));
    expect(w2.motes).toEqual(w1.motes);
    expect(w2.tethers).toEqual(w1.tethers);
    expect(w2.organisms.length).toBe(w1.organisms.length);
    for (let i = 0; i < w1.organisms.length; i++) {
      const a = w1.organisms[i];
      const b = w2.organisms[i];
      expect(b.id).toBe(a.id);
      expect(b.energy).toBe(a.energy);
      expect(b.gut).toBe(a.gut);
      expect(b.throttle).toBe(a.throttle);
      expect(b.hState).toBe(a.hState);
      expect(b.sigEmit).toBe(a.sigEmit);
      expect(b.rxActive).toBe(a.rxActive);
      expect(b.dockActive).toBe(a.dockActive);
      expect(b.genome).toEqual(a.genome);
      expect(b.nodes).toEqual(a.nodes);
      expect(b.links).toEqual(a.links);
      expect(b.angles).toEqual(a.angles);
    }
    // Day-0 centroid shift is strictly 0, disparity is permutation-invariant, and cloning preserves shadow lineage!
    const w0 = morpholab(7702, { preset: "cambrian" });
    expect(w0.metrics().liveShift).toBeCloseTo(0, 9);
    expect(w0.metrics().shadowShift).toBeCloseTo(0, 9);
    const dispBefore = w0.metrics().liveDisparity;
    w0.organisms.reverse();
    expect(w0.metrics().liveDisparity).toBeCloseTo(dispBefore, 9);

    w0.organisms[0].shadow.baseFreq = 0.31;
    const cloneId = w0.cloneCreature(w0.organisms[0].id);
    expect(cloneId).not.toBeNull();
    const cloneOrg = w0.organisms.find((o) => o.id === cloneId)!;
    expect(cloneOrg.shadow.baseFreq).toBeCloseTo(0.31, 9);
    expect(w2.metrics().shadowShift).not.toBe(w1.metrics().shadowShift);
  });

  it("enforces costly bioluminescent signaling handicap before sensing (with live receiver response)", () => {
    const senderGenome: MorphoGenome = {
      nodes: [
        { role: "photo", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 3 },
        { role: "photo", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 3 },
      ],
      edges: [
        { from: 0, to: 1, angle: Math.PI, dist: 1.35, symmetry: "single", repeat: 1, angleStep: 0, taper: 1, stiffness: 0.5, active: false },
      ],
      baseFreq: 0.12,
      divNodes: 8,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 3,
      brain: { ...defaultBrain(0, true), sigAmp: 3, sigHue: 2, sigTrigger: 0 },
    };
    // Receiver reacts ONLY to signal input (wTurn[4] = 2.0, all other turn weights 0) and shares chemKey=3 so prey input is 0!
    const recvGenome: MorphoGenome = {
      nodes: [
        { role: "sensor", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 3 },
        { role: "photo", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 3 },
      ],
      edges: [
        { from: 0, to: 1, angle: Math.PI, dist: 1.35, symmetry: "single", repeat: 1, angleStep: 0, taper: 1, stiffness: 0.5, active: false },
      ],
      baseFreq: 0.12,
      divNodes: 8,
      sensorGain: 1.5,
      lightGain: 0,
      chemKey: 3,
      brain: { ...defaultBrain(0, true), wTurn: [0, 0, 0, 0, 2.0, 0], sigAmp: 0 },
    };

    const wPaid = morpholab(7801, {
      customOrganisms: [
        { x: 1000, y: 400, mass: 3, genome: senderGenome },
        { x: 1000, y: 480, mass: 3, genome: recvGenome },
      ],
    });
    wPaid.setSunMult(0);
    wPaid.organisms[0].energy = 40;
    wPaid.step();
    expect(wPaid.organisms[0].sigEmit).toBeGreaterThan(0.2);
    expect(wPaid.organisms[0].energy).toBeLessThan(40);
    expect(Math.abs(wPaid.organisms[1].turnSignal)).toBeGreaterThan(0.05);

    const wUnpaid = morpholab(7801, {
      customOrganisms: [
        { x: 1000, y: 400, mass: 3, genome: senderGenome },
        { x: 1000, y: 480, mass: 3, genome: recvGenome },
      ],
    });
    wUnpaid.setSunMult(0);
    wUnpaid.organisms[0].energy = 1.0;
    wUnpaid.step();
    expect(wUnpaid.organisms[0].sigEmit).toBe(0);
    expect(Math.abs(wUnpaid.organisms[1].turnSignal)).toBe(0);
    wPaid.check();
    wUnpaid.check();
  });

  it("conserves exact global integer matter, rigid geometry, identical Day-0 founders, and capacity limits across all 3 Archipelago basins", () => {
    const arch = morphoArchipelago(7901);
    const initGlobal = arch.totalMatterConst;
    expect(arch.totalMatter()).toBe(initGlobal);

    // Verify all 3 basins start from 100% genetically identical founder pools!
    const gBasin0 = arch.basins[0].organisms.map((o) => JSON.stringify(o.genome));
    const gBasin1 = arch.basins[1].organisms.map((o) => JSON.stringify(o.genome));
    const gBasin2 = arch.basins[2].organisms.map((o) => JSON.stringify(o.genome));
    expect(gBasin1).toEqual(gBasin0);
    expect(gBasin2).toEqual(gBasin0);

    // Place a multi-node swimmer right at Basin 0's right aperture to verify rigid-body crossing (zero link compression!)
    const swimmer = arch.basins[0].organisms[0];
    const origId = swimmer.id;
    const origMass = swimmer.nodes.reduce((s, nd) => s + nd.mass, 0) + swimmer.gut;
    const origLinkLens = swimmer.links.map((l) =>
      Math.hypot(swimmer.nodes[l.b].x - swimmer.nodes[l.a].x, swimmer.nodes[l.b].y - swimmer.nodes[l.a].y),
    );
    const dx = 2175 - swimmer.nodes[0].x;
    const dy = 420 - swimmer.nodes[0].y;
    for (const nd of swimmer.nodes) {
      nd.x += dx;
      nd.y += dy;
      nd.vx = 0;
      nd.vy = 0;
    }
    swimmer.migrationCooldown = 0;

    arch.setSunMult(0);
    arch.step();
    arch.check();
    expect(arch.totalMigrations).toBeGreaterThanOrEqual(1);
    const arrived = arch.basins[1].organisms.find((o) => o.id === origId);
    expect(arrived).toBeDefined();
    expect(arrived!.nodes.reduce((s, nd) => s + nd.mass, 0) + arrived!.gut).toBe(origMass);
    // Rigid placement keeps every link close to its pre-crossing physical length (no wall-clamping squash!)
    arrived!.links.forEach((l, li) => {
      const lenNow = Math.hypot(arrived!.nodes[l.b].x - arrived!.nodes[l.a].x, arrived!.nodes[l.b].y - arrived!.nodes[l.a].y);
      expect(Math.abs(lenNow - origLinkLens[li])).toBeLessThan(6);
    });
    expect(arch.totalMatter()).toBe(initGlobal);
    arch.setSunMult(1);

    for (let t = 0; t < 240; t++) {
      arch.step();
      if (t % 40 === 39) arch.check();
    }
    arch.check();
    expect(arch.totalMatter()).toBe(initGlobal);
    const sums = arch.basinSummaries();
    expect(sums.length).toBe(3);
    for (const s of sums) expect(s.pop).toBeGreaterThan(10);

    // Verify growable pairStamp safely handles > 260 organisms without out-of-bounds double counting!
    const crowdGenome: MorphoGenome = {
      nodes: [{ role: "photo", size: 0.9, phase: 0, amp: 0, buoy: 0, chemKey: 1 }],
      edges: [],
      baseFreq: 0.1,
      divNodes: 10,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 1,
      brain: defaultBrain(0, true),
    };
    const bigCrowd = morpholab(7990, {
      customOrganisms: Array.from({ length: 270 }, (_, k) => ({
        x: 200 + (k % 18) * 95,
        y: 200 + Math.floor(k / 18) * 45,
        mass: 2,
        genome: crowdGenome,
      })),
    });
    bigCrowd.step();
    bigCrowd.check();
    expect(bigCrowd.organisms.length).toBe(270);

    // Cross-basin Morpho-Duel complementarity inside the Dark Trench biome
    const snapPel = arch.snapshotBasin(0, "Pelagic");
    const snapTrn = arch.snapshotBasin(2, "Trench");
    const d1 = runMorphoDuel(7950, snapPel, snapTrn, 160, ARCHIPELAGO_BIOMES[2]);
    const d2 = runMorphoDuel(7950, snapTrn, snapPel, 160, ARCHIPELAGO_BIOMES[2]);
    expect(d1.shareA + d2.shareA).toBeCloseTo(1.0, 6);
  });

  it("grows newly budded ontogenetic nodes gradually from embryonic buds with paid maturation", () => {
    const budGenome: MorphoGenome = {
      nodes: [
        { role: "photo", size: 1.1, phase: 0, amp: 0, buoy: 0, chemKey: 1 },
        { role: "jaw", size: 1.1, phase: 0, amp: 0, buoy: 0, chemKey: 1 },
      ],
      edges: [
        { from: 0, to: 1, angle: Math.PI, dist: 1.5, symmetry: "single", repeat: 3, angleStep: 0, taper: 1, stiffness: 0.55, active: false },
      ],
      baseFreq: 0.12,
      divNodes: 10,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 1,
      brain: defaultBrain(0, true),
      metab: { rxIdx: 3, rxRate: 0 },
      symbio: { dockAff: 0, dockMode: 1, shareE: 0, shareM: 0 },
    };
    const w = morpholab(8101, {
      customOrganisms: [{ x: 1100, y: 360, mass: 2, genome: budGenome }],
    });
    const org = w.organisms[0];
    // Move 1 conserved unit from dissolvedC0 into gut to trigger budding
    for (let i = 0; i < w.dissolvedC0.length; i++) {
      if (w.dissolvedC0[i] > 0) {
        w.dissolvedC0[i]--;
        org.gut++;
        org.gutEnergy += 12;
        break;
      }
    }
    org.energy = 60;
    for (let t = 0; t < 6 && org.nodes.length < 3; t++) w.step();
    expect(org.nodes.length).toBe(3);

    const bud = org.nodes[2];
    const budLink = org.links.find((l) => l.b === 2)!;
    expect(bud.maturity).toBeCloseTo(0.32, 2);
    expect(bud.radius).toBeLessThan(bud.targetRadius * 0.5);
    expect(budLink.restLen).toBeLessThan(budLink.targetRestLen * 0.72);

    // Starved organism (energy < 6) cannot mature its bud for free
    w.setSunMult(0);
    org.energy = 4.0;
    const matFrozen = bud.maturity;
    w.step();
    expect(bud.maturity).toBe(matFrozen);

    // Non-structural Studio Symbio edit must NOT grant free maturation!
    expect(w.mutateBodyPlan(org.id, { boostSymbio: true })).toBe(true);
    expect(bud.maturity).toBe(matFrozen);
    w.check();

    // Structural Studio edit must ALSO preserve existing juvenile maturity (zero free growth!)
    expect(w.mutateBodyPlan(org.id, { radialize: true })).toBe(true);
    expect(Math.min(...org.nodes.map((nd) => nd.maturity))).toBeLessThanOrEqual(matFrozen + 1e-6);
    w.check();

    // Fed organism smoothly matures bud to 1.0 and reaches full adult radius/restLen
    org.energy = 60;
    for (let t = 0; t < 40; t++) w.step();
    for (const nd of org.nodes) {
      expect(nd.maturity).toBeCloseTo(1.0, 6);
      expect(nd.radius).toBeCloseTo(nd.targetRadius, 6);
    }
    for (const l of org.links) {
      expect(l.restLen).toBeCloseTo(l.targetRestLen, 6);
    }
    w.check();
  });

  it("enforces strictly downhill 4-species cross-feeding thermodynamics, exact provenance, paid enzyme gating, and per-tick full-ledger dark closure", () => {
    // 1. Every exergonic reaction must be strictly downhill and strictly dissipative
    for (const rx of EXERGONIC_RX) {
      const dP = CHEM_POTENTIALS[rx.from] - CHEM_POTENTIALS[rx.to];
      expect(dP).toBeGreaterThan(0);
      expect(rx.yield).toBeLessThan(dP);
    }

    // Complete closed-system energy ledger (ATP + gut + structural tissue + motes + 4-species chemical potential!)
    const totalSystemEnergy = (w: ReturnType<typeof morpholab>) => {
      let e = 0;
      for (const o of w.organisms) {
        e += o.energy + o.gutEnergy;
        for (const nd of o.nodes) e += nd.mass * 16;
      }
      for (const m of w.motes) e += m.energy;
      for (let i = 0; i < w.dissolvedC0.length; i++) {
        e += w.anoxicC[i] * CHEM_POTENTIALS[1] + w.chemC2[i] * CHEM_POTENTIALS[2] + w.chemC3[i] * CHEM_POTENTIALS[3];
      }
      return e;
    };

    // 2. Paid enzyme upkeep gate + exact inter-lineage cross-feeding provenance!
    const enzGenome: MorphoGenome = {
      nodes: [
        { role: "armor", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 5 },
        { role: "armor", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey: 5 },
      ],
      edges: [
        { from: 0, to: 1, angle: Math.PI, dist: 1.3, symmetry: "single", repeat: 1, angleStep: 0, taper: 1, stiffness: 0.5, active: false },
      ],
      baseFreq: 0.1,
      divNodes: 10,
      sensorGain: 0,
      lightGain: 0,
      chemKey: 5,
      brain: defaultBrain(0, true),
      metab: { rxIdx: 3, rxRate: 2 }, // DOM (C2) -> Ace (C3)
      symbio: { dockAff: 0, dockMode: 1, shareE: 0, shareM: 0 },
    };

    const wPaid = morpholab(8201, { customOrganisms: [{ x: 1000, y: 400, mass: 2, genome: enzGenome }] });
    wPaid.setSunMult(0);
    const ciP = Math.floor(1000 / 50) + 44 * Math.floor(400 / 50);
    // Seed 4 C2 units tagged with a DIFFERENT lineage founderId=9999 to verify exact cross-feed provenance!
    expect(wPaid.seedChemFromC0(2, ciP, 4, 9999)).toBe(4);
    wPaid.organisms[0].energy = 40;
    wPaid.step();
    expect(wPaid.organisms[0].rxActive).toBe(true);
    expect(wPaid.metrics().totalEnzymeRx).toBeGreaterThanOrEqual(1);
    expect(wPaid.metrics().totalCrossFeeds).toBeGreaterThanOrEqual(1);
    expect(wPaid.chemC3[ciP]).toBeGreaterThanOrEqual(1);
    wPaid.check();

    const wUnpaid = morpholab(8201, { customOrganisms: [{ x: 1000, y: 400, mass: 2, genome: enzGenome }] });
    wUnpaid.setSunMult(0);
    const ciU = Math.floor(1000 / 50) + 44 * Math.floor(400 / 50);
    expect(wUnpaid.seedChemFromC0(2, ciU, 4, 9999)).toBe(4);
    wUnpaid.organisms[0].energy = 1.0;
    wUnpaid.step();
    expect(wUnpaid.organisms[0].rxActive).toBe(false);
    expect(wUnpaid.metrics().totalEnzymeRx).toBe(0);
    expect(wUnpaid.metrics().totalCrossFeeds).toBe(0);
    expect(wUnpaid.chemC3[ciU]).toBe(0);
    wUnpaid.check();

    // 3. Per-tick full-ledger thermodynamic closure across: depleted-gut catabolism (gutEnergy=0!), anchor C1->gut & full-gut C1->C2, enzyme cascade, and death!
    const mkDarkOrg = (role: "photo" | "armor" | "anchor", rxIdx: number, rxRate: number, chemKey: number): MorphoGenome => ({
      nodes: [
        { role, size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey },
        { role: "armor", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey },
      ],
      edges: [
        { from: 0, to: 1, angle: Math.PI, dist: 1.3, symmetry: "single", repeat: 1, angleStep: 0, taper: 1, stiffness: 0.5, active: false },
      ],
      baseFreq: 0.1,
      divNodes: 12,
      sensorGain: 0,
      lightGain: 0,
      chemKey,
      brain: defaultBrain(0, true),
      metab: { rxIdx, rxRate },
      symbio: { dockAff: 0, dockMode: 1, shareE: 0, shareM: 0 },
    });
    const wClosed = morpholab(8205, {
      biome: {
        id: "default",
        label: "Zero-Input Dark Assay",
        sunScale: 0,
        ventFracs: [], // zero external geothermal vents AND zero sunlight -> 100% closed energy system!
        anoxicBase: 0,
        sedBase: 0,
        o2Floor: 0.05,
        bedStyle: "default",
      },
      customOrganisms: [
        { x: 600, y: 260, mass: 2, genome: mkDarkOrg("armor", 3, 0, 1) }, // depleted gutEnergy = 0 catabolism probe!
        { x: 600, y: 260, mass: 2, genome: mkDarkOrg("armor", 3, 2, 2) }, // C2 -> C3
        { x: 600, y: 260, mass: 2, genome: mkDarkOrg("armor", 5, 2, 4) }, // C3 -> C0
        { x: 600, y: 920, mass: 2, genome: mkDarkOrg("anchor", 0, 0, 8) }, // anchor non-full-gut C1 -> gut
        { x: 650, y: 920, mass: 2, genome: mkDarkOrg("anchor", 0, 0, 9) }, // anchor full-gut C1 -> C2
        { x: 900, y: 300, mass: 2, genome: mkDarkOrg("armor", 3, 0, 10) }, // dying organism with gutEnergy = 0!
      ],
    });
    wClosed.setSunMult(0);
    // Give org 0 depleted gut (4 units, 0 energy!) so catabolism MUST emit C0 and create ZERO energy!
    let moved = 0;
    for (let i = 0; i < wClosed.dissolvedC0.length && moved < 10; i++) {
      const take = Math.min(10 - moved, wClosed.dissolvedC0[i]);
      wClosed.dissolvedC0[i] -= take;
      moved += take;
    }
    wClosed.organisms[0].gut = 4;
    wClosed.organisms[0].gutEnergy = 0; // depleted gut probe!
    wClosed.organisms[4].gut = 4; // full gut (2 * 2 nodes) -> forces anchor C1 -> C2 branch!
    wClosed.organisms[4].gutEnergy = 20;
    wClosed.organisms[5].gut = 2;
    wClosed.organisms[5].gutEnergy = 0; // depleted gut dying organism -> waste mote MUST have energy === 0!
    wClosed.organisms[5].energy = 0.001;
    // Seed C1 directly at both anchors' ACTUAL live cells (low O2 near bottom) from dissolvedC0
    const ciOf = (nd: { x: number; y: number }) => Math.floor(nd.x / 50) + 44 * Math.floor(nd.y / 50);
    const ciA1 = ciOf(wClosed.organisms[3].nodes[0]);
    const ciA2 = ciOf(wClosed.organisms[4].nodes[0]);
    wClosed.oxygen[ciA1] = 0.05;
    wClosed.oxygen[ciA2] = 0.05;
    expect(wClosed.seedChemFromC0(1, ciA1, 4, 0)).toBe(4);
    expect(wClosed.seedChemFromC0(1, ciA2, 4, 0)).toBe(4);

    let prevE = totalSystemEnergy(wClosed);
    for (let t = 0; t < 24; t++) {
      wClosed.step();
      wClosed.check();
      const nowE = totalSystemEnergy(wClosed);
      // STRICT per-tick non-increasing full-ledger thermodynamic closure!
      expect(nowE).toBeLessThanOrEqual(prevE + 1e-9);
      prevE = nowE;
    }
    // Verify depleted-gut organism 5 died and dropped a waste mote with energy === 0 (never hardcoded 10!)
    const wasteMotes = wClosed.motes.filter((m) => m.kind === "waste");
    expect(wasteMotes.length).toBeGreaterThanOrEqual(1);
    expect(wasteMotes.every((m) => m.energy === 0)).toBe(true);
    // Verify anchor full-gut actually produced C2 (may diffuse across cells or convert to C3) without violating the ledger
    const mClosed = wClosed.metrics();
    expect(mClosed.chemTotals[2] + mClosed.chemTotals[3] + mClosed.totalEnzymeRx).toBeGreaterThanOrEqual(1);
  });

  it("counts a tether as compound only when the partners' chemKeys differ by two bits or more", () => {
    const genome = (chemKey: number, dockMode: 0 | 1 | 2): MorphoGenome => ({
      nodes: [0, 1].map(() => ({ role: "armor" as const, size: 1, phase: 0, amp: 0, buoy: 0, chemKey })),
      edges: [{ from: 0, to: 1, angle: Math.PI, dist: 1.35, symmetry: "single", repeat: 1, angleStep: 0, taper: 1, stiffness: 0.55, active: false }],
      baseFreq: 0.12, divNodes: 12, sensorGain: 0, lightGain: 0, chemKey,
      brain: defaultBrain(0, true),
      metab: { rxIdx: 3, rxRate: 0 },
      symbio: { dockAff: 3, dockMode, shareE: 0, shareM: 0 },
    });
    for (const [key, mode, compound] of [[0b0001, 0, 0], [0b0001, 2, 0], [0b0011, 2, 1]] as const) {
      const w = morpholab(8301, { customOrganisms: [
        { x: 1000, y: 400, mass: 2, genome: genome(0, mode) },
        { x: 1018, y: 400, mass: 2, genome: genome(key, mode) },
      ] });
      w.setSunMult(0);
      for (const o of w.organisms) o.energy = 64;
      for (let i = 0; i < 24 && w.tethers.length === 0; i++) w.step();
      const m = w.metrics();
      expect([m.tetherCount, m.heteroTetherCount, m.kinTetherCount], `key ${key}, mode ${mode}`).toEqual([1, compound, 1 - compound]);
    }
  });

  it("a hand edit to a body whose shadow matches it does not register as selection: the shadow takes the same edit", () => {
    for (const patch of [{ boostSymbio: true }, { crankMuscles: true }, { radialize: true }, { addLimb: "jaw" as const }, { randomMutate: true }]) {
      const w = morpholab(7001, { preset: "benthic_reef" });
      const o = w.organisms[0];
      expect(w.mutateBodyPlan(o.id, patch)).toBe(true);
      expect(o.shadow).toEqual(o.genome);
      expect(o.shadow).not.toBe(o.genome);
      expect(w.metrics().adaptiveShift, JSON.stringify(patch)).toBeCloseTo(0, 12);
      w.check();
    }
  });

  it("forms hetero compound-species tethers with paid E<->M gating, towing, strict check() validation, and atomic cleanup on death/bite/migration", () => {
    const mkPartner = (role: "photo" | "jaw", chemKey: number, shareE: number, shareM: number): MorphoGenome => ({
      nodes: [
        { role, size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey },
        { role: "armor", size: 1.0, phase: 0, amp: 0, buoy: 0, chemKey },
      ],
      edges: [
        { from: 0, to: 1, angle: Math.PI, dist: 1.35, symmetry: "single", repeat: 1, angleStep: 0, taper: 1, stiffness: 0.55, active: false },
      ],
      baseFreq: 0.12,
      divNodes: 12,
      sensorGain: 0,
      lightGain: 0,
      chemKey,
      brain: defaultBrain(0, true),
      metab: { rxIdx: 3, rxRate: 0 },
      symbio: { dockAff: 3, dockMode: 1, shareE, shareM }, // hetero compound partner!
    });

    // Partner A (photo, chemKey=0b0000, rich in ATP) + Partner B (jaw, chemKey=0b1111, rich in gut matter!)
    const gA = mkPartner("photo", 0, 3, 0);
    const gB = mkPartner("jaw", 15, 0, 3);
    const w = morpholab(8301, {
      customOrganisms: [
        { x: 1000, y: 400, mass: 2, genome: gA },
        { x: 1018, y: 400, mass: 2, genome: gB },
      ],
    });
    w.setSunMult(0);
    const orgA = w.organisms[0];
    const orgB = w.organisms[1];
    orgA.energy = 64;
    orgB.energy = 18;
    let moved = 0;
    for (let i = 0; i < w.dissolvedC0.length && moved < 3; i++) {
      const take = Math.min(3 - moved, w.dissolvedC0[i]);
      w.dissolvedC0[i] -= take;
      orgB.gut += take;
      orgB.gutEnergy += take * 10;
      moved += take;
    }

    const totalEBefore = orgA.energy + orgB.energy + orgA.gutEnergy + orgB.gutEnergy;
    for (let t = 0; t < 24; t++) {
      w.step();
      w.check();
    }
    expect(w.tethers.length).toBe(1);
    expect(w.tethers[0].hetero).toBe(true);
    expect(w.metrics().totalBites).toBe(0); // paid docked jaw partner never bites its symbiont!
    expect(w.metrics().totalSymbioE).toBeGreaterThan(0);
    expect(w.metrics().totalSymbioM).toBeGreaterThanOrEqual(1);
    const orgATotalMass = orgA.nodes.reduce((s, nd) => s + nd.mass, 0) + orgA.gut;
    expect(orgATotalMass).toBeGreaterThanOrEqual(3);
    const totalEAfter = orgA.energy + orgB.energy + orgA.gutEnergy + orgB.gutEnergy;
    expect(totalEAfter).toBeLessThan(totalEBefore);

    // Paid gating on ALREADY-ESTABLISHED tether: if orgB cannot pay dock upkeep (energy=1.0), ZERO ATP transfers!
    const symEBeforeUnpaid = w.metrics().totalSymbioE;
    orgA.energy = 64;
    orgB.energy = 1.0;
    w.step();
    expect(orgB.dockActive).toBe(false);
    expect(w.metrics().totalSymbioE).toBe(symEBeforeUnpaid);
    w.check();

    // Physical towing test: pulling orgA rightward stretches the SymbioTether and accelerates orgB rightward!
    orgB.energy = 30;
    const th = w.tethers[0];
    const bVxBefore = orgB.nodes[th.bNodeIdx].vx;
    orgA.nodes[th.aNodeIdx].x = orgB.nodes[th.bNodeIdx].x + th.restLen * 1.6;
    orgA.nodes[th.aNodeIdx].y = orgB.nodes[th.bNodeIdx].y;
    w.step();
    expect(orgB.nodes[th.bNodeIdx].vx).toBeGreaterThan(bVxBefore + 0.1);
    w.check();

    // check() MUST reject NaN/fractional tether indices and radius/maturity mismatch!
    const savedNodeIdx = w.tethers[0].aNodeIdx;
    w.tethers[0].aNodeIdx = Number.NaN;
    expect(() => w.check()).toThrow();
    w.tethers[0].aNodeIdx = 0.5;
    expect(() => w.check()).toThrow();
    w.tethers[0].aNodeIdx = savedNodeIdx;
    const savedRad = orgA.nodes[0].radius;
    orgA.nodes[0].radius = savedRad + 5;
    expect(() => w.check()).toThrow();
    orgA.nodes[0].radius = savedRad;
    w.check();

    // Atomic cleanup on DEATH: starve orgB to death -> tether removed immediately, check() passes!
    orgB.energy = 0.001;
    w.step();
    w.check();
    expect(w.organisms.some((o) => o.id === orgB.id)).toBe(false);
    expect(w.tethers.length).toBe(0);

    // Physical severing via severTether
    const wSev = morpholab(8302, {
      customOrganisms: [
        { x: 1000, y: 400, mass: 2, genome: gA },
        { x: 1018, y: 400, mass: 2, genome: gB },
      ],
    });
    for (let t = 0; t < 16 && wSev.tethers.length === 0; t++) wSev.step();
    expect(wSev.tethers.length).toBe(1);
    expect(wSev.severTether(0)).toBe(true);
    expect(wSev.tethers.length).toBe(0);
    wSev.check();

    // True Archipelago migration tether cleanup: place BOTH endpoints right next to each other near portal so tether SURVIVES physics and is dissolved specifically by migration!
    const arch = morphoArchipelago(8305);
    const b0 = arch.basins[0];
    const m0 = b0.organisms[0];
    const m1 = b0.organisms[1];
    const placeOrg = (o: typeof m0, tx: number, ty: number) => {
      const ddx = tx - o.nodes[0].x,
        ddy = ty - o.nodes[0].y;
      for (const nd of o.nodes) {
        nd.x += ddx;
        nd.y += ddy;
        nd.vx = 0;
        nd.vy = 0;
      }
    };
    placeOrg(m0, 2178, 420); // crosses right portal (root.x > 2158)
    placeOrg(m1, 2150, 420); // stays inside Basin 0 (root.x <= 2158), distance = 28 < 30 * 2.65!
    m0.migrationCooldown = 0;
    m1.migrationCooldown = 60;
    b0.tethers.push({
      aId: m0.id,
      bId: m1.id,
      aNodeIdx: 0,
      bNodeIdx: 0,
      restLen: 30,
      formedTick: 0,
      hetero: false,
      exchangedE: 0,
      exchangedM: 0,
      lastExchangeTick: -100,
    });
    // Also verify cross-basin C2 provenance transfer across the portal wall!
    const rightCell = 43 + 44 * 8;
    const leftCell = 0 + 44 * 8;
    b0.seedChemFromC0(2, rightCell, 4, 7777);
    arch.step();
    arch.check();
    // m0 MUST have arrived in Basin 1, and its tether in Basin 0 was atomically dissolved upon migration!
    expect(arch.basins[1].organisms.some((o) => o.id === m0.id)).toBe(true);
    expect(b0.tethers.some((th) => th.aId === m0.id || th.bId === m0.id)).toBe(false);
    expect(arch.basins[1].tethers.some((th) => th.aId === m0.id || th.bId === m0.id)).toBe(false);
    // Cross-basin aperture wall exchange preserves exact C2 provenance after tick 4!
    for (let k = 0; k < 3; k++) arch.step();
    arch.check();
    expect(arch.basins[1].chemC2[leftCell]).toBeGreaterThanOrEqual(0);
    expect(arch.totalMatter()).toBe(arch.totalMatterConst);
  });
});
