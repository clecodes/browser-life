import { describe, expect, it } from "vitest";
import {
  FOUNDER_BIOSPHERE_GENOME,
  biosphere,
  cloneBiosphereGenome,
  type BiosphereGenome,
  type BiosphereMode,
} from "../src/biosphere/model.ts";

function perturbEveryShadowField(g: BiosphereGenome, idx: number): BiosphereGenome {
  const out = cloneBiosphereGenome(g);
  // Explicit schema coverage check so any newly added genome field must be perturbed!
  const keys = Object.keys(out).sort();
  expect(keys).toEqual([
    "act", "angle", "aspect", "ax", "axialBias", "budN", "detoxKey", "detoxLoad",
    "divMass", "dockAff", "duty", "exportE", "exportN", "eyeSize", "lat",
    "sanction", "toxinKey", "toxinLoad", "w", "whiskerLen",
  ]);
  out.budN = (out.budN + 1 + (idx % 3)) % 5;
  out.angle = (out.angle + 3) % 8;
  out.aspect = 1 + ((out.aspect + 2) % 8);
  out.axialBias = (out.axialBias + 2) % 8;
  // Perturb every single nested field of ax, lat, act, and w away from founder values
  out.ax = { photo: 1, jaw: 3, gut: 0, fin: 2, vac: 2 };
  out.lat = { photo: 4, jaw: 2, gut: 0, fin: 2, vac: 0 };
  out.duty = 1 + ((out.duty + 2) % 8);
  out.divMass = 12 + ((idx % 4) * 2);
  out.whiskerLen = (out.whiskerLen + 2) % 6;
  out.eyeSize = (out.eyeSize + 3) % 6;
  out.act = { fin: 0, jet: 3, leg: 3 };
  out.toxinKey = (out.toxinKey ^ 0xa5) & 255;
  out.detoxKey = (out.detoxKey ^ 0x5a) & 255;
  out.toxinLoad = (out.toxinLoad + 3) % 8;
  out.detoxLoad = (out.detoxLoad + 4) % 8;
  out.dockAff = (out.dockAff + 3) % 8;
  out.exportE = (out.exportE + 2) % 5;
  out.exportN = out.exportN ^ 1;
  out.sanction = out.sanction ^ 1;
  out.w = out.w.map((v, i) => ((i & 1) ? -2.5 : 2.5) + v * 0.1 + 0.3);
  return out;
}

describe("Round 20 biosphere unified open-ended ecology", () => {
  it("enforces exact cumulative integer photon parity between evolve and steady_forcing", () => {
    const horizon = 960;
    const wEv = biosphere(1999, { mode: "evolve", horizonTicks: horizon });
    const wSt = biosphere(1999, { mode: "steady_forcing", horizonTicks: horizon });
    for (let i = 0; i < horizon; i++) {
      wEv.step();
      wSt.step();
    }
    wEv.check();
    wSt.check();
    expect(wSt.totalIncidentPhotons).toBe(wEv.totalIncidentPhotons);
  }, 60_000);

  it("enforces physical shadow isolation across full physical state, exact integer matter conservation, and snapshot matter guard", () => {
    const modes: BiosphereMode[] = ["evolve", "steady_forcing", "stasis"];
    for (const mode of modes) {
      const a = biosphere(1999, { mode, horizonTicks: 480 });
      const b = biosphere(1999, { mode, horizonTicks: 480, shadowPerturbFn: perturbEveryShadowField });
      const initMatter = a.totalMatter;
      for (let tk = 0; tk < 480; tk++) {
        a.step();
        b.step();
        a.check();
        b.check();
        expect(a.matter()).toBe(initMatter);
        expect(b.matter()).toBe(initMatter);
        expect(a.births).toBe(b.births);
        expect(a.deaths).toBe(b.deaths);
        expect(a.bodies.length).toBe(b.bodies.length);
        expect(a.partners).toEqual(b.partners);
        expect(a.sites).toEqual(b.sites);
        expect(a.snow).toEqual(b.snow);
        for (let i = 0; i < a.bodies.length; i++) {
          const ba = a.bodies[i], bb = b.bodies[i];
          expect(ba.id).toBe(bb.id);
          expect(ba.x).toBe(bb.x);
          expect(ba.y).toBe(bb.y);
          expect(ba.z).toBe(bb.z);
          expect(ba.vx).toBe(bb.vx);
          expect(ba.vy).toBe(bb.vy);
          expect(ba.vz).toBe(bb.vz);
          expect(ba.yaw).toBe(bb.yaw);
          expect(ba.pitch).toBe(bb.pitch);
          expect(ba.vyaw).toBe(bb.vyaw);
          expect(ba.vpitch).toBe(bb.vpitch);
          expect(ba.mass).toBe(bb.mass);
          expect(ba.energy).toBe(bb.energy);
          expect(ba.partnerId).toBe(bb.partnerId);
          expect(ba.gut).toEqual(bb.gut);
          expect(ba.genome).toEqual(bb.genome);
        }
        expect(Array.from(a.nutrient)).toEqual(Array.from(b.nutrient));
        expect(Array.from(a.bedSediment)).toEqual(Array.from(b.bedSediment));
      }
      expect(a.births).toBeGreaterThan(0);
      expect(a.bodies.length).toBeGreaterThan(10);
      expect(FOUNDER_BIOSPHERE_GENOME.act.fin + FOUNDER_BIOSPHERE_GENOME.act.jet + FOUNDER_BIOSPHERE_GENOME.act.leg).toBe(6);
    }

    // Reject underfunded tournament snapshots rather than creating matter
    const emptySnap = {
      t: 14400,
      totalMatter: 10,
      nutrient: new Int32Array(13 * 7 * 6),
      bedSediment: new Int32Array(13 * 6),
      sites: [],
      snow: [],
    };
    emptySnap.nutrient[0] = 10;
    expect(() =>
      biosphere(1999, {
        mode: "evolve",
        envSnapshot: emptySnap,
        mutationOff: true,
        tournamentFounders: [
          { genome: cloneBiosphereGenome(FOUNDER_BIOSPHERE_GENOME), tag: 0 },
          { genome: cloneBiosphereGenome(FOUNDER_BIOSPHERE_GENOME), tag: 1 },
        ],
      }),
    ).toThrow(/insufficient snapshot matter/);

    // Verify mutationOff=true freezes both expressed and shadow genomes across births
    const wFrozen = biosphere(1999, { mode: "evolve", mutationOff: true });
    const initialGenomes = new Set(wFrozen.bodies.map((body) => JSON.stringify(body.genome)));
    for (let tk = 0; tk < 480; tk++) wFrozen.step();
    expect(wFrozen.births).toBeGreaterThan(0);
    for (const body of wFrozen.bodies) {
      expect(initialGenomes.has(JSON.stringify(body.genome))).toBe(true);
      expect(initialGenomes.has(JSON.stringify(body.shadow))).toBe(true);
    }
  }, 90_000);
});
