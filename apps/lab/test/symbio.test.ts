import { describe, expect, it } from "vitest";
import { symbio, type SymbioMode } from "../src/symbio/model.ts";

describe("Round 19 symbio anonymous partner tethers & sequestered E<->N exchange", () => {
  it("enforces exact integer matter conservation, 1-to-1 partner symmetry, and mode invariants across all 4 arms", () => {
    const modes: SymbioMode[] = ["evolve", "partner_shuffle", "exchange_off", "solitary_only"];
    for (const mode of modes) {
      const w = symbio(1899, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        w.check();
        expect(w.matter()).toBe(initMatter);
        if (mode === "solitary_only") {
          expect(w.partners.length).toBe(0);
          expect(w.docksFormed).toBe(0);
        }
        if (mode === "exchange_off" || mode === "solitary_only") {
          expect(w.energyExchanged).toBe(0);
          expect(w.nutrientExchanged).toBe(0);
        }
      }
      expect(w.bodies.length).toBeGreaterThan(10);
      if (mode === "evolve") expect(w.docksFormed).toBeGreaterThan(0);
    }
  }, 90_000);

  it("exercises direct N-transfer conservation, cross-cell docking, and partner_shuffle history resets", () => {
    // 1. Cross-cell docking across a 512u cell boundary
    const wCross = symbio(1901, { mode: "evolve" });
    for (const o of wCross.bodies) o.genome.dockAff = 0;
    const a = wCross.bodies[0];
    const b = wCross.bodies[1];
    a.x = 505; a.y = 1400; a.z = 1400; a.vx = 0; a.vy = 0; a.vz = 0; a.energy = 120; a.genome.dockAff = 7;
    b.x = 520; b.y = 1400; b.z = 1400; b.vx = 0; b.vy = 0; b.vz = 0; b.energy = 120; b.genome.dockAff = 7;
    let dockedAcrossCell = false;
    for (let i = 0; i < 40; i++) {
      a.x = 505; a.y = 1400; a.z = 1400; a.vx = 0; a.vy = 0; a.vz = 0;
      b.x = 520; b.y = 1400; b.z = 1400; b.vx = 0; b.vy = 0; b.vz = 0;
      wCross.step();
      wCross.check();
      if (a.partnerId === b.id && b.partnerId === a.id) { dockedAcrossCell = true; break; }
    }
    expect(dockedAcrossCell).toBe(true);
    expect(wCross.matter()).toBe(wCross.totalMatter);

    // 2. Direct N transfer during tethered digestion preserves exact matter ledger
    const wN = symbio(1901, { mode: "evolve" });
    for (let i = 0; i < 2400; i++) {
      wN.step();
      if (i % 40 === 0) wN.check();
      if (wN.nutrientExchanged > 0) break;
    }
    wN.check();
    expect(wN.nutrientExchanged).toBeGreaterThan(0);
    expect(wN.matter()).toBe(wN.totalMatter);

    // 3. partner_shuffle resets sentE/sentN history on swapped pairs
    const wShuf = symbio(1901, { mode: "partner_shuffle" });
    const b0 = wShuf.bodies[0], b1 = wShuf.bodies[1], b2 = wShuf.bodies[2], b3 = wShuf.bodies[3];
    for (const x of [b0, b1, b2, b3]) { x.x = 1600; x.y = 1600; x.z = 1600; x.energy = 120; x.partnerId = -1; }
    b0.partnerId = b1.id; b1.partnerId = b0.id;
    b2.partnerId = b3.id; b3.partnerId = b2.id;
    wShuf.partners.push(
      { aId: b0.id, bId: b1.id, since: 0, stretchTicks: 0, sentE_AB: 40, sentE_BA: 10, sentN_AB: 2, sentN_BA: 1, lastFluxTick: 0 },
      { aId: b2.id, bId: b3.id, since: 0, stretchTicks: 0, sentE_AB: 30, sentE_BA: 20, sentN_AB: 1, sentN_BA: 3, lastFluxTick: 0 },
    );
    const prevShuf = wShuf.shufflesPerformed;
    for (let i = 0; i < 32; i++) {
      for (const x of [b0, b1, b2, b3]) { x.x = 1600; x.y = 1600; x.z = 1600; x.vx = 0; x.vy = 0; x.vz = 0; }
      wShuf.step();
      if (wShuf.shufflesPerformed > prevShuf) break;
    }
    expect(wShuf.shufflesPerformed).toBeGreaterThan(prevShuf);
    const lk0 = wShuf.partners.find((p) => p.aId === b0.id);
    expect(lk0).toBeDefined();
    expect(lk0!.bId).toBe(b3.id);
    expect(lk0!.sentE_AB).toBe(0);
    expect(lk0!.sentE_BA).toBe(0);
    expect(lk0!.sentN_AB).toBe(0);
    expect(lk0!.sentN_BA).toBe(0);
    wShuf.check();
  }, 90_000);
});
