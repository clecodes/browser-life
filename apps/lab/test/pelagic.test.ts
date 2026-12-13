import { describe, expect, it } from "vitest";
import { DAY, pelagic, componentKey } from "../src/pelagic/model";

describe("Round 10 pelagic unified emergent ecology", () => {
  it(
    "conserves exact integer matter across all 3 modes including storms, reefs, seeds, stolons & variable clutches",
    () => {
      for (const mode of ["evolve", "steady_forcing", "stasis"] as const) {
        const g = pelagic(701, { mode });
        const initial = g.totalMatter;
        expect(g.matter()).toBe(initial);
        for (let i = 0; i < 2400; i++) {
          g.step();
          if (i % 100 === 0) g.check();
        }
        g.check();
        expect(g.matter()).toBe(initial);
        expect(g.bodies.length).toBeGreaterThan(10);
        expect(g.births).toBeGreaterThan(0);
      }
    },
    120_000,
  );

  it("mutates realized-pedigree shadow genomes independently and perturbing shadows leaves physics identical", () => {
    const a = pelagic(702, { mode: "evolve" });
    const b = pelagic(702, { mode: "evolve" });
    // Perturb every founder shadow genome in b — must have ZERO effect on physical trajectory!
    for (const body of b.bodies) {
      body.shadow.secrete = 5;
      body.shadow.stickProb = 15;
      body.shadow.budN = 4;
      body.shadow.ax = { photo: 8, jaw: 0, gut: 0, fin: 0, vac: 0 };
      body.shadow.w[0] = 15;
    }
    for (let i = 0; i < 2400; i++) {
      a.step();
      b.step();
    }
    a.check();
    b.check();
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.births).toBe(b.births);
    expect(a.reefTotal()).toBe(b.reefTotal());
    expect(a.predationBites).toBe(b.predationBites);
    let diffsFromLive = 0;
    for (let i = 0; i < a.bodies.length; i++) {
      expect(a.bodies[i].x).toBe(b.bodies[i].x);
      expect(a.bodies[i].y).toBe(b.bodies[i].y);
      expect(a.bodies[i].z).toBe(b.bodies[i].z);
      expect(a.bodies[i].mass).toBe(b.bodies[i].mass);
      expect(a.bodies[i].genome).toEqual(b.bodies[i].genome);
      if (componentKey(a.bodies[i].genome) !== componentKey(a.bodies[i].shadow)) diffsFromLive++;
    }
    expect(diffsFromLive).toBeGreaterThan(0);
  });

  it(
    "freezes mutation cleanly at Day 15 in stasis mode",
    () => {
      const g = pelagic(703, { mode: "stasis" });
      for (let i = 0; i < 15 * DAY; i++) g.step();
      const keysAtDay15 = new Set(g.bodies.map((b) => JSON.stringify(b.genome)));
      const shadowAtDay15 = new Set(g.bodies.map((b) => JSON.stringify(b.shadow)));
      for (let i = 0; i < 1200; i++) g.step();
      g.check();
      for (const b of g.bodies) {
        expect(keysAtDay15.has(JSON.stringify(b.genome))).toBe(true);
        expect(shadowAtDay15.has(JSON.stringify(b.shadow))).toBe(true);
      }
    },
    120_000,
  );

  it("replays identically across body coordinates, masses & genomes and supports common-garden founder injection", () => {
    const a = pelagic(704, { mode: "evolve" });
    const b = pelagic(704, { mode: "evolve" });
    for (let i = 0; i < 1600; i++) {
      a.step();
      b.step();
    }
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.births).toBe(b.births);
    expect(a.reefTotal()).toBe(b.reefTotal());
    expect(a.links.length).toBe(b.links.length);
    for (let i = 0; i < a.bodies.length; i++) {
      expect(a.bodies[i].x).toBe(b.bodies[i].x);
      expect(a.bodies[i].y).toBe(b.bodies[i].y);
      expect(a.bodies[i].z).toBe(b.bodies[i].z);
      expect(a.bodies[i].mass).toBe(b.bodies[i].mass);
      expect(a.bodies[i].genome).toEqual(b.bodies[i].genome);
    }

    const founders = a.bodies.slice(0, 20).map((x, idx) => ({
      genome: x.genome,
      cohortTag: idx < 10 ? 1 : 2,
    }));
    const cg = pelagic(9704, { mode: "evolve", noMutation: true, initialFounders: founders });
    for (let i = 0; i < 1200; i++) cg.step();
    cg.check();
    expect(cg.bodies.length).toBeGreaterThan(0);
  });
});
