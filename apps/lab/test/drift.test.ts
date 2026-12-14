import { describe, expect, it } from "vitest";
import {
  drift,
  assaySyntheticWake,
  cloneDriftGenome,
  FOUNDER_DRIFT_GENOME,
  H,
  L,
  W,
} from "../src/drift/model";

describe("Round 12 drift energy-closed wake puffs & lateral line", () => {
  it("excludes self-wake identically for an isolated swimmer", () => {
    const g = drift(1201, {
      mode: "evolve",
      noMutation: true,
      propulsionOff: true,
      stillWater: true,
      customBodies: [{ x: W * 0.5, y: H * 0.5, z: L * 0.5, vx: 18, vy: 0, vz: 0, yaw: 0 }],
    });
    for (let tk = 0; tk < 60; tk++) {
      g.step();
      const b = g.bodies[0];
      const selfWake = g.sampleWake(b.x, b.y, b.z, b.id);
      expect(selfWake.ux).toBe(0);
      expect(selfWake.uy).toBe(0);
      expect(selfWake.uz).toBe(0);
    }
    expect(g.puffs.length).toBeGreaterThan(0);
  });

  it("never increases combined body+puff kinetic energy in propulsion-off still water (two-swimmer loop test)", () => {
    const g = drift(1202, {
      mode: "evolve",
      noMutation: true,
      propulsionOff: true,
      stillWater: true,
      customBodies: [
        { x: W * 0.45, y: H * 0.5, z: L * 0.5, vx: 22, vy: 0, vz: 0, yaw: 0 },
        { x: W * 0.45 - 90, y: H * 0.5, z: L * 0.5 + 15, vx: 16, vy: 0, vz: 0, yaw: 0 },
      ],
    });
    let prevKE = g.totalKineticEnergy();
    expect(prevKE).toBeGreaterThan(1000);
    for (let tk = 0; tk < 200; tk++) {
      g.step();
      const ke = g.totalKineticEnergy();
      expect(ke).toBeLessThanOrEqual(prevKE + 1e-6);
      prevKE = ke;
    }
    expect(prevKE).toBeLessThan(500);
  });

  it("never increases combined KE under Sol 6.1's 400-colocated-body + 1 high-energy external puff stress test", () => {
    const crowded = Array.from({ length: 400 }, () => ({
      x: W * 0.5, y: H * 0.5, z: L * 0.5, vx: -2, vy: 0, vz: 0, yaw: 0,
    }));
    const g = drift(1203, {
      mode: "evolve",
      noMutation: true,
      propulsionOff: true,
      stillWater: true,
      customBodies: crowded,
    });
    g.puffs.push({ x: W * 0.5, y: H * 0.5, z: L * 0.5, vx: 16, vy: 0, vz: 0, mass: 4, ownerId: -999, age: 0 });
    let prevKE = g.totalKineticEnergy();
    for (let tk = 0; tk < 12; tk++) {
      g.step();
      const ke = g.totalKineticEnergy();
      expect(ke).toBeLessThanOrEqual(prevKE + 1e-6);
      prevKE = ke;
    }
  });

  it("conserves exact integer matter across all 4 modes and validates synthetic passing-wake assay sign", () => {
    for (const mode of ["evolve", "social_sensors_off", "drafting_off", "no_wakes"] as const) {
      const g = drift(1201, { mode });
      const init = g.totalMatter;
      expect(g.matter()).toBe(init);
      for (let tk = 0; tk < 1400; tk++) {
        g.step();
        if (tk % 200 === 0) g.check();
      }
      g.check();
      expect(g.matter()).toBe(init);
      expect(g.bodies.length).toBeGreaterThan(10);
    }

    const seeker = cloneDriftGenome(FOUNDER_DRIFT_GENOME);
    seeker.lineLen = 3;
    seeker.w[14] = 12; // positive wakeLR -> turn toward passing wake
    const normal = assaySyntheticWake(seeker, false, false, false, 77);
    const crossed = assaySyntheticWake(seeker, true, false, false, 77);
    const sham = assaySyntheticWake(seeker, false, false, true, 77);
    expect(normal.turnIdx).toBeGreaterThan(0.15);
    expect(crossed.turnIdx).toBeLessThan(-0.15);
    expect(Math.abs(sham.turnIdx)).toBeLessThan(0.15);
  }, 90_000);
});
