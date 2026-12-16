import { describe, expect, it } from "vitest";
import { burrow } from "../src/burrow/model";

describe("Round 13 burrow private-goods micro-shelters", () => {
  it("dissolves calcified burrows deterministically to exact zero in a lifeless tank while conserving matter", () => {
    const g = burrow(1301, { mode: "evolve", lifelessTest: true });
    const initMatter = g.totalMatter;
    expect(g.bodies.length).toBe(0);
    expect(g.sites.length).toBe(0);
    expect(g.burrowMassTotal()).toBeGreaterThan(200);
    for (let tk = 0; tk < 3600; tk++) {
      g.step();
      if (tk % 200 === 0) g.check();
    }
    g.check();
    expect(g.burrowMassTotal()).toBe(0);
    expect(g.matter()).toBe(initMatter);
  });

  it("conserves exact integer matter across all 4 modes and enforces ghost inertness", () => {
    for (const mode of ["evolve", "ghost_reef", "static_reef", "calm_world"] as const) {
      const g = burrow(1301, { mode });
      const init = g.totalMatter;
      expect(g.matter()).toBe(init);
      const ticks = mode === "static_reef" ? 2650 : 1400;
      for (let tk = 0; tk < ticks; tk++) {
        g.step();
        if (tk % 200 === 0) g.check();
      }
      g.check();
      expect(g.matter()).toBe(init);
      expect(g.bodies.length).toBeGreaterThan(10);
      if (mode === "static_reef") {
        expect(g.stormAnchorFrac).toBeGreaterThan(0);
      }
      if (mode === "ghost_reef") {
        expect(g.blockedAttacks).toBe(0);
        expect(g.tuckedFrac).toBe(0);
        expect(g.stormAnchorFrac).toBe(0);
      }
    }
  }, 90_000);
});
