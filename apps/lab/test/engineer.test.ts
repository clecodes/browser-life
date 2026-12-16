import { describe, expect, it } from "vitest";
import { engineer, type EngineerMode } from "../src/engineer/model.ts";

describe("Engineer (Round 8 — Ecosystem Engineering & Habitat Construction)", () => {
  it("conserves exact integer matter (including reefMass and seedMotes) across all 4 modes", () => {
    const modes: EngineerMode[] = ["evolve", "ghost", "shuffle", "static_flora"];
    for (const mode of modes) {
      const g = engineer(501, { mode });
      const init = g.matter();
      g.check();
      for (let i = 0; i < 600; i++) {
        g.step();
        if (i % 150 === 149) {
          g.check();
          expect(g.matter()).toBe(init);
        }
      }
      g.check();
      expect(g.matter()).toBe(init);
    }
  });

  it("recovers 100% of reefMass abiotically in a lifeless calcified tank", () => {
    const g = engineer(502, { mode: "evolve", emptyLife: true });
    const initMatter = g.matter();
    expect(g.reefTotal()).toBeGreaterThan(400);
    for (let i = 0; i < 4500; i++) g.step();
    g.check();
    expect(g.matter()).toBe(initMatter);
    expect(g.reefTotal()).toBe(0);
    expect(g.reefEroded).toBeGreaterThan(400);
  });

  it("replays deterministically for the same seed", () => {
    const a = engineer(503, { mode: "evolve" });
    const b = engineer(503, { mode: "evolve" });
    for (let i = 0; i < 350; i++) {
      a.step();
      b.step();
    }
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.reefTotal()).toBe(b.reefTotal());
    expect(a.sites.length).toBe(b.sites.length);
  });
});
