import type { Sim } from "./measure.ts";
import type { Copy, Contacts } from "./rounds/06.ts";
import type { Rail } from "./relay-types.ts";

// Bits from least significant to most significant. Set = longer wait.
export const times = [
  [4, 48],
  [1, 16],
  [24, 64],
] as const;
export const arms = [
  "evolve",
  "random",
  "shuffle",
  "frozen",
  "clone",
  ...Array.from({ length: 8 }, (_, i) => "fixed" + i),
  "relay",
] as const;
export const gardens = [
  "gardenEvolved",
  "gardenRandom",
  "gardenFounder",
] as const;
export const END = 38400;
export type Transfer = Copy & {
  // Immediate parent and child. Each pair of x-link registers is in x order.
  parentCodes: number[];
  childCodes: number[];
  births: number[]; // actual child x-link birth times
  parentBirths: number[];
  repaired: boolean[]; // child's links used a scheduled repair boost
  pinned: boolean[]; // child's links used a paid rail
};
export type Rhythm = Sim & {
  types: Uint8Array;
  history: Transfer[]; // verified releases to date. x.ids = all generations in sequence.
  codes: Uint8Array; // by grain 1..384
  contacts: Contacts;
  rails: Map<number, Rail>;
  charge: Uint16Array; // mobile charge by west grain
  until: Int32Array; // inclusive last scheduled movement pin phase, 0 when idle
  retry: Int32Array; // pending repair tick by western grain, 0 when idle
  partner: Int32Array; // pending partner
  extras: () => Record<string, number>; // exact, serial (second half only), early_exact, early_serial, longH/longR/longL (fractions), mutations (timing), writes, heldTicks, repairPaid (#), repairs (# that improved binding), cuts (# paid releases), dose, residual. cumulative unless noted
};
