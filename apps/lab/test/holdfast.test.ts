import { describe, expect, it } from "vitest";
import {
  applyBoundedHoldfast,
  holdfast,
  type HoldfastMode,
  type HoldfastMound,
} from "../src/holdfast/model.ts";

describe("Round 21 holdfast site-faithful sessile reef builders", () => {
  it("satisfies bounded holdfast impulse, slip/detachment, zero-strength recovery, and anonymous mound schema", () => {
    // 1. Zero holding strength recovers exact unanchored motion
    const z = applyBoundedHoldfast(14, 3, -6, 10, 0);
    expect(z.vx).toBe(14);
    expect(z.vy).toBe(3);
    expect(z.vz).toBe(-6);
    expect(z.impulseMag).toBe(0);
    expect(z.detached).toBe(true);

    // 2. Within budget cancels horizontal + upward lift velocity exactly
    const h = applyBoundedHoldfast(3, 0, 4, 10, 60);
    expect(h.vx).toBe(0);
    expect(h.vy).toBe(0);
    expect(h.vz).toBe(0);
    expect(h.impulseMag).toBeCloseTo(50, 10);
    expect(h.detached).toBe(false);

    // 3. Mild overload slips without exceeding impulse budget
    const slip = applyBoundedHoldfast(12, 0, 0, 10, 100);
    expect(slip.impulseMag).toBe(100);
    expect(slip.vx).toBeCloseTo(2, 10);
    expect(slip.detached).toBe(false);

    // 4. Severe overload (>1.35 * fHold) slips with bounded impulse and detaches
    const tear = applyBoundedHoldfast(20, 0, 0, 10, 100);
    expect(tear.impulseMag).toBe(100);
    expect(tear.vx).toBeCloseTo(10, 10);
    expect(tear.detached).toBe(true);

    // 4b. Positive upward lift under positive fHold obeys vector impulse bound
    const lift = applyBoundedHoldfast(3, 4, 0, 10, 40);
    const dv = Math.hypot(3 - lift.vx, 4 - lift.vy, 0 - lift.vz);
    expect(10 * dv).toBeLessThanOrEqual(40 + 1e-9);
    expect(lift.vy).toBeGreaterThan(0);

    // 4c. Tiny fHold edge never exceeds budget
    const tiny = applyBoundedHoldfast(1e-14, 0, 0, 1, 1e-20);
    expect(Math.abs(1e-14 - tiny.vx)).toBeLessThanOrEqual(1e-20 + 1e-28);

    // 5. Type/schema check: HoldfastMound contains zero builder or lineage IDs
    const sample: HoldfastMound = { slot: 0, x: 64, z: 64, mass: 12, rPore: 92, erodeAcc: 0, occupants: 1 };
    const keys = Object.keys(sample).sort();
    expect(keys).toEqual(["erodeAcc", "mass", "occupants", "rPore", "slot", "x", "z"]);
  });

  it("dissolves lifeless mounds deterministically to exact zero within finite bound", () => {
    const a = holdfast(2101, { mode: "evolve", lifelessTest: true });
    const b = holdfast(2101, { mode: "evolve", lifelessTest: true });
    const initMatter = a.totalMatter;
    expect(a.moundMassTotal()).toBeGreaterThan(0);
    const maxBound = 256 * 12;
    for (let i = 0; i < maxBound; i++) {
      a.step();
      b.step();
      if (i % 64 === 0) {
        a.check();
        expect(a.matter()).toBe(initMatter);
      }
      if (a.moundMassTotal() === 0) break;
    }
    a.check();
    b.check();
    expect(a.moundMassTotal()).toBe(0);
    expect(b.moundMassTotal()).toBe(0);
    expect(Array.from(a.bedSediment)).toEqual(Array.from(b.bedSediment));
  }, 30_000);

  it("enforces exact matter and gut-cap conservation past the first storm across all 4 arms", () => {
    const modes: HoldfastMode[] = ["evolve", "ghost_reef", "mobile_only", "static_reef"];
    for (const mode of modes) {
      const w = holdfast(2101, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 2650; i++) {
        w.step();
        if (i % 25 === 0 || (i >= 2398 && i <= 2642)) {
          w.check();
          expect(w.matter()).toBe(initMatter);
        }
      }
      w.check();
      expect(w.bodies.length).toBeGreaterThan(10);
      expect(w.stormBedTicks).toBeGreaterThan(0);
      if (mode === "mobile_only") expect(w.anchoredBodyTicks).toBe(0);
      if (mode === "static_reef") expect(w.moundDeposited).toBe(0);
    }
  }, 120_000);
});
