import { describe, expect, it } from "vitest";
import {
  anoxicEfficiency,
  bioscape,
  runEraDuel,
  type BioscapePreset,
} from "../src/bioscape/model.ts";
import {
  buildDevPlanGeometry,
  makeFounderBodyPlan,
  mutateBodyPlan,
} from "../src/bioscape/devplan.ts";

describe("Bioscape 2.0 — Redox Reef, Calcifying Canyons & Emergent Body Trees", () => {
  it("conserves exact integer matter (including reefMass) and gut bounds every tick across all 5 presets", () => {
    const presets: BioscapePreset[] = [
      "redox_reef",
      "giant_colonies",
      "venom_queen",
      "catalytic_soup",
      "island_divergence",
    ];
    for (let p = 0; p < presets.length; p++) {
      const w = bioscape(6001 + p, { preset: presets[p] });
      const initMatter = w.totalMatter;
      expect(w.matter()).toBe(initMatter);
      for (let t = 0; t < 240; t++) {
        w.step();
        w.check();
      }
      const m = w.metrics();
      expect(m.totalPop).toBeGreaterThan(20);
      expect(m.matterResidual).toBe(0);
      expect(m.morphFamilies).toBeGreaterThanOrEqual(2);
      if (presets[p] === "island_divergence") {
        expect(m.totalMigrations).toBe(0);
      }
    }
  });

  it("enforces obligate O2/anoxic redox curve, mass-normalized body trees, and conserved calcification", () => {
    // 1. O2 redox curve: high efficiency in anoxic caves (o2=5), strongly inhibited in oxic shallows (o2=75)
    expect(anoxicEfficiency(5)).toBeGreaterThan(0.95);
    expect(anoxicEfficiency(75)).toBeLessThan(0.12);

    // 2. Mass-normalized developmental body trees + exact identical-subdivision invariance!
    for (let arch = 0; arch < 6; arch++) {
      let plan = makeFounderBodyPlan(arch, 1234 + arch * 97);
      for (let m = 0; m < 8; m++) plan = mutateBodyPlan(plan, 777, m, arch * 31 + m);
      const gm = buildDevPlanGeometry(plan, 16);
      const sumSegMass = gm.segments.reduce((s, seg) => s + seg.segMass, 0);
      expect(sumSegMass).toBeCloseTo(16, 6);
      expect(gm.segments.length).toBeGreaterThanOrEqual(1);
    }
    const onePhoto = buildDevPlanGeometry(
      [{ parent: -1, sym: "axial", angle: 0, aspect: 5, role: "photo", activateMass: 1 }],
      16,
    );
    const eightPhoto = buildDevPlanGeometry(
      Array.from({ length: 8 }, (_, idx) => ({
        parent: idx === 0 ? -1 : 0,
        sym: "axial" as const,
        angle: 0,
        aspect: 5,
        role: "photo" as const,
        activateMass: 1,
      })),
      16,
    );
    expect(eightPhoto.photoAreaTop).toBeCloseTo(onePhoto.photoAreaTop, 5);
    expect(eightPhoto.frontalDrag).toBeCloseTo(onePhoto.frontalDrag, 5);

    // 3. Conserved calcification & sandbox tools
    const w = bioscape(6101, { preset: "redox_reef" });
    const initMatter = w.totalMatter;
    for (let t = 0; t < 260; t++) {
      w.step();
      w.check();
    }
    const m1 = w.metrics();
    expect(m1.reefTotal).toBeGreaterThan(0);

    // Interactive tools: upwelling, eddy (with conserved reef erosion), structural body-plan splice, conserved clone
    expect(w.stirUpwelling(0, 2000, 900, 1200)).toBeGreaterThan(0);
    w.check();
    w.triggerEddy(1, 2400, 1100, 1400, 28);
    w.check();

    const views = w.bodyViews();
    const target = views[0];
    expect(
      w.spliceOrganism(target.basin, target.id, {
        addModuleRole: "armor",
        cycleSymmetry: true,
        divMassDelta: +8,
        toxinLoadDelta: +2,
        flipToxinBit: 2,
      }),
    ).toBe(true);
    w.check();

    const clonedId = w.cloneOrganism(target.basin, target.id);
    expect(clonedId).not.toBeNull();
    w.check();
    expect(w.matter()).toBe(initMatter);
  });

  it("replays deterministically and preserves exact 0.500 self-play symmetry in Era Duel", () => {
    const a = bioscape(6202, { preset: "redox_reef" });
    const b = bioscape(6202, { preset: "redox_reef" });
    for (let t = 0; t < 240; t++) {
      a.step();
      b.step();
    }
    const ma = a.metrics();
    const mb = b.metrics();
    expect(ma.totalPop).toBe(mb.totalPop);
    expect(ma.totalBiomass).toBe(mb.totalBiomass);
    expect(ma.reefTotal).toBe(mb.reefTotal);
    expect(ma.totalReactions).toBe(mb.totalReactions);

    const snap = a.snapshotCohort("Day 0.25 Test");
    const duel = runEraDuel(9002, snap, snap, 480);
    expect(duel.shareA).toBeCloseTo(0.5, 6);
    expect(duel.timeline.length).toBeGreaterThan(2);
  });
});
