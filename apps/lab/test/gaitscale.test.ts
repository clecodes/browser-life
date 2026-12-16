import { describe, expect, it } from "vitest";
import { buildBodyGeometry } from "../src/morph/geometry.ts";
import {
  ACTUATOR_BUDGET,
  FLOOR_Y,
  FOUNDER_GAITSCALE_GENOME,
  assayGaitscaleCOT,
  cloneGaitscaleGenome,
  gaitscale,
  stepActuatorPhysics,
  type GaitscaleMode,
} from "../src/gaitscale/model.ts";
import { dragCoeffsForMode, solveReynoldsDrag } from "../src/reynolds/model.ts";

describe("Round 30 gaitscale Reynolds-coupled 4-actuator locomotion", () => {
  it("enforces equal-density 165-allocation invariance, exact midpoint work, drag dissipation identity, and unilateral traction", () => {
    // 1. Exhaust all 165 integer allocations c+f+j+l=8 => identical geometry/density/inertia
    let allocCount = 0;
    const baseGeom = buildBodyGeometry(FOUNDER_GAITSCALE_GENOME, 12);
    for (let c = 0; c <= ACTUATOR_BUDGET; c++) {
      for (let f = 0; f <= ACTUATOR_BUDGET - c; f++) {
        for (let j = 0; j <= ACTUATOR_BUDGET - c - f; j++) {
          const l = ACTUATOR_BUDGET - c - f - j;
          allocCount++;
          const g = cloneGaitscaleGenome(FOUNDER_GAITSCALE_GENOME);
          g.act = { cilia: c, fin: f, jet: j, leg: l };
          const gm = buildBodyGeometry(g, 12);
          expect(gm.netDensity).toBe(baseGeom.netDensity);
          expect(gm.rotInertia).toBe(baseGeom.rotInertia);
        }
      }
    }
    expect(allocCount).toBe(165);

    // 2. Exact from-rest midpoint work J^2 / (2m) / 14000 & shorter jet duty increases slip loss
    const outRest = stepActuatorPhysics({
      x: 1000, y: 1200, z: 1000, vx: 0, vy: 0, vz: 0, uCell: 0, vCell: 0, wCell: 0,
      ax: 1, ay: 0, az: 0, mass: 12, mEff: 12, geom: baseGeom,
      act: { cilia: 0, fin: 8, jet: 0, leg: 0 }, duty: 4, cycleTick: 0,
      throttle: 1, prevRelSpeed: 8, fBuoy: 0, organDrag: 1, scaleFlat: false,
    });
    expect(outRest.waterWork).toBeCloseTo((outRest.strokeForce * outRest.strokeForce) / (2 * 12) / 14000, 12);
    expect(outRest.normalLoad).toBe(0);
    expect(outRest.tractionForce).toBe(0);

    const jetDuty1 = stepActuatorPhysics({
      x: 1000, y: 1200, z: 1000, vx: 0, vy: 0, vz: 0, uCell: 0, vCell: 0, wCell: 0,
      ax: 1, ay: 0, az: 0, mass: 64, mEff: 64, geom: buildBodyGeometry(FOUNDER_GAITSCALE_GENOME, 64),
      act: { cilia: 0, fin: 0, jet: 8, leg: 0 }, duty: 1, cycleTick: 0,
      throttle: 1, prevRelSpeed: 10, fBuoy: 0, organDrag: 1, scaleFlat: false,
    });
    const jetDuty2 = stepActuatorPhysics({
      x: 1000, y: 1200, z: 1000, vx: 0, vy: 0, vz: 0, uCell: 0, vCell: 0, wCell: 0,
      ax: 1, ay: 0, az: 0, mass: 64, mEff: 64, geom: buildBodyGeometry(FOUNDER_GAITSCALE_GENOME, 64),
      act: { cilia: 0, fin: 0, jet: 8, leg: 0 }, duty: 2, cycleTick: 0,
      throttle: 1, prevRelSpeed: 10, fBuoy: 0, organDrag: 1, scaleFlat: false,
    });
    expect(jetDuty1.slipLoss).toBeGreaterThan(2 * jetDuty2.slipLoss);

    // 3. Unilateral contact: positive traction on bed under downward buoyancy, zero when buoyant lift-off
    const onBed = stepActuatorPhysics({
      x: 1000, y: FLOOR_Y, z: 1000, vx: 0, vy: 0, vz: 0, uCell: 0, vCell: 0, wCell: 0,
      ax: 1, ay: 0, az: 0, mass: 32, mEff: 32, geom: buildBodyGeometry(FOUNDER_GAITSCALE_GENOME, 32),
      act: { cilia: 0, fin: 0, jet: 0, leg: 8 }, duty: 4, cycleTick: 0,
      throttle: 1, prevRelSpeed: 4, fBuoy: -40, organDrag: 1, scaleFlat: false,
    });
    expect(onBed.normalLoad).toBeGreaterThan(0);
    expect(onBed.tractionForce).toBeGreaterThan(0);
    expect(onBed.slipLoss).toBe(0);

    const liftOff = stepActuatorPhysics({
      x: 1000, y: FLOOR_Y, z: 1000, vx: 0, vy: 0, vz: 0, uCell: 0, vCell: 0, wCell: 0,
      ax: 1, ay: 0, az: 0, mass: 32, mEff: 32, geom: buildBodyGeometry(FOUNDER_GAITSCALE_GENOME, 32),
      act: { cilia: 0, fin: 0, jet: 0, leg: 8 }, duty: 4, cycleTick: 0,
      throttle: 1, prevRelSpeed: 4, fBuoy: +40, organDrag: 1, scaleFlat: false,
    });
    expect(liftOff.normalLoad).toBe(0);
    expect(liftOff.tractionForce).toBe(0);

    // 4. Backward-Euler exact energy dissipation identity K0 - K1 = dt*w1.D(w1) + (m/2)|w0-w1|^2
    const c = dragCoeffsForMode("evolve", 24, baseGeom.frontalDrag, baseGeom.lateralDrag, 1.5);
    const w0x = 12, w0y = -7, w0z = 5;
    const [w1x, w1y, w1z] = solveReynoldsDrag(w0x, w0y, w0z, 0.8, 0.6, 0, c.ap, c.at, c.bp, c.bt, 24, 1);
    const k0 = 0.5 * 24 * (w0x * w0x + w0y * w0y + w0z * w0z);
    const k1 = 0.5 * 24 * (w1x * w1x + w1y * w1y + w1z * w1z);
    const s1 = Math.hypot(w1x, w1y, w1z);
    const wp1 = w1x * 0.8 + w1y * 0.6;
    const tx1 = w1x - wp1 * 0.8, ty1 = w1y - wp1 * 0.6, tz1 = w1z;
    const wt1Sq = tx1 * tx1 + ty1 * ty1 + tz1 * tz1;
    const w1DotD = (c.ap + c.bp * s1) * wp1 * wp1 + (c.at + c.bt * s1) * wt1Sq;
    const numDiss = 0.5 * 24 * ((w0x - w1x) ** 2 + (w0y - w1y) ** 2 + (w0z - w1z) ** 2);
    expect(Math.abs((k0 - k1) - (w1DotD + numDiss))).toBeLessThan(1e-10 * Math.max(1, k0));

    // 5. Static COT assay verifies cilia wins low-Re water, leg produces zero thrust in water (COT=Infinity), and finite COT on bed
    const cot = assayGaitscaleCOT();
    expect(cot.find((r) => r.habitat === "water" && r.mass === 1)!.best).toBe("cilia");
    expect(cot.find((r) => r.habitat === "water" && r.mass === 128)!.cot.leg).toBe(Infinity);
    expect(Number.isFinite(cot.find((r) => r.habitat === "bed" && r.mass === 128)!.cot.leg)).toBe(true);
  });

  it("enforces exact matter conservation, gut bounds, and single_actuator freeze across all 4 arms", () => {
    const modes: GaitscaleMode[] = ["evolve", "scale_flat_actuators", "mass_capped", "single_actuator"];
    for (const mode of modes) {
      const w = gaitscale(3001, { mode });
      const initMatter = w.totalMatter;
      for (let tick = 0; tick < 600; tick++) {
        w.step();
        w.check();
      }
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
      if (mode === "single_actuator") {
        for (const b of w.bodies) {
          expect(b.genome.act).toEqual({ cilia: 0, fin: 8, jet: 0, leg: 0 });
        }
      }
    }
  });
});
