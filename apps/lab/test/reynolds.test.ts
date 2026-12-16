import { describe, expect, it } from "vitest";
import { buildBodyGeometry } from "../src/morph/geometry.ts";
import {
  FOUNDER_REYNOLDS_GENOME,
  M0_REF,
  S0_REF,
  dragCoeffsForMode,
  reynolds,
  solveReynoldsDrag,
  type ReynoldsMode,
} from "../src/reynolds/model.ts";

describe("Round 26 reynolds multi-scale Stokes-to-inertial hydrodynamics", () => {
  it("solves backward-Euler Stokes+quadratic drag to <= 1e-12 residual with monotonic KE and exact control calibration", () => {
    // 1. Reference force calibration at (m0 = 12, s0 = 8) matches to < 1e-12 relative error
    const geom12 = buildBodyGeometry(FOUNDER_REYNOLDS_GENOME, M0_REF);
    const cEv = dragCoeffsForMode("evolve", M0_REF, geom12.frontalDrag, geom12.lateralDrag, 1.0);
    const cQuad = dragCoeffsForMode("pure_quadratic", M0_REF, geom12.frontalDrag, geom12.lateralDrag, 1.0);
    const cStk = dragCoeffsForMode("pure_stokes", M0_REF, geom12.frontalDrag, geom12.lateralDrag, 1.0);
    const fEvP = cEv.ap * S0_REF + cEv.bp * S0_REF * S0_REF;
    const fQdP = cQuad.ap * S0_REF + cQuad.bp * S0_REF * S0_REF;
    const fStP = cStk.ap * S0_REF + cStk.bp * S0_REF * S0_REF;
    expect(Math.abs(fQdP - fEvP) / fEvP).toBeLessThan(1e-12);
    expect(Math.abs(fStP - fEvP) / fEvP).toBeLessThan(1e-12);

    // 2. Sweep masses 1..128, speeds, orientations, coefficient-zero limits, and timesteps
    const speeds = [0, 1e-6, 0.5, 8, 50, 500];
    const dts = [0.01, 1, 20];
    for (const m of [1, 2, 4, 12, 32, 64, 128]) {
      const gm = buildBodyGeometry(FOUNDER_REYNOLDS_GENOME, m);
      for (const mode of ["evolve", "pure_quadratic", "pure_stokes"] as ReynoldsMode[]) {
        const { ap, at, bp, bt } = dragCoeffsForMode(mode, m, gm.frontalDrag, gm.lateralDrag, 1.5);
        for (const sp of speeds) {
          for (const dt of dts) {
            const wx0 = sp * 0.6, wy0 = -sp * 0.5, wz0 = sp * 0.6245;
            const ax = 0.70710678, ay = 0.5, az = 0.5;
            const [wx1, wy1, wz1] = solveReynoldsDrag(wx0, wy0, wz0, ax, ay, az, ap, at, bp, bt, m, dt);
            const k0 = 0.5 * m * (wx0 * wx0 + wy0 * wy0 + wz0 * wz0);
            const k1 = 0.5 * m * (wx1 * wx1 + wy1 * wy1 + wz1 * wz1);
            expect(k1).toBeLessThanOrEqual(k0 + 1e-12 * Math.max(1, k0));

            // Check exact backward-Euler equation residual: w1 + (dt/m)*(D1 + |w1|*D2)*w1 - w0
            const s1 = Math.hypot(wx1, wy1, wz1);
            const aNorm = Math.hypot(ax, ay, az);
            const ux = ax / aNorm, uy = ay / aNorm, uz = az / aNorm;
            const wp1 = wx1 * ux + wy1 * uy + wz1 * uz;
            const tx1 = wx1 - wp1 * ux, ty1 = wy1 - wp1 * uy, tz1 = wz1 - wp1 * uz;
            const fp = (dt / m) * (ap + bp * s1) * wp1;
            const ftScale = (dt / m) * (at + bt * s1);
            const rx = wx1 + fp * ux + ftScale * tx1 - wx0;
            const ry = wy1 + fp * uy + ftScale * ty1 - wy0;
            const rz = wz1 + fp * uz + ftScale * tz1 - wz0;
            const res = Math.hypot(rx, ry, rz) / Math.max(1, Math.hypot(wx0, wy0, wz0));
            expect(res).toBeLessThanOrEqual(1e-12);
          }
        }
      }
    }
  });

  it("enforces exact integer matter conservation, gut bounds, and mass ceiling across all 4 arms", () => {
    const modes: ReynoldsMode[] = ["evolve", "pure_quadratic", "pure_stokes", "mass_capped"];
    for (const mode of modes) {
      const w = reynolds(2601, { mode });
      const initMatter = w.totalMatter;
      for (let tick = 0; tick < 600; tick++) {
        w.step();
        w.check();
      }
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
      if (mode === "mass_capped") {
        for (const b of w.bodies) {
          expect(b.mass).toBeLessThanOrEqual(24);
          expect(b.genome.divMass).toBeLessThanOrEqual(24);
        }
      }
    }
  });
});
