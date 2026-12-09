import { describe, expect, it } from 'vitest';
import {
  DropletKernelRef,
  KERNEL_MOTIFS,
  NestedFissionTracker,
  defaultDropletKernelConfig,
  defaultOrganelleConfig,
  defaultReefConfig,
  makeOrganelleChiMatrix,
  observeDigest,
  observeFindDroplets,
  observeMotifStats,
  observeNestedFission,
  observeOrganelles,
  observeReef,
  observeTotalMatter,
  reefPersistenceCorr,
} from '../src/oligomer/droplets-kernel.ts';

describe('Phase B2: bit-exact fixed-point droplet+phage kernel (CPU ref for WebGPU)', () => {
  it('conserves exact integer matter (0 residual) and is bit-deterministic', () => {
    const run = () => {
      const r = new DropletKernelRef(
        defaultDropletKernelConfig({
          width: 32,
          height: 32,
          seed: 7,
          kInfect: 0.34,
          mutMotif: 0.0005,
          mutPhage: 0.001,
        }),
      );
      r.seedDroplet(10, 16, 3, 0, 0.85);
      r.seedDroplet(22, 16, 3, 1, 0.85);
      r.seedPhage(10, 16, 0, 30);
      for (let t = 0; t < 250; t++) {
        r.step();
        if (t % 50 === 0) {
          expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
        }
      }
      expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
      return observeDigest(r.A, r.F, r.W, r.P);
    };
    expect(run()).toBe(run());
  });

  it('spontaneously divides 1 seeded droplet into >= 4 discrete droplets with zero split() code', () => {
    const r = new DropletKernelRef(
      defaultDropletKernelConfig({ width: 48, height: 48, seed: 1, kInfect: 0, mutMotif: 0, mutPhage: 0 }),
    );
    r.seedDroplet(24, 24, 3, 0, 0.85);
    expect(observeFindDroplets(r.W, 48, 48, 0.25).length).toBe(1);
    let maxDrops = 1;
    for (let t = 1; t <= 3000; t++) {
      r.step();
      if (t % 250 === 0) {
        const n = observeFindDroplets(r.W, 48, 48, 0.25).length;
        if (n > maxDrops) maxDrops = n;
      }
    }
    expect(maxDrops).toBeGreaterThanOrEqual(4);
    expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
  });

  it('specialist phage amplifies on matching host motif and spares off-target motif', () => {
    const r = new DropletKernelRef(
      defaultDropletKernelConfig({
        width: 28,
        height: 24,
        seed: 21,
        kInfect: 0.34,
        kDecayP: 0.02,
        diffP: 0.22,
        mutMotif: 0,
        mutPhage: 0,
      }),
    );
    r.seedDroplet(8, 12, 3, 0, 0.85);
    r.seedDroplet(20, 12, 3, 1, 0.85);
    r.seedPhage(8, 12, 0, 40);
    let peakP0 = 40;
    for (let t = 0; t < 250; t++) {
      r.step();
      const st = observeMotifStats(r.W, r.P);
      if (st.phageTotals[0] > peakP0) peakP0 = st.phageTotals[0];
    }
    expect(peakP0).toBeGreaterThan(200);
    const st = observeMotifStats(r.W, r.P);
    expect(st.shares[0]).toBeLessThan(st.shares[1]);
    expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
  });

  it('rejects out-of-range or non-finite parameters and invalid seeding', () => {
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ kInfect: Number.NaN }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ mutPhage: 2 }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ diffW: 0.5 }))).toThrow();
    const r = new DropletKernelRef(defaultDropletKernelConfig({ width: 8, height: 8 }));
    expect(() => r.seedPhage(0, 0, KERNEL_MOTIFS, 10)).toThrow();
    expect(() => r.seedPhage(0, 0, 0, Number.NaN)).toThrow();
    expect(() => r.seedDroplet(4.5, 4, 2, 0, 0.85)).toThrow();
    expect(() => r.seedDroplet(4, 4, 2, 0, -0.5)).toThrow();
    expect(() => r.seedDroplet(4, 4, -1, 0, 0.85)).toThrow();
    expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
  });
});

describe('Stage 1: multi-phase Flory-Huggins organelle extension', () => {
  it('conserves exact integer matter (0 residual) and is deterministic with organelleMode=1 and phageGateK>0', () => {
    const run = () => {
      const r = new DropletKernelRef(
        defaultDropletKernelConfig({
          width: 32,
          height: 32,
          seed: 42,
          kInfect: 0.34,
          mutMotif: 0.0005,
          mutPhage: 0.001,
          organelle: defaultOrganelleConfig({ phageGateK: 128 }),
        }),
      );
      r.seedDroplet(12, 16, 3, 0, 0.85);
      r.seedDroplet(17, 16, 2, 3, 0.75);
      r.seedPhage(12, 11, 0, 30);
      for (let t = 0; t < 200; t++) {
        r.step();
        expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
      }
      return observeDigest(r.A, r.F, r.W, r.P);
    };
    expect(run()).toBe(run());
  });

  it('handles extreme legal concentration differences in Pass 3 without i32 overflow', () => {
    const r = new DropletKernelRef(
      defaultDropletKernelConfig({
        width: 24,
        height: 24,
        seed: 1,
        mobility: 0,
        diffW: 0.25,
        noiseAmp: 0,
        kLight: 0,
        kInfect: 0,
        mutMotif: 0,
        mutPhage: 0,
        organelle: defaultOrganelleConfig({
          kSyn: [0, 0, 0, 0, 0, 0],
          kDeg: [0, 0, 0, 0, 0, 0],
          kCross: 0,
          phageGateK: 0,
        }),
      }),
    );
    // 256 * 1024 = 262144 on a single tile: diffWQ16 * dW = 16384 * 262144 = 2^32 (would wrap to 0 without hi/lo split)
    r.seedDroplet(12, 12, 0, 0, 256);
    const centerIdx = (12 * 24 + 12) * KERNEL_MOTIFS + 0;
    const eastIdx = (12 * 24 + 13) * KERNEL_MOTIFS + 0;
    expect(r.W[centerIdx]).toBe(262144);
    r.step();
    expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
    // Exact flux out of center across each of the 4 cardinal edges is 262144 * 0.25 = 65536
    expect(r.W[eastIdx]).toBe(65536);
    expect(r.W[centerIdx]).toBe(0);
  });

  it('enforces organelle parameter bounds and matrix invariants', () => {
    const base = defaultOrganelleConfig();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ mobility: 0.2, organelle: base }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, coreCount: 0 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, coreCount: 6 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, kPack: 4.5 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, kCross: -0.1 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, phageGateK: 32769 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, phageGateK: 12.5 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, kappa: [2.5, 0, 0, 0, 0, 0] } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, bulkB: [1, 1, 1] } }))).toThrow();
    const badDiag = makeOrganelleChiMatrix(1.5, 1.5, 0.025, 3);
    badDiag[0] = 0.1;
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, chiMatrix: badDiag } }))).toThrow();
    const asym = makeOrganelleChiMatrix(1.5, 1.5, 0.025, 3);
    asym[1] = 0.5;
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ organelle: { ...base, chiMatrix: asym } }))).toThrow();
  });

  it('shell-gated phage diffusion attenuates phage spread through shell tiles while conserving matter', () => {
    const runWithGate = (phageGateK: number) => {
      const r = new DropletKernelRef(
        defaultDropletKernelConfig({
          width: 24,
          height: 24,
          seed: 9,
          kLight: 0,
          kInfect: 0,
          kDecayP: 0,
          diffP: 0.25,
          mutMotif: 0,
          mutPhage: 0,
          organelle: defaultOrganelleConfig({
            kSyn: [0, 0, 0, 0, 0, 0],
            kDeg: [0, 0, 0, 0, 0, 0],
            kCross: 0,
            phageGateK,
          }),
        }),
      );
      r.seedDroplet(12, 12, 3, 3, 1.0);
      r.seedPhage(12, 12, 0, 200);
      for (let t = 0; t < 20; t++) r.step();
      expect(observeTotalMatter(r.A, r.F, r.W, r.P)).toBe(r.initTotalMatter);
      // Count phage still within radius 2 of center
      let near = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy <= 4) {
            near += r.P[((12 + dy) * 24 + (12 + dx)) * KERNEL_MOTIFS + 0];
          }
        }
      }
      return near;
    };
    const gatedNear = runWithGate(128);
    const ungatedNear = runWithGate(0);
    expect(gatedNear).toBeGreaterThan(ungatedNear);
  });

  it('observeOrganelles classifies nested, partial, bare, mixedArtifact, freeShell, and pair entropy', () => {
    const W = new Uint32Array(32 * 32 * KERNEL_MOTIFS);
    const set = (x: number, y: number, m: number, v: number) => {
      W[(y * 32 + x) * KERNEL_MOTIFS + m] = v;
    };
    // 1. Nested core (m=0) at (6..8, 6..8) fully wrapped by shell (m=3) ring
    for (let y = 5; y <= 9; y++) {
      for (let x = 5; x <= 9; x++) {
        if (x >= 6 && x <= 8 && y >= 6 && y <= 8) set(x, y, 0, 900);
        else set(x, y, 3, 400);
      }
    }
    // 2. Second nested core (m=1) at (20..22, 6..8) wrapped by shell (m=4) ring (gives pair entropy = 2.0)
    for (let y = 5; y <= 9; y++) {
      for (let x = 19; x <= 23; x++) {
        if (x >= 20 && x <= 22 && y >= 6 && y <= 8) set(x, y, 1, 900);
        else set(x, y, 4, 400);
      }
    }
    // 3. Bare core (m=2) at (6..8, 20..22)
    for (let y = 20; y <= 22; y++) {
      for (let x = 6; x <= 8; x++) set(x, y, 2, 900);
    }
    // 4. Mixed artifact (50/50 core+shell inside) at (15..17, 20..22)
    for (let y = 20; y <= 22; y++) {
      for (let x = 15; x <= 17; x++) {
        set(x, y, 0, 500);
        set(x, y, 3, 500);
      }
    }
    // 5. Free shell droplet (m=5) isolated at (25..27, 25..27)
    for (let y = 25; y <= 27; y++) {
      for (let x = 25; x <= 27; x++) set(x, y, 5, 800);
    }

    const obs = observeOrganelles(W, 32, 32, 3);
    expect(obs.coreCountTotal).toBe(4);
    expect(obs.nestedCount).toBe(2);
    expect(obs.bareCount).toBe(1);
    expect(obs.mixedArtifactCount).toBe(1);
    expect(obs.partialCount).toBe(0);
    expect(obs.freeShellCount).toBe(1);
    expect(obs.nestedFraction).toBeCloseTo(0.5, 6);
    expect(obs.compositePairEntropy).toBeCloseTo(2.0, 6);
  });

  it('observeNestedFission tracks wrapped fission success and detects re-fusion failures', () => {
    const mkFrame = (
      cores: [number, number, number, number][],
      shells: [number, number, number, number][],
    ): Uint32Array => {
      const W = new Uint32Array(24 * 24 * KERNEL_MOTIFS);
      for (const [x0, x1, y0, y1] of cores) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) W[(y * 24 + x) * KERNEL_MOTIFS + 0] = 900;
        }
      }
      for (const [x0, x1, y0, y1] of shells) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (W[(y * 24 + x) * KERNEL_MOTIFS + 0] === 0) W[(y * 24 + x) * KERNEL_MOTIFS + 3] = 400;
          }
        }
      }
      return W;
    };

    // Case A: Wrapped parent splits into two daughters that both wrap and stay separate
    const parent = mkFrame([[6, 14, 10, 12]], [[5, 15, 9, 13]]);
    const splitBare = mkFrame([[6, 8, 10, 12], [12, 14, 10, 12]], [[5, 9, 9, 13]]);
    const splitWrapped = mkFrame([[6, 8, 10, 12], [12, 14, 10, 12]], [[5, 9, 9, 13], [11, 15, 9, 13]]);

    const okRes = observeNestedFission(
      [
        { step: 0, W: parent },
        { step: 50, W: splitBare },
        { step: 150, W: splitWrapped },
        { step: 550, W: splitWrapped },
      ],
      24,
      24,
      3,
      500,
    );
    expect(okRes.wrappedParentFissions).toBe(1);
    expect(okRes.succeededWrappedFissions).toBe(1);
    expect(okRes.fidelity).toBe(1);

    // Case B: Daughters re-fuse before window closes
    const tracker = new NestedFissionTracker(24, 24, 3, 500);
    tracker.observe(0, parent);
    tracker.observe(50, splitBare);
    tracker.observe(100, parent);
    const refSummary = tracker.summary();
    expect(refSummary.wrappedParentFissions).toBe(1);
    expect(refSummary.refusedWrappedFissions).toBe(1);
    expect(refSummary.fidelity).toBe(0);

    // Case C: First wrapped snapshot arrives AFTER the 500-step deadline (must not be credited)
    const lateRes = observeNestedFission(
      [
        { step: 0, W: parent },
        { step: 50, W: splitBare },
        { step: 600, W: splitWrapped },
      ],
      24,
      24,
      3,
      500,
    );
    expect(lateRes.wrappedParentFissions).toBe(1);
    expect(lateRes.unwrappedWrappedFissions).toBe(1);
    expect(lateRes.succeededWrappedFissions).toBe(0);
    expect(lateRes.fidelity).toBe(0);
  });
});

describe('Stage 2: persistent dead-matter reef solid phase R', () => {
  it('conserves exact integer matter (0 residual) at every step and is bit-deterministic', () => {
    const run = () => {
      const r = new DropletKernelRef(
        defaultDropletKernelConfig({
          width: 32,
          height: 32,
          seed: 77,
          kInfect: 0.34,
          mutMotif: 0.0005,
          mutPhage: 0.001,
          reef: defaultReefConfig(),
        }),
      );
      r.seedDroplet(10, 16, 3, 0, 0.85);
      r.seedDroplet(22, 16, 3, 4, 0.85);
      r.seedReef(22, 16, 4, 0.5);
      r.seedPhage(10, 16, 0, 30);
      for (let t = 0; t < 200; t++) {
        r.step();
        expect(observeTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
      }
      return observeDigest(r.A, r.F, r.W, r.P, r.R);
    };
    expect(run()).toBe(run());
  });

  it('enforces reef parameter bounds and rejects invalid seedReef calls', () => {
    const base = defaultReefConfig();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, rCap: 0 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, rCap: 5000 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, kWeather: 0.2 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, reefPhageGateK: 40000 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, reefInfectGateK: -1 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, reefLightShade: 1.5 } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, kCalcify: [1, 1] } }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ reef: { ...base, kBore: [5, 0, 0, 0, 0, 0] } }))).toThrow();
    const r = new DropletKernelRef(defaultDropletKernelConfig({ width: 8, height: 8, reef: base }));
    expect(() => r.seedReef(2.5, 4, 1, 0.5)).toThrow();
    expect(() => r.seedReef(4, 4, -1, 0.5)).toThrow();
    expect(() => r.seedReef(4, 4, 1, -0.5)).toThrow();
    expect(observeTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
  });

  it('builders calcify immobile R, borers mine R -> F, and reef shelters against phage', () => {
    // 1. Builder calcification + immobility
    const rCalc = new DropletKernelRef(
      defaultDropletKernelConfig({
        width: 16,
        height: 16,
        seed: 5,
        kLight: 0,
        kSyn: 0,
        kDeg: 0,
        kInfect: 0,
        diffW: 0,
        mobility: 0,
        noiseAmp: 0,
        mutMotif: 0,
        mutPhage: 0,
        reef: defaultReefConfig({
          kCalcify: [0.5, 0, 0, 0, 0, 0],
          kBore: [0, 0, 0, 0, 0, 0],
          kWeather: 0,
          kSynOverride: [0, 0, 0, 0, 0, 0],
        }),
      }),
    );
    rCalc.seedDroplet(8, 8, 1, 0, 0.8);
    for (let t = 0; t < 15; t++) rCalc.step();
    expect(observeTotalMatter(rCalc.A, rCalc.F, rCalc.W, rCalc.P, rCalc.R)).toBe(rCalc.initTotalMatter);
    const centerReef = rCalc.R[8 * 16 + 8];
    expect(centerReef).toBeGreaterThan(400);
    // Distant empty tile still has zero R (diffR = 0)
    expect(rCalc.R[0]).toBe(0);

    // 2. Borer mines R -> F
    const rBore = new DropletKernelRef(
      defaultDropletKernelConfig({
        width: 16,
        height: 16,
        seed: 6,
        kLight: 0,
        kSyn: 0,
        kDeg: 0,
        kInfect: 0,
        diffW: 0,
        diffF: 0,
        mobility: 0,
        noiseAmp: 0,
        mutMotif: 0,
        mutPhage: 0,
        reef: defaultReefConfig({
          kCalcify: [0, 0, 0, 0, 0, 0],
          kBore: [0, 0, 0, 0, 1.0, 0],
          kWeather: 0,
          kSynOverride: [0, 0, 0, 0, 0, 0],
        }),
      }),
    );
    rBore.seedReef(8, 8, 1, 0.6);
    rBore.seedDroplet(8, 8, 1, 4, 0.5);
    const rBefore = rBore.R[8 * 16 + 8];
    const fBefore = rBore.F[8 * 16 + 8];
    for (let t = 0; t < 10; t++) rBore.step();
    expect(observeTotalMatter(rBore.A, rBore.F, rBore.W, rBore.P, rBore.R)).toBe(rBore.initTotalMatter);
    expect(rBore.R[8 * 16 + 8]).toBeLessThan(rBefore);
    expect(rBore.F[8 * 16 + 8]).toBeGreaterThan(fBefore);

    // 3. Reef infection + diffusion gate shelters local droplet
    const runPhage = (gate: number) => {
      const r = new DropletKernelRef(
        defaultDropletKernelConfig({
          width: 16,
          height: 16,
          seed: 7,
          kLight: 0,
          kSyn: 0,
          kDeg: 0,
          kInfect: 0.8,
          kDecayP: 0.02,
          diffP: 0.22,
          diffW: 0,
          mobility: 0,
          noiseAmp: 0,
          mutMotif: 0,
          mutPhage: 0,
          reef: defaultReefConfig({
            kCalcify: [0, 0, 0, 0, 0, 0],
            kBore: [0, 0, 0, 0, 0, 0],
            kWeather: 0,
            reefPhageGateK: gate,
            reefInfectGateK: gate,
            kSynOverride: [0, 0, 0, 0, 0, 0],
          }),
        }),
      );
      r.seedReef(8, 8, 2, 0.8);
      r.seedDroplet(8, 8, 1, 0, 0.8);
      r.seedPhage(8, 8, 0, 80);
      for (let t = 0; t < 15; t++) r.step();
      return r.W[(8 * 16 + 8) * KERNEL_MOTIFS + 0];
    };
    expect(runPhage(64)).toBeGreaterThan(runPhage(0));
  });

  it('observeReef and reefPersistenceCorr compute 3-guild shares, components, and spatial memory', () => {
    const N = 16 * 16;
    const A = new Uint32Array(N).fill(400);
    const F = new Uint32Array(N).fill(200);
    const W = new Uint32Array(N * KERNEL_MOTIFS);
    const P = new Uint32Array(N * KERNEL_MOTIFS);
    const R = new Uint32Array(N);
    // 3x3 reef block at (4..6, 4..6)
    for (let y = 4; y <= 6; y++) {
      for (let x = 4; x <= 6; x++) R[y * 16 + x] = 500;
    }
    // Equal builder (m=0), dweller (m=2), borer (m=4) mass
    W[(5 * 16 + 5) * KERNEL_MOTIFS + 0] = 300; // sheltered inside reef
    W[(10 * 16 + 10) * KERNEL_MOTIFS + 2] = 300; // open water
    W[(5 * 16 + 7) * KERNEL_MOTIFS + 4] = 300; // 4-adjacent to reef (sheltered)

    const obs = observeReef(A, F, W, P, R, 16, 16, defaultReefConfig());
    expect(obs.reefComponentCount).toBe(1);
    expect(obs.reefTileCount).toBe(9);
    expect(obs.builderShare).toBeCloseTo(1 / 3, 6);
    expect(obs.dwellerShare).toBeCloseTo(1 / 3, 6);
    expect(obs.borerShare).toBeCloseTo(1 / 3, 6);
    expect(obs.guildHillD1).toBeCloseTo(3.0, 6);
    expect(obs.shelteredBiomassFraction).toBeCloseTo(2 / 3, 6);
    expect(reefPersistenceCorr(R, R)).toBeCloseTo(1.0, 6);
  });

  it('handles extreme legal concentrations in scalar/reef Pass 3 without i32 overflow and enforces dimension/bound/periodic invariants', () => {
    const r = new DropletKernelRef(
      defaultDropletKernelConfig({
        width: 24,
        height: 24,
        seed: 1,
        mobility: 0,
        diffW: 0.25,
        noiseAmp: 0,
        kLight: 0,
        kSyn: 0,
        kDeg: 0,
        kInfect: 0,
        mutMotif: 0,
        mutPhage: 0,
        reef: defaultReefConfig({
          kCalcify: [0, 0, 0, 0, 0, 0],
          kBore: [0, 0, 0, 0, 0, 0],
          kWeather: 0,
          kSynOverride: [0, 0, 0, 0, 0, 0],
        }),
      }),
    );
    r.seedDroplet(12, 12, 0, 0, 256); // 262144 on single tile
    r.step();
    expect(observeTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
    expect(r.W[(12 * 24 + 13) * KERNEL_MOTIFS + 0]).toBe(65536);

    // Tightened scalar bounds and dimension/address-capacity bounds
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ bulkB: 2.5 }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ kappa: 2.5 }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ width: 0, height: 8 }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ width: 4294967296, height: 4, initMatterPerTile: 0 }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ mobility: 0.2 }))).toThrow();
    expect(() => new DropletKernelRef(defaultDropletKernelConfig({ mobility: 0.2, reef: defaultReefConfig() }))).toThrow();

    // Small 2x8 grid patch wrapping (r=3 scan must wrap cleanly without negative modulo)
    const tiny = new DropletKernelRef(
      defaultDropletKernelConfig({ width: 2, height: 8, seed: 5, mutMotif: 0.5, reef: defaultReefConfig() }),
    );
    tiny.seedDroplet(0, 4, 1, 0, 0.8);
    for (let t = 0; t < 20; t++) {
      tiny.step();
      expect(observeTotalMatter(tiny.A, tiny.F, tiny.W, tiny.P, tiny.R)).toBe(tiny.initTotalMatter);
    }

    // Fully periodic seeding for out-of-range coordinates
    const p = new DropletKernelRef(defaultDropletKernelConfig({ width: 8, height: 8, reef: defaultReefConfig() }));
    p.seedDroplet(16, -8, 0, 0, 0.5);
    expect(p.W[0 * KERNEL_MOTIFS + 0]).toBe(512);
    p.seedReef(16, -8, 0, 0.25);
    expect(p.R[0]).toBe(256);
    expect(observeTotalMatter(p.A, p.F, p.W, p.P, p.R)).toBe(p.initTotalMatter);
  });
});
