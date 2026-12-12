import { describe, expect, it } from "vitest";
import { BaffleWorld, GAP_SITE, TIDE_PERIOD, site, type PresetId } from "../src/baffle/kernel.ts";
import { damSummary, runAssay } from "../src/baffle/measure.ts";

function tickBalanced(world: BaffleWorld, steps: number): void {
  for (let n = 0; n < steps; n++) {
    world.tick();
    if (world.matterResidual() !== 0) throw new Error(`${world.preset}: matter imbalance at step ${world.step}`);
  }
}

const presets = ["stream", "assay", "uniform", "tidal"] as const satisfies readonly PresetId[];

describe("baffle integer hydrology", () => {
  it.each(presets)("conserves food, waste, and cells at every step in %s", (preset) => {
    const world = new BaffleWorld({ preset, seed: 31 });
    tickBalanced(world, TIDE_PERIOD * 2 + 1);
    if (preset === "assay") {
      expect(world.gapOpen).toBe(true);
      world.toggleGap();
      expect(world.gapOpen).toBe(false);
      expect(world.genome[GAP_SITE]).toBeGreaterThan(0);
      expect(world.matterResidual()).toBe(0);
      tickBalanced(world, 90);
      world.toggleGap();
      expect(world.gapOpen).toBe(true);
      expect(world.genome[GAP_SITE]).toBe(0);
      expect(world.matterResidual()).toBe(0);
    } else {
      expect(world.births).toBeGreaterThan(0);
      expect(world.deaths).toBeGreaterThan(0);
      expect(world.active.length).toBeGreaterThan(0);
    }
  });

  it("reverses the pressure head and signed axial flux on schedule", () => {
    const world = new BaffleWorld({ preset: "tidal", seed: 31 });
    const i = site(3, 15);
    tickBalanced(world, TIDE_PERIOD - 1);
    expect(world.flow.direction).toBe(1);
    expect(world.flow.fluxX[i]).toBeGreaterThan(0);
    world.tick();
    expect(world.flow.direction).toBe(-1);
    expect(world.flow.fluxX[i]).toBeLessThan(0);
    tickBalanced(world, TIDE_PERIOD);
    expect(world.flow.direction).toBe(1);
    expect(world.flow.fluxX[i]).toBeGreaterThan(0);
  });

  it("repeats bit for bit even when the cell iteration order is reversed", () => {
    const first = new BaffleWorld({ preset: "stream", seed: 11 });
    const second = new BaffleWorld({ preset: "stream", seed: 11 });
    for (let n = 0; n < 360; n++) {
      first.tick();
      if (n % 7 === 0) second.active.reverse();
      second.tick();
    }
    for (const field of ["food", "waste", "store", "genome", "heading", "bonds", "depth", "bornAt"] as const) {
      expect(first[field], field).toEqual(second[field]);
    }
    for (const field of ["pressure", "east", "south", "fluxX", "fluxY", "rates"] as const) {
      expect(first.flow[field], field).toEqual(second.flow[field]);
    }
    expect(first.births).toBe(second.births);
    expect(first.deaths).toBe(second.deaths);
    expect(first.fractures).toBe(second.fractures);
    expect(first.drifts).toBe(second.drifts);
  });
});

describe("two-shape physical assay", () => {
  it("reroutes flow to the cup collector and changes downstream supply above the uniform response", () => {
    const open = runAssay(11, false, true);
    const closed = runAssay(11, false, false);
    const uniformOpen = runAssay(11, true, true);
    const uniformClosed = runAssay(11, true, false);
    for (const result of [open, closed, uniformOpen, uniformClosed]) expect(result.residual).toBe(0);
    expect(open.gapFlux / closed.gapFlux).toBeGreaterThan(5);
    expect(uniformOpen.gapFlux).toBe(uniformClosed.gapFlux);
    expect(open.cupCollectorIntake / closed.cupCollectorIntake).toBeGreaterThan(1.06);
    expect(open.cupNeighborIntake / closed.cupNeighborIntake).toBeGreaterThan(1.12);
    expect(open.cupNeighborSupply / closed.cupNeighborSupply).toBeGreaterThan(1.12);
    expect(Math.abs(uniformOpen.cupCollectorIntake / uniformClosed.cupCollectorIntake - 1)).toBeLessThan(0.04);
    expect(Math.abs(uniformOpen.cupNeighborIntake / uniformClosed.cupNeighborIntake - 1)).toBeLessThan(0.04);
    expect(Math.abs(uniformOpen.cupNeighborSupply / uniformClosed.cupNeighborSupply - 1)).toBeLessThan(0.04);
    expect(Math.abs(open.combCollectorIntake / closed.combCollectorIntake - 1)).toBeLessThan(0.04);
  });

  it("starves the core and breaks bonds in a solid upstream dam", () => {
    const darcyDam = new BaffleWorld({ preset: "assay", seed: 11, dam: true });
    const uniformDam = new BaffleWorld({ preset: "assay", seed: 11, dam: true, uniform: true });
    tickBalanced(darcyDam, 140);
    tickBalanced(uniformDam, 140);
    const darcy = damSummary(darcyDam);
    const uniform = damSummary(uniformDam);
    expect(darcy.coreStore).toBe(0);
    expect(darcy.fractures).toBeGreaterThan(100);
    expect(uniform.fractures).toBe(0);
    expect(darcy.survivors).toBeLessThan(uniform.survivors);
  });
});
