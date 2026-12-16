import type { Settings, Arm } from "./tide.ts";
export const main = [
  "inherit",
  "blocked",
  "always",
  "brace",
  "switch",
  "smoothRow",
  "roughRow",
  "freeze",
  "shifted",
] as const;
const transfer = ["inherit", "blocked", "always", "switch", "shifted"] as const;
const fork = [
  "SS",
  "RS",
  "SR",
  "RR",
  "normal",
  "invert",
  "alwaysS",
  "alwaysR",
  "blockedS",
  "blockedR",
] as const;

export const series = { main, transfer, fork };
export type Series = keyof typeof series;

export function settings(group: Series, name: string, seed: number): Settings {
  if (!(series[group] as readonly string[]).includes(name))
    throw Error("Unknown treatment");
  if (group !== "fork")
    return {
      seed,
      arm: name as Arm,
      water: group === "transfer" ? "reverse" : "band",
    };
  if (name === "normal" || name === "invert")
    return {
      seed,
      arm: name === "normal" ? "inherit" : "invert",
      water: "band",
      fork: true,
    };
  const rule = name.slice(0, -1);
  const arm =
    rule === "R"
      ? "roughRow"
      : rule === "S"
        ? "smoothRow"
        : rule === "always"
          ? "always"
          : "blocked";
  return {
    seed,
    arm,
    water: name.endsWith("R") ? "rough" : "smooth",
    fork: true,
  };
}
