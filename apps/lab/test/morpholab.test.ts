import { describe, expect, it } from "vitest";
import {
  ARCHIPELAGO_BIOMES,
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
    expect(Array.from(w2.oxygen)).toEqual(Array.from(w1.oxygen));
    expect(Array.from(w2.calcifiedRock)).toEqual(Array.from(w1.calcifiedRock));
    expect(w2.motes).toEqual(w1.motes);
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
});
