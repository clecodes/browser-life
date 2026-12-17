import { describe, expect, it } from "vitest";
import {
  FOUNDER_GIANT_GENOME,
  bodyDiameter,
  bodyRadius,
  cloneGiantGenome,
  computeProjectedWidth3D,
  giant,
  predatorGape,
  type GiantMode,
} from "../src/giant/model.ts";

describe("Round 28 giant multi-scale gape refuge", () => {
  it("obeys exact cbrt(m) scaling across 1..128 and rigid-rotation-invariant 3D projected width", () => {
    expect(bodyDiameter(128) / bodyDiameter(1)).toBeCloseTo(Math.cbrt(128), 12);
    for (let m = 1; m <= 128; m++) {
      expect(bodyDiameter(m)).toBeCloseTo(88 * Math.cbrt(m), 12);
    }
    const g0 = cloneGiantGenome(FOUNDER_GIANT_GENOME);
    const gHigh = cloneGiantGenome(FOUNDER_GIANT_GENOME);
    gHigh.ax.jaw = 6; gHigh.ax.photo = 0; gHigh.ax.fin = 0;
    expect(predatorGape(64, gHigh)).toBeGreaterThan(predatorGape(64, g0));
    expect(predatorGape(64, g0)).toBeGreaterThan(predatorGape(8, g0));

    // 3-zooid chain along X-axis: broadside (atk along Z) >> end-on (atk along X)
    const a = { id: 1, x: 0, y: 0, z: 0, mass: 8 };
    const b = { id: 2, x: 180, y: 0, z: 0, mass: 8 };
    const c = { id: 3, x: 360, y: 0, z: 0, mass: 8 };
    const wBroadside = computeProjectedWidth3D(a, [b, c], 0, 0, 1);
    const wEndOn = computeProjectedWidth3D(a, [b, c], 1, 0, 0);
    const wVertical = computeProjectedWidth3D(a, [b, c], 0, 1, 0);
    expect(wEndOn).toBeCloseTo(2 * bodyRadius(8), 6);
    expect(wBroadside).toBeGreaterThan(wEndOn * 2.5);
    expect(wVertical).toBeCloseTo(wBroadside, 6);

    // Exact rigid rotation invariance around the attack axis (pi/16 rotation in X-Y plane with attack along Z)
    const phi = Math.PI / 16;
    const bRot = { id: 2, x: 180 * Math.cos(phi), y: 180 * Math.sin(phi), z: 0, mass: 8 };
    const cRot = { id: 3, x: 360 * Math.cos(phi), y: 360 * Math.sin(phi), z: 0, mass: 8 };
    const wRot = computeProjectedWidth3D(a, [bRot, cRot], 0, 0, 1);
    expect(wRot).toBeCloseTo(wBroadside, 10);
  });

  it("preserves newborn stolon links when a later body dies during the same division loop", () => {
    const w = giant(2899, { mode: "evolve", noMutation: true });
    // Index 0 divides with stickProb=15; index 1 starves to death later in the same loop!
    const parent = w.bodies[0];
    const dying = w.bodies[1];
    parent.genome.stickProb = 15;
    parent.genome.divMass = 8;
    const delta = (8 - parent.mass) + (1 - dying.mass);
    let rem = delta;
    for (let i = 2; i < w.bodies.length && rem > 0; i++) {
      const take = Math.min(rem, Math.max(0, w.bodies[i].mass - 1));
      w.bodies[i].mass -= take; rem -= take;
    }
    if (rem < 0) w.nutrient[0] += -rem;
    parent.mass = 8;
    parent.energy = 160;
    dying.mass = 1;
    dying.energy = -50;
    expect(w.matter()).toBe(w.totalMatter);
    w.step();
    w.check();
    expect(w.attachedBirths).toBeGreaterThanOrEqual(1);
    expect(w.links.length).toBeGreaterThanOrEqual(1);
  });

  it("enforces exact matter conservation, gut bounds, and live graph across all 4 arms", () => {
    const modes: GiantMode[] = ["evolve", "gape_free", "solitary_only", "mass_capped"];
    for (const mode of modes) {
      const w = giant(2801, { mode });
      const initMatter = w.totalMatter;
      for (let tick = 0; tick < 600; tick++) {
        w.step();
        w.check();
      }
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
      if (mode === "solitary_only") expect(w.links.length).toBe(0);
      if (mode === "mass_capped") {
        for (const b of w.bodies) {
          expect(b.mass).toBeLessThanOrEqual(24);
          expect(b.genome.divMass).toBeLessThanOrEqual(24);
        }
      }
    }
  });
});
