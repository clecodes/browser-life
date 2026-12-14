import { describe, expect, it } from "vitest";
import {
  morpholab,
  type MorphoGenome,
  type MorphoPreset,
} from "../src/morpholab/model.ts";

describe("MorphoLab emergent spring-muscle & RFT morphogenesis engine", () => {
  it("conserves exact integer matter every tick across all 5 presets", () => {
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
  });

  it("generates genuine emergent swimming via Resistive Force Theory (active muscles outperform passive drift)", () => {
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
          angleStep: 0.08,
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

    const activeWorld = morpholab(8801, {
      customOrganisms: [{ x: 1100, y: 500, mass: 6, genome: makeWaveEel(0.36) }],
    });
    const passiveWorld = morpholab(8801, {
      customOrganisms: [{ x: 1100, y: 500, mass: 6, genome: makeWaveEel(0) }],
    });

    const comOf = (w: ReturnType<typeof morpholab>) => {
      const nds = w.organisms[0].nodes;
      let sx = 0,
        sy = 0;
      for (const n of nds) { sx += n.x; sy += n.y; }
      return { x: sx / nds.length, y: sy / nds.length };
    };

    // Verify passive control truly has zero active links & zero bendAmp
    expect(passiveWorld.organisms[0].links.every((l) => !l.active && l.amp === 0)).toBe(true);
    expect(passiveWorld.organisms[0].angles.every((an) => !an.active && an.bendAmp === 0)).toBe(true);

    // Verify passive angular spring strictly RESTORES target posture (regression test for P1 sign fix!)
    const pOrg = passiveWorld.organisms[0];
    const an0 = pOrg.angles[0];
    const nc = pOrg.nodes[an0.center], na = pOrg.nodes[an0.a], nb = pOrg.nodes[an0.b];
    // Perturb node b by +0.18 rad around center
    const curAng0 = Math.atan2(nb.y - nc.y, nb.x - nc.x);
    const lenB = Math.hypot(nb.x - nc.x, nb.y - nc.y);
    nb.x = nc.x + Math.cos(curAng0 + 0.18) * lenB;
    nb.y = nc.y + Math.sin(curAng0 + 0.18) * lenB;
    const errBefore = Math.abs(Math.atan2(Math.sin((Math.atan2(nb.y - nc.y, nb.x - nc.x) - Math.atan2(na.y - nc.y, na.x - nc.x)) - an0.restAngle), Math.cos((Math.atan2(nb.y - nc.y, nb.x - nc.x) - Math.atan2(na.y - nc.y, na.x - nc.x)) - an0.restAngle)));
    passiveWorld.step();
    const errAfter = Math.abs(Math.atan2(Math.sin((Math.atan2(nb.y - nc.y, nb.x - nc.x) - Math.atan2(na.y - nc.y, na.x - nc.x)) - an0.restAngle), Math.cos((Math.atan2(nb.y - nc.y, nb.x - nc.x) - Math.atan2(na.y - nc.y, na.x - nc.x)) - an0.restAngle)));
    expect(errAfter).toBeLessThan(errBefore);

    const startA = comOf(activeWorld);
    const startP = comOf(passiveWorld);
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
    const dispA = Math.hypot(endA.x - startA.x, endA.y - startA.y);
    const dispP = Math.hypot(endP.x - startP.x, endP.y - startP.y);

    // Active RFT swimming generates substantially greater self-propulsion than truly passive drift
    expect(activeSpeedAcc).toBeGreaterThan(passiveSpeedAcc * 1.4);
    expect(dispA).toBeGreaterThan(dispP + 8);
    activeWorld.check();
    passiveWorld.check();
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

    // Sever middle link (index 1 -> separates nodes [0,1] from [2,3,4], both >= 2 nodes!)
    expect(w.severLink(w.organisms[0].id, 1)).toBe(true);
    expect(w.organisms.length).toBe(2);
    w.check();

    // Exercise every interactive sandbox tool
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
});
