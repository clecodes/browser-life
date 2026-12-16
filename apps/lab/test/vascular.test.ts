import { describe, expect, it } from 'vitest';
import {
  applyTissueAblation,
  BASELINE_GENE,
  defaultTissueConfig,
  packGeneBytes,
  PH,
  TISSUE_PHASES,
  TissueSim,
  type TissueAblation,
} from '../src/vascular/kernel.ts';
import { observeTissue, renderTissue } from '../src/vascular/observe.ts';

describe('Vascularized Coacervate Tissue (3 + 1 + 4) kernel', () => {
  it('conserves exact integer matter (res === 0) across all ablations and presets', () => {
    const ablations: TissueAblation[] = [
      'full',
      'no-flow',
      'no-mortar',
      'no-erosion',
      'single-shell',
      'no-budding',
      'neutral-genes',
    ];
    for (const abl of ablations) {
      const cfg = applyTissueAblation(defaultTissueConfig({ width: 32, height: 32, seed: 7 }), abl);
      const sim = new TissueSim(cfg, 'lineages');
      expect(sim.matterResidual()).toBe(0n);
      for (let s = 0; s < 100; s++) {
        sim.step();
        expect(sim.matterResidual(), `${abl} step ${s + 1}`).toBe(0n);
      }
    }
  });

  it('is strictly deterministic for identical config and seed', () => {
    const cfg = defaultTissueConfig({ width: 32, height: 32, seed: 42, flowPeriod: 30 });
    const a = new TissueSim(cfg, 'lineages');
    const b = new TissueSim(cfg, 'lineages');
    for (let s = 0; s < 80; s++) {
      a.step();
      b.step();
    }
    expect(a.digest()).toBe(b.digest());
    expect(a.matterResidual()).toBe(0n);
  });

  it('bends Darcy flow around a mortar wall and elevates shear inside a narrow gap', () => {
    const cfg = defaultTissueConfig({ width: 32, height: 32, seed: 1, flowDrive: 240 });
    const sim = new TissueSim(cfg, 'scattered');
    sim.W.fill(0);
    for (let y = 0; y < 32; y++) {
      if (y >= 14 && y <= 17) continue;
      sim.W[(y * 32 + 16) * TISSUE_PHASES + PH.M] = 900;
    }
    sim.updateFlow(true);

    const gapShear = sim.shear[15 * 32 + 16];
    const wallShear = sim.shear[4 * 32 + 16];
    const upstreamP = sim.pressure[4 * 32 + 15];
    const downstreamP = sim.pressure[4 * 32 + 17];

    expect(gapShear).toBeGreaterThan(240);
    expect(gapShear).toBeGreaterThan(wallShear * 2);
    expect(upstreamP).toBeGreaterThan(downstreamP);
  });

  it('erodes mortar under high shear when erosion is enabled vs no-erosion ablation', () => {
    const base = defaultTissueConfig({
      width: 32,
      height: 32,
      seed: 1,
      flowDrive: 320,
      shearThresh: 40,
      kErode: 0.25,
      kWeather: 0,
      kMortar: 0,
      kMortarJunc: 0,
    });
    const simErode = new TissueSim(base, 'scattered');
    const simNoErode = new TissueSim(applyTissueAblation(base, 'no-erosion'), 'scattered');
    for (const sim of [simErode, simNoErode]) {
      sim.W.fill(0);
      sim.A.fill(512);
      sim.F.fill(0);
      for (let y = 12; y < 20; y++) {
        sim.W[(y * 32 + 16) * TISSUE_PHASES + PH.M] = 500;
      }
      sim.initTotalMatter = sim.totalMatter();
      sim.updateFlow(true);
    }

    for (let s = 0; s < 40; s++) {
      simErode.step();
      simNoErode.step();
    }

    let mErode = 0;
    let mNoErode = 0;
    for (let i = 0; i < 32 * 32; i++) {
      mErode += simErode.W[i * TISSUE_PHASES + PH.M];
      mNoErode += simNoErode.W[i * TISSUE_PHASES + PH.M];
    }
    expect(simErode.matterResidual()).toBe(0n);
    expect(simNoErode.matterResidual()).toBe(0n);
    expect(mErode).toBeLessThan(mNoErode);
  });

  it('expresses heritable mortar/shell genes distinctly from neutral-genes and clears empty-tile genomes', () => {
    const base = defaultTissueConfig({ width: 48, height: 48, seed: 9 });
    const simEvolve = new TissueSim(base, 'lineages');
    const simNeutral = new TissueSim(applyTissueAblation(base, 'neutral-genes'), 'lineages');
    for (let s = 0; s < 120; s++) {
      simEvolve.step();
      simNeutral.step();
    }

    expect(simEvolve.matterResidual()).toBe(0n);
    expect(simNeutral.matterResidual()).toBe(0n);
    expect(simEvolve.digest()).not.toBe(simNeutral.digest());

    // Dead / empty living tiles must reset to BASELINE_GENE (no stale genomes)
    for (let i = 0; i < 48 * 48; i++) {
      const b = i * TISSUE_PHASES;
      const liv = simEvolve.W[b + PH.C1] + simEvolve.W[b + PH.C2] + simEvolve.W[b + PH.H1] + simEvolve.W[b + PH.H2];
      if (liv === 0) {
        expect(simEvolve.G[i]).toBe(BASELINE_GENE);
      }
    }

    // High-mortar founder precipitates much more new mortar than a low-mortar founder (zero pre-planted mortar)
    const hiSim = new TissueSim(defaultTissueConfig({ width: 32, height: 32, seed: 5, mutGeneRate: 0 }), 'scattered');
    const loSim = new TissueSim(defaultTissueConfig({ width: 32, height: 32, seed: 5, mutGeneRate: 0 }), 'scattered');
    const hiG = packGeneBytes(240, 128, 128, 128);
    const loG = packGeneBytes(20, 128, 128, 128);
    for (let i = 0; i < 32 * 32; i++) {
      const b = i * TISSUE_PHASES;
      if (hiSim.W[b + PH.C1] + hiSim.W[b + PH.C2] + hiSim.W[b + PH.H1] + hiSim.W[b + PH.H2] > 0) {
        hiSim.G[i] = hiG;
        loSim.G[i] = loG;
      }
    }
    for (let s = 0; s < 150; s++) {
      hiSim.step();
      loSim.step();
    }
    let mHi = 0;
    let mLo = 0;
    for (let i = 0; i < 32 * 32; i++) {
      mHi += hiSim.W[i * TISSUE_PHASES + PH.M];
      mLo += loSim.W[i * TISSUE_PHASES + PH.M];
    }
    expect(mHi).toBeGreaterThan(mLo * 2);
  });

  it('advects dense unmortared lobes downstream via cohesive budding while leaving anchored/no-budding stationary', () => {
    // Isolate pure transport (chemistry off) on a single dense droplet vs no-budding control
    const base = defaultTissueConfig({
      width: 48,
      height: 32,
      seed: 1,
      flowDrive: 280,
      advectDroplet: 0.04,
      budCohesionMin: 400,
      kLight: 0,
      kSyn: [0, 0, 0, 0, 0],
      kDeg: [0, 0, 0, 0, 0],
      kCrossCore: 0,
      kCrossShell: 0,
      kMortar: 0,
      kMortarJunc: 0,
      mutGeneRate: 0,
    });
    const simBud = new TissueSim(base, 'colony');
    const simNoBud = new TissueSim(applyTissueAblation(base, 'no-budding'), 'colony');
    // Remove initial mortar node so the lobe is free to drift
    for (const sim of [simBud, simNoBud]) {
      for (let i = 0; i < 48 * 32; i++) {
        sim.A[i] += sim.W[i * TISSUE_PHASES + PH.M];
        sim.W[i * TISSUE_PHASES + PH.M] = 0;
      }
      sim.updateFlow(true);
    }
    for (let s = 0; s < 120; s++) {
      simBud.step();
      simNoBud.step();
    }

    const meanX = (sim: TissueSim) => {
      let sx = 0;
      let sw = 0;
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 48; x++) {
          const b = (y * 48 + x) * TISSUE_PHASES;
          const liv = sim.W[b + PH.C1] + sim.W[b + PH.C2] + sim.W[b + PH.H1] + sim.W[b + PH.H2];
          sx += x * liv;
          sw += liv;
        }
      }
      return sw > 0 ? sx / sw : 0;
    };

    expect(simBud.matterResidual()).toBe(0n);
    expect(simNoBud.matterResidual()).toBe(0n);
    expect(meanX(simBud)).toBeGreaterThan(meanX(simNoBud) + 1.5);
  });

  it('produces valid observations and RGBA renders across all 5 views including genes', () => {
    const cfg = defaultTissueConfig({ width: 32, height: 32, seed: 3 });
    const sim = new TissueSim(cfg, 'lineages');
    for (let s = 0; s < 20; s++) sim.step();
    const snap = {
      width: 32,
      height: 32,
      A: sim.A,
      F: sim.F,
      W: sim.W,
      G: sim.G,
      pressure: sim.pressure,
      fluxE: sim.fluxE,
      fluxS: sim.fluxS,
      shear: sim.shear,
    };
    const st = observeTissue(snap);
    expect(st.coreDroplets).toBeGreaterThan(0);
    expect(st.nestedFraction).toBeGreaterThan(0.5);
    expect(st.geneSpread).toBeGreaterThan(10);

    const out = new Uint8ClampedArray(32 * 32 * 4);
    for (const view of ['composite', 'genes', 'organelles', 'vessels', 'food'] as const) {
      renderTissue(snap, view, out, 4);
      expect(out[3]).toBe(255);
    }
  });
});
