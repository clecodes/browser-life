import { describe, expect, it } from "vitest";
import {
  PulseWorld,
  SCALE,
  whipGenome,
  wrapDelta,
} from "../src/pulse/kernel.ts";
import { ecosystemConfig, isotropicControlConfig } from "../src/pulse/presets.ts";

/** Compute unwrapped center-of-mass displacement in tiles for a set of cell slots. */
function runSwimmerAssay(opts: { anisotropic: number; synchronous: boolean; steps: number }): {
  displacementTiles: number;
  energySpent: number;
  waveSpan: number;
} {
  // Pure locomotion assay (ecology=0 so store doesn't divide/die, while we measure exact muscle energy via effortCarry)
  const w = new PulseWorld(
    {
      seed: 42,
      anisotropic: opts.anisotropic,
      splitAssay: 0,
      ecology: 0,
      gradNoise: 0,
      totalMatter: 20000,
    },
    false,
  );
  w.reservoir = 20000;

  const genome = whipGenome();

  const ids = w.spawnWhip(32 * SCALE, 64 * SCALE, 0, genome, 300, 0, 0, true);
  if (opts.synchronous) {
    // Force exact zero phase lag across all 4 cells (starting symmetrically at u=0, v=90)
    for (const id of ids) {
      w.u[id] = 0;
      w.v[id] = 90;
    }
  }
  w.lockInitialMatter();

  let prevX = ids.reduce((s, id) => s + w.x[id], 0) / ids.length;
  let prevY = ids.reduce((s, id) => s + w.y[id], 0) / ids.length;
  let accDx = 0;
  let accDy = 0;
  let maxU = -127;
  let minU = 127;
  const warmup = 40;

  for (let t = 0; t < opts.steps + warmup; t++) {
    if (opts.synchronous) {
      // Keep zero phase lag strictly enforced on every step (pure reciprocal 1-DOF twitch at same amplitude)
      const u0 = w.u[ids[0]];
      const v0 = w.v[ids[0]];
      for (const id of ids) {
        w.u[id] = u0;
        w.v[id] = v0;
      }
    }
    w.advance();
    const curX = ids.reduce((s, id) => s + wrapDelta(w.x[id] - w.x[ids[0]]), 0) / ids.length + w.x[ids[0]];
    const curY = ids.reduce((s, id) => s + wrapDelta(w.y[id] - w.y[ids[0]]), 0) / ids.length + w.y[ids[0]];
    if (t >= warmup) {
      accDx += wrapDelta(Math.round(curX - prevX));
      accDy += wrapDelta(Math.round(curY - prevY));
      for (const id of ids) {
        if (w.u[id] > maxU) maxU = w.u[id];
        if (w.u[id] < minU) minU = w.u[id];
      }
    }
    prevX = curX;
    prevY = curY;
  }

  let energySpent = 0;
  for (const id of ids) energySpent += w.effortCarry[id];
  const displacementTiles = Math.hypot(accDx, accDy) / SCALE;
  return { displacementTiles, energySpent, waveSpan: maxU - minU };
}

describe("Pulse active-matter soft-body kernel", () => {
  it("conserves total matter with exact zero residual across 2,000 steps", () => {
    const w = new PulseWorld(ecosystemConfig(7));
    expect(w.matterResidual()).toBe(0);
    for (let t = 0; t < 2000; t++) {
      w.advance();
      if (t % 25 === 0 || t === 1999) {
        expect(w.matterResidual()).toBe(0);
      }
    }
    const c = w.census();
    expect(c.residual).toBe(0);
    expect(c.cells).toBeGreaterThan(20);
    expect(c.births).toBeGreaterThan(10);
  });

  it("is bit-exact deterministic across independent runs with the same seed", () => {
    const a = new PulseWorld(ecosystemConfig(19));
    const b = new PulseWorld(ecosystemConfig(19));
    for (let t = 0; t < 800; t++) {
      a.advance();
      b.advance();
    }
    expect(a.reservoir).toBe(b.reservoir);
    expect(a.births).toBe(b.births);
    expect(a.deaths).toBe(b.deaths);
    expect(a.fractures).toBe(b.fractures);
    expect(a.x).toEqual(b.x);
    expect(a.y).toEqual(b.y);
    expect(a.vx).toEqual(b.vx);
    expect(a.vy).toEqual(b.vy);
    expect(a.store).toEqual(b.store);
    expect(a.u).toEqual(b.u);
    expect(a.v).toEqual(b.v);
    expect(a.h).toEqual(b.h);
    expect(a.food).toEqual(b.food);
    expect(a.carrion).toEqual(b.carrion);
    expect(a.genomes).toEqual(b.genomes);
  });

  it("satisfies Purcell hydrodynamics: 4-cell traveling wave achieves >=5x displacement over isotropic drag and over reciprocal zero-phase twitch", () => {
    const steps = 600;
    const anisoWave = runSwimmerAssay({ anisotropic: 1, synchronous: false, steps });
    const isoTwin = runSwimmerAssay({ anisotropic: 0, synchronous: false, steps });
    const syncTwitch = runSwimmerAssay({ anisotropic: 1, synchronous: true, steps });

    // Bioelectric oscillator must actually fire strongly in all cases
    expect(anisoWave.waveSpan).toBeGreaterThan(80);
    expect(isoTwin.waveSpan).toBeGreaterThan(80);
    expect(syncTwitch.waveSpan).toBeGreaterThan(80);

    // Comparable muscle energy budget (within 2x of each other)
    expect(anisoWave.energySpent).toBeGreaterThan(10000);
    expect(isoTwin.energySpent).toBeGreaterThan(anisoWave.energySpent * 0.5);
    expect(syncTwitch.energySpent).toBeGreaterThan(anisoWave.energySpent * 0.5);

    // Anisotropic wave swimmer glides cleanly across many tiles
    expect(anisoWave.displacementTiles).toBeGreaterThan(5);
    // Isotropic twin gets ~0 net propulsion (strict zero free thrust!)
    expect(anisoWave.displacementTiles).toBeGreaterThanOrEqual(Math.max(0.2, isoTwin.displacementTiles) * 5);
    // Reciprocal zero-phase-lag twitch goes ~nowhere (Purcell Scallop Theorem!)
    expect(anisoWave.displacementTiles).toBeGreaterThanOrEqual(Math.max(0.2, syncTwitch.displacementTiles) * 5);
  });

  it("reproduces multicellular bodies strictly via strain-fracture fission (no RELEASE flag)", () => {
    // Seed a single cohesive whip (braceAff = +12, full bond strength) in a lush food patch
    // and let growth packing + swimming drag fracture it into multi-cell swimming fragments!
    const w = new PulseWorld(
      {
        ...ecosystemConfig(31),
        bloomCount: 2,
        bloomRadius: 20,
        bloomSpeed: 0,
        totalMatter: 140000,
      },
      false,
    );
    w.reservoir = 140000;
    // Fill a lush patch around (64, 64)
    for (let dy = -12; dy <= 12; dy++) {
      for (let dx = -12; dx <= 12; dx++) {
        const tile = ((64 + dy) << 7) | (64 + dx);
        w.food[tile] = 100;
        w.reservoir -= 100;
      }
    }
    w.spawnWhip(64 * SCALE, 64 * SCALE, 0, whipGenome(), 190, 0, 0, true);
    w.lockInitialMatter();

    let sawMultiFission = false;
    let peakMultiBodies = 0;
    let peakMultiCells = 0;
    for (let t = 0; t < 800; t++) {
      w.advance();
      if (w.multiFissions > 0) {
        sawMultiFission = true;
        const c = w.census();
        if (c.multiBodies > peakMultiBodies) peakMultiBodies = c.multiBodies;
        if (c.multiCells > peakMultiCells) peakMultiCells = c.multiCells;
      }
    }
    const c = w.census();
    expect(c.residual).toBe(0);
    expect(sawMultiFission).toBe(true);
    expect(peakMultiBodies).toBeGreaterThanOrEqual(2);
    expect(peakMultiCells).toBeGreaterThanOrEqual(6);
  });

  it("preserves exact matter conservation under isotropic control as well", () => {
    const w = new PulseWorld(isotropicControlConfig(13));
    for (let t = 0; t < 1000; t++) {
      w.advance();
    }
    expect(w.matterResidual()).toBe(0);
  });
});
