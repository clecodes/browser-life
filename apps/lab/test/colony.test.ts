import { describe, expect, it } from "vitest";
import { colony, type ColonyMode } from "../src/colony/model.ts";

describe("Colony (Round 9 — Major Evolutionary Transitions)", () => {
  it("conserves exact integer matter across all 4 control modes", () => {
    const modes: ColonyMode[] = ["evolve", "adhesion_off", "sharing_off", "diff_off"];
    for (const mode of modes) {
      const g = colony(601, { mode });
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

  it("enforces zero links in adhesion_off and zero transfers in sharing_off", () => {
    const aOff = colony(602, { mode: "adhesion_off" });
    const sOff = colony(602, { mode: "sharing_off" });
    for (let i = 0; i < 600; i++) {
      aOff.step();
      sOff.step();
    }
    expect(aOff.links.length).toBe(0);
    expect(sOff.energySharedTotal).toBe(0);
    expect(sOff.matterSharedTotal).toBe(0);
  });

  it("replays deterministically for the same seed", () => {
    const a = colony(603, { mode: "evolve" });
    const b = colony(603, { mode: "evolve" });
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
    }
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.links.length).toBe(b.links.length);
    expect(a.energySharedTotal).toBe(b.energySharedTotal);
  });
});
