import type { Sim } from "./measure.ts";
export const arms = [
  "intact",
  "moveLeft",
  "moveRight",
  "moveBoth",
  "muteLeft",
  "muteRight",
  "muteBoth",
  "noHold",
  "invert",
] as const;
export type Deposit = {
  id: number; // unique stamp
  site: number; // western site at deposit. Edges run to shift(site,0)
  born: number;
  grains: number[]; // two payers first, then other grains in this original component
  code: number; // two Undertow rows
};
export type Rail = {
  source: Deposit;
  energy: number;
  hard: boolean;
  muted: boolean;
};
export type Span = {
  ids: number[]; // x-order
  births: number[];
  built: number;
  assisted: boolean; // both original rails paid
  left?: number; // first tick of run of 24
  departed?: number; // tick of qualification
  copied?: number; // later released complement
  child?: number[];
  childBirths?: number[]; // western and middle contact stamps at release
  ended?: number; // any link lost
};
export type Worksite = {
  site: number;
  left: Deposit;
  right: Deposit;
  destinations: number[];
  spans: Span[];
};
export type Relay = Sim & {
  types: Uint8Array;
  rails: Map<number, Rail>; // current address by WESTERN SITE; may differ from source
  targets: Worksite[]; // available from 5760
  // w.sea.grain plus w.sea.free each represent a single mobile ID, one occupied per site
};
