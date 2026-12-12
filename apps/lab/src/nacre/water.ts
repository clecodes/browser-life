import { bath, STOCK, step, balance, type Bed } from "./kernel.ts";
import type { Control, Trial } from "./protocol.ts";
import { origin } from "./lattice.ts";

export function openWater(seed: number, ticks = 0) {
  const bed = bath(seed, STOCK);
  for (let t = 0; t < ticks; t++) {
    step(bed, "sea");
    if (balance(bed)) throw Error("Salt imbalance");
  }
  return bed;
}
// Give the whole tank the same two transfers without throwing away
// debris, marginal contacts or components at the walls.
export function lift(bed: Bed, seed: number, mode: Control = "stay"): Trial {
  const donor = structuredClone(bed);
  donor.trace.fill(0);
  return {
    stationary: true,
    bed: donor,
    seed,
    mode,
    n: 2,
    round: 0,
    local: 0,
    total: bed.units + 2 * STOCK,
    spent: 0,
    sealed: 2 * STOCK,
    clipped: 0,
    at: origin,
  };
}
export function compare(template: Uint16Array, target: Uint16Array) {
  let original = 0,
    produced = 0,
    common = 0;
  for (let i = 0; i < template.length; i++) {
    if (template[i]) original++;
    if (target[i]) produced++;
    if (template[i] && target[i]) common++;
  }
  return [original, produced, common];
}
