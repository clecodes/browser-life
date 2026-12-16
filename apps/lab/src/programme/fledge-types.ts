import type { Rhythm, Transfer } from "./rhythm-types.ts";

export const policies = [
  "local",
  "immediate",
  "timer",
  "mature",
  "silent",
] as const;
export type Policy = (typeof policies)[number];
export type Proposal = {
  u: number;
  v: number; // recipient link
  x: number;
  y: number; // original two source grains
  born: number;
  old: number; // resident at birth
  donor: number; // observed committed source code
  next: number; // candidate after mutation
  committed: number; // tick or zero
  discarded: number; // tick or zero
  fromPending: boolean; // source donated while provisional
};
export type FledgeTransfer = Transfer & {
  offers: Proposal[]; // both child x links
  sourceReady: boolean[]; // each source link had committed its own proposal before donating
};
export type Fledge = Omit<Rhythm, "history"> & {
  history: FledgeTransfer[];
  pending: Map<number, Proposal>; // western port → current candidate
  events: Proposal[]; // all candidate outcomes in birth order when trace requested
};
export const deadlines = [8, 16, 24, 32, 48, 64, 96, 192];
export type Options = {
  trace?: boolean;
  risk?: (age: number, tick: number, committed: boolean) => void;
  hazards?: number[];
};
