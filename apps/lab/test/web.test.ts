import { describe, expect, it } from "vitest";
import { FOUNDER_GENOME, evalWebPolicy, web, type WebMode } from "../src/web/model.ts";

describe("Web (Round 7 — Emergent Ecological Relationships)", () => {
  it("conserves exact integer matter across all 4 control modes", () => {
    const modes: WebMode[] = ["evolve", "social_sensors_off", "exchange_off", "predation_off"];
    for (const mode of modes) {
      const g = web(401, { mode });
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

  it("blocks living-tissue bites in predation_off and zeros social cues in social_sensors_off", () => {
    const pOff = web(402, { mode: "predation_off" });
    for (let i = 0; i < 500; i++) pOff.step();
    expect(pOff.predationBites).toBe(0);

    const w = [...FOUNDER_GENOME.w];
    w[1] = 10;
    w[2] = 10;
    const on = evalWebPolicy(
      w,
      { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightGrad: 0, wakeLR: 0.8, wakeAlign: 0.8, wakeMag: 0.8, energyNorm: 0, gutNorm: 0 },
      "evolve",
    );
    const off = evalWebPolicy(
      w,
      { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightGrad: 0, wakeLR: 0.8, wakeAlign: 0.8, wakeMag: 0.8, energyNorm: 0, gutNorm: 0 },
      "social_sensors_off",
    );
    expect(Math.abs(on.yawCmd)).toBeGreaterThan(0.5);
    expect(off.yawCmd).toBe(0);
  });

  it("replays deterministically for the same seed", () => {
    const a = web(403, { mode: "evolve" });
    const b = web(403, { mode: "evolve" });
    for (let i = 0; i < 350; i++) {
      a.step();
      b.step();
    }
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.exudateShared).toBe(b.exudateShared);
    expect(a.predationBites).toBe(b.predationBites);
  });
});
