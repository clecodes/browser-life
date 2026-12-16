import type { Settings, Convention, Mode } from "./memory.ts";

export const series = {
  main: [
    "copy",
    "erase",
    "negate",
    "blank",
    "evolve",
    "neutral",
    "freeCopy",
    "freeErase",
  ],
  fork: [
    "stable",
    "stableErase",
    "reverse",
    "reverseErase",
    "noise",
    "noiseErase",
  ],
  relearn: ["copy", "erase", "frozen", "frozenErase"],
  sensitivity: ["fast", "fastErase", "phase", "phaseErase"],
} as const;
export type Series = keyof typeof series;
export function settings(group: Series, name: string, seed: number): Settings {
  if (!(series[group] as readonly string[]).includes(name))
    throw Error("Unknown treatment");
  const mode = name.toLowerCase().endsWith("erase") ? "erase" : "copy";
  switch (group) {
    case "main":
      return name.startsWith("free")
        ? { seed, mode, free: true }
        : { seed, mode: name as Mode };
    case "fork":
      return {
        seed,
        mode,
        fork: true,
        convention: name.replace("Erase", "") as Convention,
      };
    case "relearn":
      return {
        seed,
        mode,
        fork: true,
        convention: "reverse",
        relearn: !name.startsWith("frozen"),
      };
    case "sensitivity":
      return {
        seed,
        mode,
        ...(name.startsWith("fast") ? { period: 12 } : { inheritPhase: true }),
      };
  }
}
