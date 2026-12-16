import { describe, expect, it } from "vitest";
import { compareSnapshotsBitwise } from "../src/accelerator/model.ts";
import { DAY, PALEO_TICKS, paleo, paleoSunPermille } from "../src/paleo/model.ts";

describe("Round 38 paleo exact photon-deficit parity, pre-divergence identity & conservation", () => {
  it("enforces exact 9,000 per-mille-day photon-deficit parity, bit-for-bit pre-divergence identity, and zero matter error", () => {
    // 1. Exact integer photon-deficit parity across all 288,000 ticks: evolve_extinction === gradual_cooling!
    let sumImpact = 0, sumGradual = 0, sumNoExt = 0;
    for (let tick = 1; tick <= PALEO_TICKS; tick++) {
      sumImpact += paleoSunPermille("evolve_extinction", tick);
      sumGradual += paleoSunPermille("gradual_cooling", tick);
      sumNoExt += paleoSunPermille("no_extinction", tick);
    }
    expect(sumImpact).toBe(sumGradual);
    expect(sumNoExt - sumImpact).toBe(9000 * DAY);

    // 2. Bit-for-bit identical states across all 4 arms before Day 60 (verified over 1,200 ticks)
    const wEv = paleo(3801, { mode: "evolve_extinction" });
    const wSt = paleo(3801, { mode: "stasis_extinction" });
    const wNo = paleo(3801, { mode: "no_extinction" });
    const wGr = paleo(3801, { mode: "gradual_cooling" });
    for (let k = 0; k < 1200; k++) {
      wEv.step(); wSt.step(); wNo.step(); wGr.step();
    }
    wEv.check(); wSt.check(); wNo.check(); wGr.check();
    expect(compareSnapshotsBitwise(wEv.snapshot(), wSt.snapshot())).toBeNull();
    expect(compareSnapshotsBitwise(wEv.snapshot(), wNo.snapshot())).toBeNull();
    expect(compareSnapshotsBitwise(wEv.snapshot(), wGr.snapshot())).toBeNull();
    expect(wEv.bodyCount).toBeGreaterThan(0);

    // 3. Shadow isolation: perturbing shadowSalt leaves physical state bit-for-bit identical!
    const wEvShad = paleo(3801, { mode: "evolve_extinction", shadowSalt: 0x123456 });
    for (let k = 0; k < 1200; k++) wEvShad.step();
    const sA = wEv.snapshot(), sB = wEvShad.snapshot();
    expect(sB.bodies.length).toBe(sA.bodies.length);
    for (let i = 0; i < sA.bodies.length; i++) {
      expect(sB.bodies[i].id).toBe(sA.bodies[i].id);
      expect(sB.bodies[i].energy).toBe(sA.bodies[i].energy);
      expect(sB.bodies[i].mass).toBe(sA.bodies[i].mass);
    }
  }, 60_000);
});
