import { describe, expect, it } from 'vitest';
import {
  CASSETTE_SLOTS,
  CassetteKernelRef,
  STARTER_SYN_GENOME,
  cassetteDistinctTypes,
  cassetteLength,
  defaultCassetteKernelConfig,
  insertCassette,
  mutateCassetteGenome,
  observeCassetteDigest,
  observeCassetteTotalMatter,
  observeCassettes,
  packCassetteGenome,
  unpackCassetteGenome,
} from '../src/oligomer/cassette-kernel.ts';

describe('Stage 3: uncapped modular cassette genome + reef + phage transduction kernel', () => {
  it('packs/unpacks 8-cassette genomes and mutates via duplication, deletion, substitution, and insertion', () => {
    const g = packCassetteGenome([2, 1, 0, 3, 1, 0, 2, 1]);
    expect(unpackCassetteGenome(g)).toEqual([2, 1, 0, 3, 1, 0, 2, 1]);
    expect(cassetteLength(g)).toBe(10);
    expect(cassetteDistinctTypes(g)).toBe(6);

    // Duplication increases length by 1
    const dup = mutateCassetteGenome(STARTER_SYN_GENOME, 0, 0, 0, 12, 1, 1);
    expect(cassetteLength(dup)).toBe(2);

    // Deletion cannot shrink below L=1
    const delMin = mutateCassetteGenome(STARTER_SYN_GENOME, 1, 0, 0, 12, 1, 1);
    expect(delMin).toBe(STARTER_SYN_GENOME);
    const del2 = mutateCassetteGenome(dup, 1, 0, 0, 12, 1, 1);
    expect(cassetteLength(del2)).toBe(1);

    // Substitution preserves length
    const sub = mutateCassetteGenome(STARTER_SYN_GENOME, 2, 0, 0, 12, 1, 1);
    expect(cassetteLength(sub)).toBe(1);
    expect(sub).not.toBe(STARTER_SYN_GENOME);

    // Respects switchEnabled=0 and reefEnabled=0 guards
    const noSwitch = insertCassette(STARTER_SYN_GENOME, 4, 12, 0, 1);
    expect(noSwitch).toBe(STARTER_SYN_GENOME);
    const noReef = insertCassette(STARTER_SYN_GENOME, 1, 12, 1, 0);
    expect(noReef).toBe(STARTER_SYN_GENOME);
    const withShield = insertCassette(STARTER_SYN_GENOME, 3, 12, 1, 1);
    expect(unpackCassetteGenome(withShield)[3]).toBe(1);
  });

  it('conserves exact integer matter (res === 0n) at every step and is bit-deterministic', () => {
    const run = () => {
      const r = new CassetteKernelRef(
        defaultCassetteKernelConfig({
          width: 32,
          height: 32,
          seed: 31,
          kInfect: 0.38,
          mutMotif: 0.0005,
          mutPhage: 0.001,
          mutGene: 0.002,
          pPackage: 0.5,
          pTransduce: 0.005,
        }),
      );
      r.seedDroplet(10, 16, 3, 0, 0.85, packCassetteGenome([2, 1, 0, 1, 1, 0, 0, 1]));
      r.seedDroplet(22, 16, 3, 2, 0.85, packCassetteGenome([1, 0, 2, 0, 0, 1, 1, 0]));
      r.seedReef(16, 16, 4, 0.45);
      r.seedPhage(10, 16, 0, 30, 4);
      for (let t = 0; t < 200; t++) {
        r.step();
        expect(observeCassetteTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
      }
      return observeCassetteDigest(r.A, r.F, r.W, r.P, r.R, r.G, r.PT);
    };
    expect(run()).toBe(run());
  });

  it('handles extreme legal concentration differences in Pass 3 without i32 overflow', () => {
    const r = new CassetteKernelRef(
      defaultCassetteKernelConfig({
        width: 24,
        height: 24,
        seed: 1,
        mobility: 0,
        diffW: 0.25,
        noiseAmp: 0,
        kLight: 0,
        kSynBase: 0,
        kSynBonus: 0,
        kHarvestBonus: 0,
        kDegBase: 0,
        kDegMin: 0,
        kGeneCost: 0,
        kInfect: 0,
        mutMotif: 0,
        mutPhage: 0,
        mutGene: 0,
        pTransduce: 0,
        reefEnabled: false,
      }),
    );
    const g = packCassetteGenome([1, 0, 0, 2, 0, 0, 0, 0]);
    r.seedDroplet(12, 12, 0, 0, 256, g);
    r.step();
    expect(observeCassetteTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
    const eastIdx = (12 * 24 + 13) * CASSETTE_SLOTS + 0;
    expect(r.W[eastIdx]).toBe(65536);
    expect(r.G[eastIdx]).toBe(g);
  });

  it('enforces parameter bounds and rejects invalid genome/seeding calls', () => {
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ mobility: 0.2 }))).toThrow();
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ bulkB: 2.5 }))).toThrow();
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ width: 0, height: 8 }))).toThrow();
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ width: 4294967296, height: 4, initMatterPerTile: 0 }))).toThrow();
    // Small 2x8 grid patch wrapping across all 3 Pass 5 scans (r=3 and r=2)
    const tiny = new CassetteKernelRef(
      defaultCassetteKernelConfig({ width: 2, height: 8, seed: 5, mutMotif: 0.5, mutGene: 0.5, pTransduce: 0.05 }),
    );
    tiny.seedDroplet(0, 4, 1, 0, 0.8, packCassetteGenome([1, 0, 0, 0, 1, 0, 0, 1]));
    tiny.seedPhage(0, 4, 0, 40, 4);
    for (let t = 0; t < 20; t++) {
      tiny.step();
      expect(observeCassetteTotalMatter(tiny.A, tiny.F, tiny.W, tiny.P, tiny.R)).toBe(tiny.initTotalMatter);
    }
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ pTransduce: 0.1 }))).toThrow();
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ pInduceSwitch: 0.5 }))).toThrow();
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ maxGenomeLen: 25 }))).toThrow();
    expect(() => new CassetteKernelRef(defaultCassetteKernelConfig({ compMult: 5 }))).toThrow();
    expect(() => packCassetteGenome([4, 0, 0, 0, 0, 0, 0, 0])).toThrow();
    const r = new CassetteKernelRef(
      defaultCassetteKernelConfig({ width: 8, height: 8, maxGenomeLen: 6, switchEnabled: false, reefEnabled: false }),
    );
    expect(() => r.seedDroplet(4, 4, 2, 0, 0.85, 0)).toThrow();
    expect(() => r.seedDroplet(4, 4, 2, 0, 0.85, 0x100000000)).toThrow();
    expect(() => r.seedDroplet(4, 4, 2, 0, 0.85, 4)).toThrow(); // non-canonical upper nibble bit
    expect(() => r.seedDroplet(4, 4, 2, 0, 0.85, packCassetteGenome([3, 0, 0, 3, 0, 1, 0, 0]))).toThrow(); // L=7 > maxGenomeLen=6
    expect(() => r.seedDroplet(4, 4, 2, 0, 0.85, packCassetteGenome([1, 0, 0, 0, 1, 0, 0, 0]))).toThrow(); // SWITCH disabled
    expect(() => r.seedDroplet(4, 4, 2, 0, 0.85, packCassetteGenome([1, 1, 0, 0, 0, 0, 0, 0]))).toThrow(); // CALC disabled
    expect(() => r.seedPhage(4, 4, 0, 10, 9)).toThrow();
    expect(() => r.seedPhage(4, 4, 0, 10, 5)).toThrow(); // SWITCH cargo disabled
    expect(() => r.seedPhage(4, 4, 0, 10, 2)).toThrow(); // CALC cargo disabled
    // Fully periodic seeding
    r.seedDroplet(16, -8, 0, 0, 0.5, STARTER_SYN_GENOME);
    expect(r.W[0]).toBe(512);
    expect(r.G[0]).toBe(STARTER_SYN_GENOME);
    r.seedReef(16, -8, 0, 0.25);
    expect(r.R[0]).toBe(256);
    expect(observeCassetteTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
  });

  it('matter-paying gene overhead makes lean genomes outcompete bloated genomes without phage/reef', () => {
    const r = new CassetteKernelRef(
      defaultCassetteKernelConfig({
        width: 32,
        height: 24,
        seed: 12,
        kInfect: 0,
        mutMotif: 0,
        mutPhage: 0,
        mutGene: 0,
        pTransduce: 0,
        reefEnabled: false,
        kGeneCost: 0.008,
      }),
    );
    const lean = packCassetteGenome([1, 0, 0, 0, 0, 0, 0, 0]); // L=1
    const bloated = packCassetteGenome([1, 0, 0, 2, 2, 0, 2, 2]); // L=9
    r.seedDroplet(8, 12, 3, 0, 0.85, lean);
    r.seedDroplet(24, 12, 3, 1, 0.85, bloated);
    for (let t = 0; t < 400; t++) r.step();
    expect(observeCassetteTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
    let leanW = 0;
    let bloatW = 0;
    for (let i = 0; i < r.nTiles; i++) {
      leanW += r.W[i * CASSETTE_SLOTS + 0];
      bloatW += r.W[i * CASSETTE_SLOTS + 1];
    }
    expect(leanW).toBeGreaterThan(bloatW * 2);
  });

  it('inducible SWITCH cassette triggers conserved antigen switching under cognate phage', () => {
    const runSwitch = (withSwitch: boolean) => {
      const r = new CassetteKernelRef(
        defaultCassetteKernelConfig({
          width: 24,
          height: 24,
          seed: 17,
          kInfect: 0,
          kDecayP: 0,
          diffP: 0,
          mutMotif: 0,
          mutPhage: 0,
          mutGene: 0,
          pTransduce: 0,
          reefEnabled: false,
          switchEnabled: withSwitch,
          senseThresh: 10,
          pInduceSwitch: 0.25,
        }),
      );
      const g = withSwitch ? packCassetteGenome([1, 0, 0, 0, 3, 0, 0, 0]) : STARTER_SYN_GENOME;
      r.seedDroplet(12, 12, 3, 0, 0.85, g);
      r.seedPhage(12, 12, 0, 50);
      for (let t = 0; t < 20; t++) r.step();
      expect(observeCassetteTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
      let switchedW = 0;
      for (let i = 0; i < r.nTiles; i++) {
        for (let s = 1; s < CASSETTE_SLOTS; s++) switchedW += r.W[i * CASSETTE_SLOTS + s];
      }
      return switchedW;
    };
    expect(runSwitch(true)).toBeGreaterThan(1000);
    expect(runSwitch(false)).toBe(0);
  });

  it('phage transduction horizontally transfers a packaged cassette into a recipient droplet', () => {
    const r = new CassetteKernelRef(
      defaultCassetteKernelConfig({
        width: 24,
        height: 24,
        seed: 29,
        kInfect: 0,
        kDecayP: 0,
        diffP: 0,
        mutMotif: 0,
        mutPhage: 0,
        mutGene: 0,
        pTransduce: 0.05,
        compMult: 4,
        reefEnabled: true,
      }),
    );
    // Recipient carries SYN + COMPETENCE (no SHIELD=3 yet)
    const recipient = packCassetteGenome([1, 0, 0, 0, 0, 0, 0, 2]);
    r.seedDroplet(12, 12, 3, 0, 0.85, recipient);
    // Phage carries cargo = 4 (SHIELD cassette index 3 + 1)
    r.seedPhage(12, 12, 0, 40, 4);
    for (let t = 0; t < 30; t++) r.step();
    const obs = observeCassettes(r.A, r.F, r.W, r.P, r.R, r.G, r.PT);
    expect(observeCassetteTotalMatter(r.A, r.F, r.W, r.P, r.R)).toBe(r.initTotalMatter);
    expect(obs.meanCassetteCopies[3]).toBeGreaterThan(0.1);
  });
});
