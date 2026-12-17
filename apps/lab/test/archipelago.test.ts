import { describe, expect, it } from "vitest";
import { archipelago, type ArchipelagoMode } from "../src/archipelago/model.ts";

describe("Round 39 archipelago global conservation, photon parity & label-free migration", () => {
  it("enforces exact 3-basin matter conservation, exact cumulative photon parity, unique IDs, and label-permutation migration invariance", () => {
    const modes: ArchipelagoMode[] = ["evolve_connected", "isolated_basins", "well_mixed_panmictic", "uniform_archipelago"];
    const photons: number[] = [];
    const arrivals: Record<string, number> = {};

    for (const mode of modes) {
      const w = archipelago(3901, { mode });
      const initM = w.totalMatter;
      for (let tk = 0; tk < 400; tk++) {
        w.step();
        if (tk % 20 === 19) w.check();
      }
      w.check();
      expect(w.matter()).toBe(initM);
      expect(w.totalPop).toBeGreaterThan(0);
      photons.push(w.totalIncidentPhotons);
      arrivals[mode] = w.migrantArrivals;
    }

    // Exact summed incident photon parity across ALL 4 arms!
    expect(photons[0]).toBe(photons[1]);
    expect(photons[0]).toBe(photons[2]);
    expect(photons[0]).toBe(photons[3]);
    // Isolated has strictly 0 crossings; well-mixed has strictly more than connected!
    expect(arrivals["isolated_basins"]).toBe(0);
    expect(arrivals["well_mixed_panmictic"]).toBeGreaterThan(arrivals["evolve_connected"]);

    // Observer-label independence: labelSalt=1 shifts birthBasin for every body yet leaves complete physical state identical!
    const wA = archipelago(3902, { mode: "evolve_connected", labelSalt: 0 });
    const wB = archipelago(3902, { mode: "evolve_connected", labelSalt: 1 });
    expect(wB.basins[0].bodies[0].birthBasin).not.toBe(wA.basins[0].bodies[0].birthBasin);
    for (let tk = 0; tk < 300; tk++) { wA.step(); wB.step(); }
    expect(wB.migrantArrivals).toBe(wA.migrantArrivals);
    expect(wB.nutrientFluxTotal).toBe(wA.nutrientFluxTotal);
    for (let b = 0; b < 3; b++) {
      expect(wB.basins[b].bodies.length).toBe(wA.basins[b].bodies.length);
      expect(wB.basins[b].snow.length).toBe(wA.basins[b].snow.length);
      expect(wB.basins[b].sites.length).toBe(wA.basins[b].sites.length);
      for (let i = 0; i < wA.basins[b].nutrient.length; i++) expect(wB.basins[b].nutrient[i]).toBe(wA.basins[b].nutrient[i]);
      for (let i = 0; i < wA.basins[b].bodies.length; i++) {
        const ba = wA.basins[b].bodies[i], bb = wB.basins[b].bodies[i];
        expect(bb.id).toBe(ba.id);
        expect(bb.x).toBe(ba.x); expect(bb.y).toBe(ba.y); expect(bb.z).toBe(ba.z);
        expect(bb.vx).toBe(ba.vx); expect(bb.vy).toBe(ba.vy); expect(bb.vz).toBe(ba.vz);
        expect(bb.mass).toBe(ba.mass); expect(bb.energy).toBe(ba.energy);
        expect(bb.gut.length).toBe(ba.gut.length);
      }
    }
  }, 90_000);
});
