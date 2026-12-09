import { describe, expect, it } from "vitest";
import { AllostericWorld, FOUNDER_RECIPE, MAX_PORTS, TYPE_ARC } from "../src/allosteric/kernel.ts";
import { measureWorld } from "../src/allosteric/measure.ts";
import { presetById } from "../src/allosteric/presets.ts";

describe("Allosteric Reef kernel", () => {
  it("replays bit-identically for the same seed and config (physics and heredity modes)", () => {
    const a = new AllostericWorld({ seed: 7, count: 420 });
    const b = new AllostericWorld({ seed: 7, count: 420 });
    a.stepMany(250);
    b.stepMany(250);
    expect(a.digest()).toBe(b.digest());
    expect(measureWorld(a)).toEqual(measureWorld(b));

    const ea = new AllostericWorld({ ...presetById("evolve").config, seed: 5, count: 480, maxParticles: 800 });
    const eb = new AllostericWorld({ ...presetById("evolve").config, seed: 5, count: 480, maxParticles: 800 });
    ea.stepMany(450);
    eb.stepMany(450);
    expect(ea.digest()).toBe(eb.digest());
    expect(measureWorld(ea)).toEqual(measureWorld(eb));
  });

  it("conserves integer matter (gridA + cement + particle mass) with zero residual through births and deaths", () => {
    const w = new AllostericWorld({ seed: 3, count: 640 });
    expect(w.matterResidual()).toBe(0);
    for (let k = 0; k < 5; k++) {
      w.stepMany(120);
      expect(w.matterResidual()).toBe(0);
    }
    w.disturb(64, 48, 20, 0.5);
    w.stepMany(40);
    expect(w.matterResidual()).toBe(0);

    // Heredity mode: births draw PARTICLE_MASS from gridA, dissolutions return PARTICLE_MASS + cement.
    const ew = new AllostericWorld({ ...presetById("evolve").config, seed: 2 });
    expect(ew.matterResidual()).toBe(0);
    for (let k = 0; k < 8; k++) {
      ew.stepMany(250);
      expect(ew.matterResidual()).toBe(0);
    }
    expect(ew.births).toBeGreaterThan(20);
    expect(ew.deaths).toBeGreaterThan(20);
  });

  it("allostery prevents premature Tier-2 gelation compared to no-allostery control", () => {
    const gated = new AllostericWorld({ seed: 1, count: 720, allostery: true });
    const ungated = new AllostericWorld({ seed: 1, count: 720, allostery: false });
    gated.stepMany(600);
    ungated.stepMany(600);
    const mg = measureWorld(gated);
    const mu = measureWorld(ungated);
    expect(mg.prematureCrosslinkShare).toBe(0);
    expect(mu.prematureCrosslinkShare).toBeGreaterThan(0.2);
  });

  it("Darcy baffle flow creates wakes and jets while uniform flow keeps zero deflection", () => {
    const baffled = new AllostericWorld({ seed: 1, count: 800, baffleFlow: true });
    const uniform = new AllostericWorld({ seed: 1, count: 800, baffleFlow: false });
    baffled.stepMany(900);
    uniform.stepMany(900);
    const mb = measureWorld(baffled);
    const mu = measureWorld(uniform);
    expect(mu.flowDeflection).toBe(0);
    expect(mb.flowDeflection).toBeGreaterThan(0.05);
    expect(mb.wakeFraction).toBeGreaterThan(0);
  });

  it("tiered shear breaks weak Tier-3/anchor seams far more often than Tier-1 motifs", () => {
    const w = new AllostericWorld({ seed: 2, count: 900, flowStrength: 1.25 });
    w.stepMany(1200);
    const m = measureWorld(w);
    expect(m.tier1Bonds).toBeGreaterThan(50);
    expect(m.tier1Breaks).toBeLessThanOrEqual(m.tier2Breaks + m.tier3Breaks + m.anchorBreaks + 2);
  });

  it("neutral control mutates stored recipes while strictly expressing founder geometry", () => {
    const nu = new AllostericWorld({ ...presetById("neutral").config, seed: 4 });
    nu.stepMany(1800);
    expect(nu.mutations).toBeGreaterThan(5);
    for (let i = 0; i < nu.n; i++) {
      if (!nu.alive[i]) continue;
      expect(nu.effectiveArcDeg(i)).toBe(FOUNDER_RECIPE.arcDeg);
      expect(nu.effectiveCapDeg(i)).toBe(FOUNDER_RECIPE.capDeg);
    }
    expect(nu.matterResidual()).toBe(0);
  });

  it("a closed ring saturates at one Tier-2 bond, and no Tier-3 bond joins two halves of one module", () => {
    const w = new AllostericWorld({ ...presetById("full").config, seed: 1 });
    let ringsSeen = 0;
    let dockSeen = 0;
    for (let round = 0; round < 6; round++) {
      w.stepMany(1500);
      for (let i = 0; i < w.n; i++) {
        if (!w.alive[i] || w.type[i] !== TYPE_ARC || !w.inClosedRing(i)) continue;
        // Visit each ring once, from its lowest-index vertex.
        let cur = i;
        let lowest = i;
        let t2 = 0;
        do {
          if (cur < lowest) lowest = cur;
          if (w.bondTier[cur * MAX_PORTS + 2] === 2) t2++;
          cur = w.bondTarget[cur * MAX_PORTS];
        } while (cur !== i);
        if (lowest !== i) continue;
        ringsSeen++;
        expect(t2).toBeLessThanOrEqual(1);
      }
      const m = measureWorld(w);
      dockSeen += m.tier3Bonds;
      expect(m.interModuleT3Bonds).toBe(m.tier3Bonds);
    }
    expect(ringsSeen).toBeGreaterThan(50);
    expect(dockSeen).toBeGreaterThan(0);
  }, 60_000);

  it("reefs saturate at reefSize modules and hold at most two Tier-4 bonds, never inside one reef", () => {
    const w = new AllostericWorld({ ...presetById("tidal").config, seed: 1 });
    let t4Seen = 0;
    for (let round = 0; round < 6; round++) {
      w.stepMany(4000);
      const m = measureWorld(w);
      expect(m.largestReefModules).toBeLessThanOrEqual(w.cfg.reefSize);
      expect(m.interReefT4Bonds).toBe(m.tier4Bonds);
      t4Seen += m.tier4Bonds;
      // Tier-4 valence per Tier-1..3 component.
      const comp = new Int32Array(w.n).fill(-1);
      for (let i = 0; i < w.n; i++) {
        if (!w.alive[i] || comp[i] >= 0) continue;
        const q = [i];
        comp[i] = i;
        let t4 = 0;
        for (let h = 0; h < q.length; h++) {
          const u = q[h];
          for (let p = 0; p < MAX_PORTS; p++) {
            const t = w.bondTier[u * MAX_PORTS + p];
            if (t === 0) continue;
            if (t === 4) {
              t4++;
              continue;
            }
            const v = w.bondTarget[u * MAX_PORTS + p];
            if (comp[v] < 0) {
              comp[v] = i;
              q.push(v);
            }
          }
        }
        expect(t4).toBeLessThanOrEqual(2);
      }
      expect(w.matterResidual()).toBe(0);
    }
    expect(t4Seen).toBeGreaterThan(0);
  }, 120_000);
});
