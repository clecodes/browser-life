import { describe, expect, it } from "vitest";
import { aosReference, compareSnapshotsBitwise, soaAccelerator } from "../src/accelerator/model.ts";

describe("Round 37 accelerator exact bitwise parity & capacity gates", () => {
  it("matches AoS reference bit-for-bit across every tick 0..4800, detects planted order bugs, and aborts explicitly on capacity overflow", () => {
    const aos = aosReference(3701, { mode: "aos_reference" });
    const soa = soaAccelerator(3701, { mode: "soa_evolve" });
    expect(compareSnapshotsBitwise(aos.snapshot(), soa.snapshot())).toBeNull();

    for (let tick = 1; tick <= 4800; tick++) {
      aos.step();
      soa.step();
      // Every-tick bitwise parity check across all pools, bodies, floats, guts, and shadow!
      const diff = compareSnapshotsBitwise(aos.snapshot(), soa.snapshot());
      if (diff !== null) throw new Error(`Parity divergence at tick ${tick}: ${diff}`);
      if (tick % 400 === 0) { aos.check(); soa.check(); }
    }
    aos.check(); soa.check();
    // Verify non-trivial dynamics occurred during the 4,800-tick parity window!
    expect(soa.births).toBeGreaterThan(20);
    expect(soa.deaths).toBeGreaterThan(10);
    expect(soa.totalReactions).toBeGreaterThan(100);
    expect(soa.totalRejects).toBeGreaterThan(10);

    // Planted-bug check: flipped cellBody order MUST trigger bitwise parity failure!
    const aosBug = aosReference(3701, { mode: "aos_reference" });
    const soaBug = soaAccelerator(3701, { mode: "soa_evolve", plantOrderBug: true });
    let caughtBug = false;
    for (let tick = 1; tick <= 300; tick++) {
      aosBug.step(); soaBug.step();
      if (compareSnapshotsBitwise(aosBug.snapshot(), soaBug.snapshot()) !== null) { caughtBug = true; break; }
    }
    expect(caughtBug).toBe(true);

    // Hard capacity validation & overflow gates: fractional/NaN rejected; maxBodies=64 aborts explicitly on overflow
    expect(() => soaAccelerator(3701, { maxSnow: 76.5 })).toThrow(/Invalid capacity/);
    expect(() => soaAccelerator(3701, { maxBodies: 64.5 })).toThrow(/Invalid capacity/);
    expect(() => soaAccelerator(3701, { maxBodies: Number.NaN })).toThrow(/Invalid capacity/);
    expect(() => aosReference(3701, { maxBodies: 64.5 })).toThrow(/Invalid capacity/);
    const tiny = soaAccelerator(3701, { mode: "soa_evolve", maxBodies: 64 });
    expect(tiny.bodyCount).toBe(64);
    expect(() => {
      for (let tick = 0; tick < 2000; tick++) tiny.step();
    }).toThrow(/Capacity exceeded/);

    // Comparator mutation check: altering previously omitted fields MUST be detected!
    const baseSnap = soa.snapshot();
    const mutSnap = soa.snapshot();
    mutSnap.bodies[0].toxinLoad ^= 1;
    expect(compareSnapshotsBitwise(baseSnap, mutSnap)).not.toBeNull();
    const mutSnap2 = soa.snapshot();
    mutSnap2.bodies[0].generation += 1;
    expect(compareSnapshotsBitwise(baseSnap, mutSnap2)).not.toBeNull();
    const mutSnap3 = soa.snapshot();
    mutSnap3.sites[0].col += 1;
    expect(compareSnapshotsBitwise(baseSnap, mutSnap3)).not.toBeNull();

    // High-pop & stasis 1,000-tick parity twins
    const aosHp = aosReference(3702, { highPop: true });
    const soaHp = soaAccelerator(3702, { highPop: true });
    for (let tick = 0; tick < 1000; tick++) { aosHp.step(); soaHp.step(); }
    expect(compareSnapshotsBitwise(aosHp.snapshot(), soaHp.snapshot())).toBeNull();

    const aosSt = aosReference(3702, { stasisAt: 400 });
    const soaSt = soaAccelerator(3702, { stasisAt: 400 });
    for (let tick = 0; tick < 1000; tick++) { aosSt.step(); soaSt.step(); }
    expect(compareSnapshotsBitwise(aosSt.snapshot(), soaSt.snapshot())).toBeNull();
  }, 120_000);
});
