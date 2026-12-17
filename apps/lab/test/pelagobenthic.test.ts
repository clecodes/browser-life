import { describe, expect, it } from "vitest";
import {
  MESA_Y,
  STORM_PERIOD,
  apportionSurfacePhotons,
  countSunlitSubstrateComponents,
  pelagobenthic,
  resolveMesaCollision,
  type PelagoMode,
} from "../src/pelagobenthic/model.ts";

describe("Round 29 pelagobenthic reef mesas & biphasic metamorphosis", () => {
  it("enforces 3 disconnected sunlit mesas, exact per-tick photon parity, and swept mesa wall collision", () => {
    expect(countSunlitSubstrateComponents("evolve")).toBe(3);
    expect(countSunlitSubstrateComponents("no_metamorphosis")).toBe(3);
    expect(countSunlitSubstrateComponents("free_remodel")).toBe(3);
    expect(countSunlitSubstrateComponents("continuous_reef")).toBe(1);

    // Exact photon parity across all 4 arms
    for (const sunBase of [0, 37, 180, 391]) {
      const pEv = apportionSurfacePhotons(sunBase, "evolve", 17);
      const pCont = apportionSurfacePhotons(sunBase, "continuous_reef", 17);
      const sumEv = pEv.reduce((a, b) => a + b, 0);
      const sumCont = pCont.reduce((a, b) => a + b, 0);
      expect(sumEv).toBe(sumCont);
      // Trench column x=3 must have strictly 0 photons in evolve
      expect(pEv[3]).toBe(0);
    }

    // Swept collision blocks horizontal tunneling into mesa 1 ([2560, 4096)) from trench (y0 < MESA_Y)
    const hit = resolveMesaCollision(2540, 200, 2600, 200, 60, 0, 0, "evolve");
    expect(hit.x).toBeLessThan(2560);
    expect(hit.y).toBeLessThan(MESA_Y);
  });

  it("enforces exact matter conservation across storms, irreversible remodeling, gut bounds, and photon parity across all 4 arms", () => {
    const modes: PelagoMode[] = ["evolve", "no_metamorphosis", "continuous_reef", "free_remodel"];
    const photonTotals: number[] = [];
    for (const mode of modes) {
      const w = pelagobenthic(2901, { mode });
      const initMatter = w.totalMatter;
      const stageSeen = new Map<number, string>();
      for (let tick = 1; tick <= STORM_PERIOD + 40; tick++) {
        w.step();
        if (tick % 20 === 0 || (tick >= STORM_PERIOD - 2 && tick <= STORM_PERIOD + 10)) w.check();
        for (const b of w.bodies) {
          const prev = stageSeen.get(b.id);
          if (prev === "adult") expect(b.stage).toBe("adult"); // zero rollback!
          if (prev === "remodeling") expect(b.stage === "remodeling" || b.stage === "adult").toBe(true);
          stageSeen.set(b.id, b.stage);
        }
      }
      expect(w.matter()).toBe(initMatter);
      expect(w.storms.length).toBe(1);
      expect(w.bodies.length).toBeGreaterThan(0);
      photonTotals.push(w.totalIncidentPhotons);
    }
    expect(photonTotals[0]).toBe(photonTotals[1]);
    expect(photonTotals[0]).toBe(photonTotals[2]);
    expect(photonTotals[0]).toBe(photonTotals[3]);
  }, 120_000);
});
