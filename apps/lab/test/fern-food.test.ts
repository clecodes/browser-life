import { describe, expect, it } from "vitest";
import { CH, G, GENOME_CHANNELS, cloneState, ledgerResidual, totalsOf, validateState, type WorldState } from "@bl/schema";
import { RefSim } from "@bl/sim-ref";
import { FERN_DEFAULTS, carryFood, cuttingWorld, fernWorld, formOf, layFood, tendFood, type FernSettings } from "../src/fern/model.ts";

// Uneven food on /fern/ and in tools/fern.ts: a harness act, so it must move food only, and exactly.

const S: FernSettings = { ...FERN_DEFAULTS, size: 32, kernelRadius: 3, radius: 6, nutrient: 13, nutrientThin: 3, pinK: 8, shapeReach: 6, mutRate: 500_000_000 };
const n = S.size * S.size;
const food = (st: WorldState) => st.cells.subarray(CH.A * n, (CH.A + 1) * n);
const sum = (a: Uint32Array) => a.reduce((t, v) => t + v, 0);
const half = (st: WorldState, left: boolean) => food(st).filter((_, i) => i % S.size < S.size / 2 === left);
/** Everything but the food is the same. */
const restSame = (p: WorldState, q: WorldState) =>
  p.step === q.step && p.genome.every((v, i) => v === q.genome[i]) && p.cells.every((v, i) => v === q.cells[i] || Math.floor(i / n) === CH.A);

/** A lumpy, awkward world some steps in. */
function lumpy(steps = 12): WorldState {
  const sim = new RefSim(fernWorld(S));
  sim.run(steps);
  sim.state.cells[CH.A * n + 7] += 1001;
  return sim.state;
}

describe("uneven food", () => {
  it("starts with the rich side left and the thin side right, and is absent by default", () => {
    const st = fernWorld(S);
    expect([...new Set(half(st, true))]).toEqual([13]);
    expect([...new Set(half(st, false))]).toEqual([3]);
    expect("nutrientThin" in FERN_DEFAULTS).toBe(false);
    expect([...new Set(food(fernWorld({ ...S, nutrientThin: undefined })))]).toEqual([13]);
    expect(() => fernWorld({ ...S, nutrientThin: 1.5 })).toThrow(/whole numbers/);
    expect(() => fernWorld({ ...S, nutrient: 0, nutrientThin: 0 })).toThrow(/above 0/);
    // Judged on the food it really has, not on an even tile of either side's.
    expect(() => fernWorld({ ...S, nutrient: 65535, nutrientThin: 65535, size: 64 })).toThrow(/invalid world/);
    expect(validateState(fernWorld({ ...S, nutrient: 30000, nutrientThin: 0, size: 64 }))).toEqual([]);
  });

  it("layFood keeps the total, touches nothing else, and gives each cell its share to within one quantum", () => {
    const st = lumpy(), was = cloneState(st), total = sum(food(st));
    layFood(st, 13, 3);
    expect(sum(food(st))).toBe(total);
    expect(restSame(st, was)).toBe(true);
    const unit = total / ((n / 2) * 16);
    for (const [left, w] of [[true, 13], [false, 3]] as const) expect(half(st, left).every((v) => Math.abs(v - w * unit) < 1)).toBe(true);
  });

  it("layFood holds the split when there is less than one quantum a cell", () => {
    const st = fernWorld(S);
    food(st).fill(0);
    food(st)[5] = 64;
    layFood(st, 24, 8);
    expect([sum(half(st, true)), sum(half(st, false))]).toEqual([48, 16]);
    expect(Math.max(...food(st))).toBe(1);
    for (const bad of [-1, 0.5, 65536]) {
      expect(() => layFood(st, 9, bad)).toThrow(/whole numbers/);
      expect(() => carryFood(st, 9, bad)).toThrow(/whole numbers/);
    }
  });

  it("carryFood keeps the total, touches nothing else, restores the split and leaves local hollows", () => {
    const st = lumpy(), was = cloneState(st), total = sum(food(st));
    const moved = carryFood(st, 13, 3);
    expect(moved).not.toBe(0);
    expect(sum(food(st))).toBe(total);
    expect(restSame(st, was)).toBe(true);
    expect(sum(half(st, true))).toBe(Math.floor((total * 13) / 16));
    // The giving side only loses, the other only gains: no cell is evened out.
    const gives = moved < 0;
    const [g0, g1, r0, r1] = [half(was, gives), half(st, gives), half(was, !gives), half(st, !gives)];
    expect(g1.every((v, i) => v <= g0[i])).toBe(true);
    expect(r1.every((v, i) => v >= r0[i])).toBe(true);
    expect(carryFood(st, 13, 3)).toBe(0);
  });

  it("carries the other way too, and handles a side with nothing", () => {
    const st = fernWorld(S), total = sum(food(st));
    expect(carryFood(st, 0, 1)).toBe(-13 * (n / 2));
    expect(sum(half(st, true))).toBe(0);
    expect(sum(food(st))).toBe(total);
    layFood(st, 1, 0);
    expect(sum(half(st, false))).toBe(0);
    expect(sum(food(st))).toBe(total);
  });

  it.each([false, true])("a tended world conserves matter and energy exactly (carry %s)", (carry) => {
    const s = { ...S, carry };
    const sim = new RefSim(fernWorld(s));
    const start = cloneState(sim.state), matter = totalsOf(start.cfg, start.cells).matter;
    for (let k = 1; k <= 60; k++) {
      sim.step();
      if (k % 10 === 0) tendFood(sim.state, s);
      expect(totalsOf(sim.state.cfg, sim.state.cells).matter).toBe(matter);
    }
    expect(validateState(sim.state)).toEqual([]);
    expect(ledgerResidual(totalsOf(start.cfg, start.cells), sim.state)).toBe(0n);
  });
});

describe("cuttings", () => {
  const plain: FernSettings = { ...S, nutrientThin: undefined, nutrient: 8, mutRate: 0 };
  it("a spore cutting has the standard body, and genomes only from the source", () => {
    const src = lumpy(60);
    const cut = cuttingWorld(plain, src, 16, 16, "spore"), std = fernWorld(plain);
    expect(validateState(cut)).toEqual([]);
    expect(cut.cells.every((v, i) => v === std.cells[i])).toBe(true);
    const word = (st: WorldState, i: number) => Array.from({ length: GENOME_CHANNELS }, (_, g) => st.genome[g * n + i]).join();
    const have = new Set(Array.from({ length: n }, (_, i) => word(src, i)));
    let mutants = 0;
    for (let i = 0; i < n; i++) {
      if (word(std, i) === word(cut, i)) continue;
      expect(have.has(word(cut, i))).toBe(true);
      mutants++;
    }
    expect(mutants).toBeGreaterThan(0);
    // Mutation off: it can run without minting anything new.
    const sim = new RefSim(cut);
    expect(sim.run(20)).toEqual([]);
    expect(validateState(sim.state)).toEqual([]);
  });
  it("takes nothing from outside its side, and refuses a world of another size", () => {
    const src = lumpy(60), own = (x: number) => x >= 16;
    // Give the other side's living cells one lineage (and one genome) that nobody on this side has.
    const std = fernWorld(plain), centre = 16 * S.size + 16;
    for (let i = 0; i < n; i++) {
      if (i % S.size >= 16 || (src.genome[G.LIN_HI * n + i] | src.genome[G.LIN_LO * n + i]) === 0) continue;
      for (let g = 0; g < GENOME_CHANNELS; g++) src.genome[g * n + i] = std.genome[g * n + centre];
      src.genome[G.LIN_HI * n + i] = 0;
      src.genome[G.LIN_LO * n + i] = 999;
    }
    for (const as of ["spore", "body"] as const) expect(cuttingWorld(plain, src, 17, 16, as, own).genome.subarray(G.LIN_LO * n, (G.LIN_LO + 1) * n).includes(999)).toBe(false);
    expect(cuttingWorld(plain, src, 17, 16, "spore").genome.subarray(G.LIN_LO * n, (G.LIN_LO + 1) * n).includes(999)).toBe(true);
    expect(() => cuttingWorld({ ...plain, size: 64 }, src, 16, 16, "spore")).toThrow(/source's size/);
  });
  it("a body cutting carries the living cells as they stand", () => {
    const src = lumpy(60);
    const cut = cuttingWorld(plain, src, 16, 16, "body");
    expect(validateState(cut)).toEqual([]);
    const i = 16 * S.size + 16;
    for (const ch of [CH.B, CH.P, CH.E, CH.S]) expect(cut.cells[ch * n + i]).toBe(src.cells[ch * n + i]);
    expect(cut.genome[G.LIN_LO * n + i]).toBe(src.genome[G.LIN_LO * n + i]);
  });
});

describe("formOf", () => {
  it("reads a filled disc as 1 and a bar as reaching", () => {
    const st = fernWorld({ ...S, nutrientThin: undefined });
    const set = (f: (x: number, y: number) => boolean) => {
      for (let i = 0; i < n; i++) st.cells[CH.B * n + i] = f((i % S.size) - 16, Math.floor(i / S.size) - 16) ? 100 : 0;
      return formOf(st);
    };
    const disc = set((x, y) => x * x + y * y <= 64);
    const bar = set((x, y) => Math.abs(y) <= 1 && Math.abs(x) <= 14);
    expect(disc.spread).toBeCloseTo(1, 1);
    expect(bar.spread).toBeGreaterThan(3);
    expect(bar.edge).toBeGreaterThan(2 * disc.edge);
    expect(disc.thick).toBe(100);
  });
});
