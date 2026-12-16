import { describe, expect, it } from "vitest";
import { DAY, nicheweb, runDirectTournament, type NicheWebMode } from "../src/nicheweb/model.ts";

describe("Round 36 nicheweb shadow isolation, tournament symmetry & conservation", () => {
  it("enforces exact 4800-tick bit-for-bit shadow isolation, exact 50.0% self-play tournament symmetry, and exact photon parity", () => {
    // 1. Exact bit-for-bit full-schema shadow isolation over 4,800 ticks
    const wA = nicheweb(3601, { mode: "evolve", shadowSalt: 0x36a077 });
    const wB = nicheweb(3601, { mode: "evolve", shadowSalt: 0xdeadbeef });
    for (let k = 0; k < 4800; k++) { wA.step(); wB.step(); }
    wA.check(); wB.check();
    expect(wB.bodies.length).toBe(wA.bodies.length);
    expect(wB.snow.length).toBe(wA.snow.length);
    expect(wB.sites.length).toBe(wA.sites.length);
    for (let i = 0; i < wA.chem.length; i++) expect(wB.chem[i]).toBe(wA.chem[i]);
    let shadowDiffs = 0;
    for (let i = 0; i < wA.bodies.length; i++) {
      const a = wA.bodies[i], b = wB.bodies[i];
      expect(b.id).toBe(a.id);
      expect(b.x).toBe(a.x); expect(b.y).toBe(a.y); expect(b.z).toBe(a.z);
      expect(b.vx).toBe(a.vx); expect(b.vy).toBe(a.vy); expect(b.vz).toBe(a.vz);
      expect(b.mass).toBe(a.mass); expect(b.energy).toBe(a.energy);
      expect(b.gut.length).toBe(a.gut.length);
      expect(b.genome.toxinKey).toBe(a.genome.toxinKey);
      expect(b.genome.rxPath).toBe(a.genome.rxPath);
      expect(b.genome.divMass).toBe(a.genome.divMass);
      if (b.genome.shadow.toxinKey !== a.genome.shadow.toxinKey) shadowDiffs++;
    }
    expect(shadowDiffs).toBeGreaterThan(0);

    // 2. Exact 50.0% identical-cohort tournament self-play symmetry (rational exact!)
    const symNeutral = runDirectTournament(wA.bodies, wA.bodies, 36999, undefined, 400);
    expect(symNeutral.shareAB + symNeutral.shareBA).toBe(1);
    expect(symNeutral.shareA).toBe(0.5);
    const snapA = wA.takeEnvSnapshot();
    const symSnap = runDirectTournament(wA.bodies, wA.bodies, 36999, snapA, 400);
    expect(symSnap.shareAB + symSnap.shareBA).toBe(1);
    expect(symSnap.shareA).toBe(0.5);

    // 3. Exact 2-day integer photon parity across all 4 arms AND matched initial TOTAL_MATTER (including chem_flat!)
    const all4: NicheWebMode[] = ["evolve", "stasis", "constant_env", "chem_flat"];
    const ws = all4.map((m) => nicheweb(3602, { mode: m, totalTicks: 2 * DAY }));
    for (let i = 1; i < ws.length; i++) expect(ws[i].totalMatter).toBe(ws[0].totalMatter);
    for (let k = 0; k < 2 * DAY; k++) for (const w of ws) w.step();
    for (let i = 1; i < ws.length; i++) expect(ws[i].totalIncidentPhotons).toBe(ws[0].totalIncidentPhotons);
  }, 180_000);

  it("enforces exact matter conservation and gut bounds across all 4 arms", () => {
    const modes: NicheWebMode[] = ["evolve", "stasis", "constant_env", "chem_flat"];
    for (const mode of modes) {
      const w = nicheweb(3601, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        if (i % 50 === 49) w.check();
      }
      w.check();
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(0);
    }
  }, 60_000);
});
