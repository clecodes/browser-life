import { describe, expect, it } from "vitest";
import { buildBodyGeometry, type MorphGenome } from "../src/morph/geometry.ts";
import { FOUNDER_GENOME, morph, type MorphMode } from "../src/morph/model.ts";

describe("Morph (Round 4 — Morphogenesis & Form-Function Coupling)", () => {
  it("conserves exact integer matter across all 4 control modes", () => {
    const modes: MorphMode[] = [
      "evolve",
      "shape_decoupled",
      "shape_shuffled",
      "shape_neutral",
    ];
    for (const mode of modes) {
      const g = morph(7, { mode });
      const init = g.matter();
      g.check();
      for (let i = 0; i < 600; i++) {
        g.step();
        if (i % 100 === 99) {
          g.check();
          expect(g.matter()).toBe(init);
        }
      }
      g.check();
      expect(g.matter()).toBe(init);
    }
  });

  it("matches evolve and shape_decoupled bit-for-bit when mutation is disabled", () => {
    const a = morph(19, { mode: "evolve", noMutation: true });
    const b = morph(19, { mode: "shape_decoupled", noMutation: true });
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
    }
    a.check();
    b.check();
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.nutrientTotal()).toBe(b.nutrientTotal());
    expect(a.sedimentTotal()).toBe(b.sedimentTotal());
    expect(a.births).toBe(b.births);
    expect(a.deaths).toBe(b.deaths);
    for (let i = 0; i < a.bodies.length; i++) {
      expect(a.bodies[i].x).toBe(b.bodies[i].x);
      expect(a.bodies[i].y).toBe(b.bodies[i].y);
      expect(a.bodies[i].mass).toBe(b.bodies[i].mass);
    }
  });

  it("produces physically distinct integrals for broad fronds vs streamlined chains", () => {
    const frond: MorphGenome = {
      ...FOUNDER_GENOME,
      budN: 4,
      angle: 5,
      aspect: 8,
      axialBias: 0,
      ax: { photo: 4, jaw: 0, gut: 0, fin: 0, vac: 4 },
      lat: { photo: 6, jaw: 0, gut: 0, fin: 0, vac: 2 },
    };
    const swimmer: MorphGenome = {
      ...FOUNDER_GENOME,
      budN: 0,
      angle: 2,
      aspect: 1,
      axialBias: 7,
      ax: { photo: 0, jaw: 3, gut: 1, fin: 4, vac: 0 },
      lat: { photo: 0, jaw: 1, gut: 1, fin: 6, vac: 0 },
    };
    const gf = buildBodyGeometry(frond, 16);
    const gs = buildBodyGeometry(swimmer, 16);

    expect(gf.photoAreaTop).toBeGreaterThan(gs.photoAreaTop * 4);
    expect(gf.frontalDrag).toBeGreaterThan(gs.frontalDrag);
    expect(gs.thrustLever).toBeGreaterThan(gf.thrustLever * 2);
    expect(gf.shapeRatio).toBeGreaterThan(gs.shapeRatio + 1.0);
    expect(gs.axialCount).toBeGreaterThan(gf.axialCount);
  });

  it("replays deterministically for the same seed", () => {
    const a = morph(42, { mode: "evolve" });
    const b = morph(42, { mode: "evolve" });
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
    }
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.births).toBe(b.births);
    expect(a.predationBites).toBe(b.predationBites);
    expect(a.nutrientTotal()).toBe(b.nutrientTotal());
  });

  it("rebuilds shape_shuffled physics geometry at current mass on growth/division", () => {
    const g = morph(101, { mode: "shape_shuffled" });
    for (let i = 0; i < 300; i++) g.step();
    g.check();
    for (const b of g.bodies) {
      expect(b.physGeom.segCount).toBe(b.geom.segCount);
    }
  });
});
