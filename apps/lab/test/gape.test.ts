import { describe, expect, it } from "vitest";
import { gape } from "../src/gape/model";

describe("Round 14 gape-limited colonial size-refuge", () => {
  it("enforces exact matter conservation, live endpoints, degree<=3, and fresh union-find component match every tick", () => {
    for (const mode of ["evolve", "gape_off", "adhesion_off", "predation_off"] as const) {
      const g = gape(1401, { mode });
      const init = g.totalMatter;
      expect(g.matter()).toBe(init);
      for (let tk = 0; tk < 1400; tk++) {
        g.step();
        if (tk % 25 === 0) g.check();
      }
      g.check();
      expect(g.matter()).toBe(init);
      expect(g.bodies.length).toBeGreaterThan(10);
      if (mode === "adhesion_off") expect(g.links.length).toBe(0);
      if (mode === "predation_off") expect(g.predationBites).toBe(0);
    }
  }, 90_000);
});
