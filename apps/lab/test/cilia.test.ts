import { describe, expect, it } from "vitest";
import { N, X, Z } from "../src/tidepool/water.ts";
import {
  C_PUMP,
  SUCTION_THRESHOLD,
  applySingleWithdrawalNutrientDraw,
  cilia,
  computeSuctionExcess,
  type CiliaMode,
} from "../src/cilia/model.ts";

describe("Round 27 cilia cooperative filter-pumping", () => {
  it("cancels opposite pumps, superposes aligned pumps past dead-zone, and enforces single withdrawal", () => {
    const sU = new Float64Array(N), sV = new Float64Array(N), sW = new Float64Array(N);
    const exU = new Float64Array(N), exV = new Float64Array(N), exW = new Float64Array(N);

    // Opposite pumps cancel strictly to 0
    sU[10] = 96; sU[10] += -96;
    // Sub-threshold single pump stays 0
    sU[11] = 64;
    // Two aligned pumps exceed SUCTION_THRESHOLD = 80
    sU[12] = 64 + 64;
    const active = computeSuctionExcess(sU, sV, sW, exU, exV, exW, SUCTION_THRESHOLD);
    expect(active).toBe(1);
    expect(exU[10]).toBe(0);
    expect(exU[11]).toBe(0);
    expect(exU[12]).toBeCloseTo(128 - SUCTION_THRESHOLD, 12);

    // Single-withdrawal contention: 3 neighbors pull from a single cell holding exactly 1 quantum
    const nut = new Int32Array(N);
    const srcX = 5, srcY = 2, srcZ = 2;
    const srcIdx = srcX + X * (srcZ + Z * srcY);
    nut[srcIdx] = 1;

    exU.fill(0); exV.fill(0); exW.fill(0);
    // Neighbor +x pulls from -x (src) via positive exU
    exU[(srcX + 1) + X * (srcZ + Z * srcY)] = 600;
    // Neighbor -x pulls from +x (src) via negative exU
    exU[(srcX - 1) + X * (srcZ + Z * srcY)] = -600;
    // Neighbor +y pulls from -y (src) via positive exV
    exV[srcX + X * (srcZ + Z * (srcY + 1))] = 600;

    const moved = applySingleWithdrawalNutrientDraw(nut, exU, exV, exW, 42, 7);
    expect(moved).toBeLessThanOrEqual(1);
    let sum = 0;
    for (let i = 0; i < N; i++) {
      expect(nut[i]).toBeGreaterThanOrEqual(0);
      sum += nut[i];
    }
    expect(sum).toBe(1);
    expect(nut[srcIdx]).toBe(1 - moved);
  });

  it("denies unaffordable beats and enforces exact conservation, gut bounds, and live graph across all 4 arms", () => {
    const w0 = cilia(2799, { mode: "evolve", noMutation: true });
    // Force body 0 to have cilia=5 but energy below cost => denied beat!
    w0.bodies[0].genome.cilia = 5;
    w0.bodies[0].energy = C_PUMP * 2;
    w0.step();
    expect(w0.pumpBeatsDenied).toBeGreaterThanOrEqual(1);
    expect(w0.bodies[0].pumpedThisTick).toBe(false);
    w0.check();

    const modes: CiliaMode[] = ["evolve", "suction_off", "solitary_only", "unaligned_cancel"];
    for (const mode of modes) {
      const w = cilia(2701, { mode });
      const initMatter = w.totalMatter;
      for (let tick = 0; tick < 600; tick++) {
        w.step();
        w.check();
      }
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
      if (mode === "solitary_only") expect(w.links.length).toBe(0);
      if (mode === "suction_off") {
        expect(w.nutrientDrawnTotal).toBe(0);
        expect(w.motesDisplacedTotal).toBe(0);
      }
    }
  });

  it("exercises attached colonial births, sharing, context transitions, and equal-power superposition", () => {
    const w = cilia(2755, { mode: "evolve", noMutation: true });
    for (const b of w.bodies) {
      b.genome.stickProb = 15;
      b.genome.cilia = 4;
      b.energy = 140;
    }
    let sawAttached = false;
    let sawTip = false;
    for (let tick = 0; tick < 800; tick++) {
      w.step();
      w.check();
      if (w.links.length > 0) sawAttached = true;
      if (w.bodies.some((b) => b.context === "tip")) sawTip = true;
    }
    expect(sawAttached).toBe(true);
    expect(sawTip).toBe(true);
    expect(w.attachedBirths).toBeGreaterThan(0);

    // Equal-total-power comparison: two separated cilia=4 bodies (64 each < T=80 => 0 excess) vs co-located aligned pair (128 > 80 => 48 excess)
    const sU = new Float64Array(N), sV = new Float64Array(N), sW = new Float64Array(N);
    const exU = new Float64Array(N), exV = new Float64Array(N), exW = new Float64Array(N);
    sU[1] = 64; sU[2] = 64; // separated solitaries, same total cilia power = 8
    expect(computeSuctionExcess(sU, sV, sW, exU, exV, exW, SUCTION_THRESHOLD)).toBe(0);
    sU.fill(0); sU[1] = 128; // co-located aligned pair, identical total cilia power = 8
    expect(computeSuctionExcess(sU, sV, sW, exU, exV, exW, SUCTION_THRESHOLD)).toBe(1);
    expect(exU[1]).toBeCloseTo(48, 12);
  });
});
