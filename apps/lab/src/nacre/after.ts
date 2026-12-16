import { key } from "../tidepool/water.ts";
import { bath, STOCK, step, balance, type Bed } from "./kernel.ts";
import { compare } from "./water.ts";
import { stir, EMPTY } from "./protocol.ts";
import { sites } from "./lattice.ts";

export const END = EMPTY + 160;
export type Arm = "intact" | "shuffled" | "none";

// No donor exposure, targeted editing, feedback about the result or
// privileged transfer step. All components, solvent and motion retire.
export function replacement(original: Bed, mode: Arm) {
  const blank = bath(0);
  blank.time = original.time;
  if (mode !== "none") blank.trace.set(original.trace);
  if (mode === "shuffled") stir(blank.trace, original.seed);
  return blank;
}

export function update(bed: Bed, seed: number, t: number) {
  if (t === EMPTY + 1) {
    const next = bath(key(seed, 99, 7711), STOCK);
    next.time = bed.time;
    next.trace.set(bed.trace);
    bed = next;
  }
  step(bed, t <= EMPTY ? "drain" : "sea");
  if (balance(bed)) throw Error("Matter imbalance");
  return bed;
}
export function recovered(source: Bed, current: Bed) {
  let pairs = 0,
    joined = 0;
  for (const p of sites) {
    const before = p.edges.filter((e) => source.bonds[e]).length;
    const same = p.edges.filter(
      (e) => source.bonds[e] && current.bonds[e],
    ).length;
    pairs += (before * (before - 1)) / 2;
    joined += (same * (same - 1)) / 2;
  }
  const [original, built, recovered] = compare(source.bonds, current.bonds);
  return { original, built, recovered, pairs, joined };
}
