import { describe, expect, it } from "vitest";
import {
  bioscape,
  runEraDuel,
  type BioscapePreset,
} from "../src/bioscape/model.ts";

describe("Bioscape 40-round unified studio engine", () => {
  it("conserves exact integer matter and gut bounds every tick across all 5 presets", () => {
    const presets: BioscapePreset[] = [
      "gaia_reef",
      "giant_colonies",
      "venom_queen",
      "catalytic_soup",
      "island_divergence",
    ];
    for (let p = 0; p < presets.length; p++) {
      const w = bioscape(5001 + p, { preset: presets[p] });
      const initMatter = w.totalMatter;
      expect(w.matter()).toBe(initMatter);
      for (let t = 0; t < 240; t++) {
        w.step();
        w.check();
      }
      const m = w.metrics();
      expect(m.totalPop).toBeGreaterThan(20);
      expect(m.matterResidual).toBe(0);
      if (presets[p] === "island_divergence") {
        expect(m.totalMigrations).toBe(0); // sealed by default!
      }
    }
  });

  it("preserves exact conservation through every interactive sandbox tool", () => {
    const w = bioscape(5101, { preset: "giant_colonies" });
    const initMatter = w.totalMatter;

    // Warm up so bodies have active guts and colonies
    for (let t = 0; t < 180; t++) w.step();
    w.check();

    // 1. Conserved upwelling lift
    const lifted = w.stirUpwelling(0, 2000, 900, 1200);
    expect(lifted).toBeGreaterThan(0);
    w.check();

    // 2. Hydrodynamic eddy injection
    w.triggerEddy(1, 2400, 1100, 1400, 28);
    for (let t = 0; t < 30; t++) {
      w.step();
      w.check();
    }

    // 3. Live genome splicing (including boosts that may change gut capacity!) + bit flips
    const views = w.bodyViews();
    expect(views.length).toBeGreaterThan(0);
    const target = views[0];
    expect(
      w.spliceOrganism(target.basin, target.id, {
        divMassDelta: +8,
        stickProbDelta: +4,
        toxinLoadDelta: +3,
        detoxLoadDelta: +2,
        rxRateDelta: +2,
        rxPathNext: true,
        flipToxinBit: 3,
        flipDetoxBit: 5,
        boostTissue: "jaw",
      }),
    ).toBe(true);
    w.check();

    // 4. Conserved cloning (withdraws exact integer mass from local sediment/C0)
    const clonedId = w.cloneOrganism(target.basin, target.id);
    expect(clonedId).not.toBeNull();
    w.check();
    expect(w.matter()).toBe(initMatter);

    // 5. Dynamic aperture, climate pulse, and mutation switches
    w.setApertureMode("wide");
    w.setClimatePulse("volcanic");
    w.setMutationRegime("hyper");
    for (let t = 0; t < 120; t++) {
      w.step();
      w.check();
    }
    w.setClimatePulse("bloom");
    w.setApertureMode("sealed");
    for (let t = 0; t < 60; t++) {
      w.step();
      w.check();
    }
    expect(w.matter()).toBe(initMatter);
  });

  it("replays deterministically and maintains exact 0.500 self-play symmetry in Era Duel", () => {
    const a = bioscape(5202, { preset: "gaia_reef" });
    const b = bioscape(5202, { preset: "gaia_reef" });
    for (let t = 0; t < 300; t++) {
      a.step();
      b.step();
    }
    const ma = a.metrics();
    const mb = b.metrics();
    expect(ma.totalPop).toBe(mb.totalPop);
    expect(ma.totalBiomass).toBe(mb.totalBiomass);
    expect(ma.totalReactions).toBe(mb.totalReactions);
    expect(ma.totalMigrations).toBe(mb.totalMigrations);

    // Self-play symmetry check in slot-swapped E1-Direct Era Duel
    const snap = a.snapshotCohort("Day 0.3 Test");
    const duel = runEraDuel(9001, snap, snap, 480);
    expect(duel.shareA).toBeCloseTo(0.5, 6);
    expect(duel.timeline.length).toBeGreaterThan(2);
  });
});
