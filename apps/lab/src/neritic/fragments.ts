import type { Mode } from "./model.ts";
export type Assay = Mode | "rotate" | "master";
export const woundLabels = {
  live: "Mirror",
  off: "Cyclic",
  clone: "Linear",
  redraw: "Reversed",
};
export function reflect(suffix: number[], all: number[], arm: Assay) {
  if (arm === "master") return all.slice();
  if (arm === "off" || arm === "clone" || all.length === suffix.length)
    return suffix.slice();
  const w = arm === "redraw" ? suffix.slice().reverse() : suffix.slice();
  if (arm === "rotate") w.push(w[1]);
  else w.unshift(w[1]);
  return w;
}
