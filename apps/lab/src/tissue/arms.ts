// The four arms the watching page can run, as plain config builders (no JSON imports, so Deno scripts can use them too).
import { RUNG1, RUNG2, defaultConfig, type TissueConfig } from "./kernel.ts";

/** full: the world as built (route-2 dials, mortar on). The other three each remove exactly one layer from it. */
export type Arm = "full" | "noMortar" | "noFood" | "noRepulsion";
export const ARMS: Arm[] = ["full", "noMortar", "noFood", "noRepulsion"];

export function numericDials(file: Record<string, unknown>): Record<string, number> {
  return Object.fromEntries(Object.entries(file).filter(([, v]) => typeof v === "number")) as Record<string, number>;
}

/** routeDials = DIALS.json, mortarDials = DIALS-pass3-mortar.json (both with their note field dropped). */
export function configFor(seed: number, arm: Arm, routeDials: Record<string, number>, mortarDials: Record<string, number>): TissueConfig {
  const cfg: TissueConfig = { ...defaultConfig(seed, RUNG2), ...routeDials, ...mortarDials, flags: { ...RUNG2 } };
  if (arm === "noMortar") return { ...cfg, flags: { ...RUNG1 } };
  if (arm === "noFood") return { ...cfg, kLight16: 0 };
  if (arm === "noRepulsion") return { ...cfg, kRep: 0 };
  return cfg;
}
