import { describe, expect, it } from "vitest";
import {
  createMorphoDuelRunner,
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
});
