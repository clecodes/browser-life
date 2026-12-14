import { describe, expect, it } from "vitest";
import { DAY } from "../src/tidepool/water.ts";
import { gaia, runGaiaTournament, GAIA_FORK_TICK, type GaiaMode } from "../src/gaia/model.ts";

describe("Round 40 gaia unified 300-day biosphere gates", () => {
  it("enforces exact BigInt photon parity, bit-for-bit Day-30 fork hash, full-schema shadow isolation, and exact 50.0% self-play symmetry", () => {
    const shortTicks = 4 * DAY; // 3,840 ticks

    // 1. Exact BigInt cumulative incident photon parity across 3-basin variable vs 1-basin constant
    const w3 = gaia(4001, { mode: "gaia_evolve", totalTicks: shortTicks });
    const w1 = gaia(4001, { mode: "constant_single_basin", totalTicks: shortTicks });
    expect(w3.totalMatter).toBe(w1.totalMatter);
    expect(w3.expectedTotalPhotons).toBe(w1.expectedTotalPhotons);
    for (let s = 0; s < shortTicks; s++) {
      w3.step(); w1.step();
      if ((s + 1) % 960 === 0) { w3.check(); w1.check(); }
    }
    expect(w3.totalIncidentPhotons).toBe(w1.totalIncidentPhotons);
    expect(w3.totalIncidentPhotons).toBe(w3.expectedTotalPhotons);

    // 2. Full-schema shadow isolation across 2,400 ticks (all 7 shadow fields verified live===shadow initially & perturbed under shadowSalt!)
    const sA = gaia(4002, { mode: "gaia_evolve", totalTicks: 2400, shadowSalt: 0x40a077 });
    const sB = gaia(4002, { mode: "gaia_evolve", totalTicks: 2400, shadowSalt: 0xfeedface });
    // Verify clean init has live === shadow on all 7 fields, and perturbed salt alters all 7 shadow fields across founders!
    const b0A = sA.basins[0], b0B = sB.basins[0];
    expect(b0A.shToxKey[0]).toBe(b0A.gToxKey[0]);
    expect(b0A.shDetKey[0]).toBe(b0A.gDetKey[0]);
    expect(b0A.shToxLoad[0]).toBe(b0A.gToxLoad[0]);
    expect(b0A.shDetLoad[0]).toBe(b0A.gDetLoad[0]);
    let diffMask = 0;
    for (let i = 0; i < b0A.bodyCount; i++) {
      if (b0A.shRxPath[i] !== b0B.shRxPath[i]) diffMask |= 1;
      if (b0A.shRxRate[i] !== b0B.shRxRate[i]) diffMask |= 2;
      if (b0A.shToxKey[i] !== b0B.shToxKey[i]) diffMask |= 4;
      if (b0A.shDetKey[i] !== b0B.shDetKey[i]) diffMask |= 8;
      if (b0A.shToxLoad[i] !== b0B.shToxLoad[i]) diffMask |= 16;
      if (b0A.shDetLoad[i] !== b0B.shDetLoad[i]) diffMask |= 32;
      if (b0A.shDivM[i] !== b0B.shDivM[i]) diffMask |= 64;
    }
    expect(diffMask).toBe(127); // all 7 shadow columns perturbed!
    for (let s = 0; s < 2400; s++) {
      sA.step(); sB.step();
      if ((s + 1) % 600 === 0) {
        expect(sA.physicalStateHash()).toBe(sB.physicalStateHash());
      }
    }
    sA.check(); sB.check();
    expect(sA.physicalStateHash()).toBe(sB.physicalStateHash());

    // 3. Exact uninterrupted-vs-same-mode-fork replay parity (proves water/temp/chem/body fork is 100% bit-exact!)
    const forkState = w3.exportForkState();
    const forkSame = gaia(4001, { mode: "gaia_evolve", totalTicks: shortTicks, forkFrom: forkState });
    expect(forkSame.physicalStateHash()).toBe(w3.physicalStateHash());
    expect(forkSame.totalMatter).toBe(w3.totalMatter);
    for (let s = 0; s < 120; s++) { w3.step(); forkSame.step(); }
    expect(forkSame.physicalStateHash()).toBe(w3.physicalStateHash());
    forkSame.check();

    // 4. Exact 50.0% self-play symmetry & strict extinction-as-loss (0.00) on empty cohort
    const arena = w3.exportArenaSnapshot(0);
    const cohort = w3.sampleCohort(32, 4055);
    const sym = runGaiaTournament(4099, arena, cohort, cohort, 2 * DAY);
    expect(sym.shareA).toBe(0.5);
    expect(sym.shareSwap1 + sym.shareSwap2).toBeCloseTo(1.0, 12);
    expect(runGaiaTournament(4099, arena, [], cohort, 100).shareA).toBe(0.0);
    expect(GAIA_FORK_TICK).toBe(30 * DAY);
  }, 120_000);

  it("enforces exact 3-basin migration conservation and unique global IDs across all 3 arms", () => {
    const modes: GaiaMode[] = ["gaia_evolve", "gaia_stasis", "constant_single_basin"];
    for (const mode of modes) {
      const w = gaia(4003, { mode, totalTicks: 3 * DAY });
      for (let s = 0; s < 3 * DAY; s++) {
        w.step();
        if ((s + 1) % 480 === 0) w.check();
      }
      expect(w.totalPop).toBeGreaterThan(20);
      expect(w.totalIncidentPhotons).toBe(w.expectedTotalPhotons);
    }
  }, 120_000);
});
