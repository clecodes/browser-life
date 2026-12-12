import { defaultConfig, type PulseConfig } from "./kernel.ts";

export type PulsePresetId = "ecosystem" | "assay" | "isotropic";

export interface PulsePreset {
  id: PulsePresetId;
  label: string;
  summary: string;
  config: () => PulseConfig;
}

/** Default: Active Matter Ecosystem with anisotropic Purcell drag + bioelectric GRN + drifting noisy blooms. */
export function ecosystemConfig(seed = 1): PulseConfig {
  return {
    ...defaultConfig(),
    seed,
    anisotropic: 1,
    splitAssay: 0,
    ecology: 1,
  };
}

/** Side-by-side Purcell Swim Assay: Top half anisotropic drag vs Bottom half isotropic drag twins. */
export function purcellAssayConfig(seed = 1): PulseConfig {
  return {
    ...defaultConfig(),
    seed,
    anisotropic: 1,
    splitAssay: 1,
    ecology: 0,
    gradNoise: 0,
    totalMatter: 40000,
  };
}

/** Control: Isotropic Drag (no shape propulsion — same world, same GRN, same blooms, zero drag anisotropy). */
export function isotropicControlConfig(seed = 1): PulseConfig {
  return {
    ...defaultConfig(),
    seed,
    anisotropic: 0,
    splitAssay: 0,
    ecology: 1,
  };
}

export const PULSE_PRESETS: PulsePreset[] = [
  {
    id: "ecosystem",
    label: "Active Matter Ecosystem (Anisotropic Drag + Bioelectric GRN)",
    summary: "Zero free thrust: anisotropic bond drag turns traveling bioelectric muscle waves into real locomotion across drifting noisy blooms.",
    config: () => ecosystemConfig(1),
  },
  {
    id: "assay",
    label: "Purcell Swim Assay (Wave Swimmer vs. Isotropic Drag Twin)",
    summary: "Top lane has anisotropic Purcell drag; bottom lane has identical twins under isotropic drag. Same muscles, zero magic thrust.",
    config: () => purcellAssayConfig(1),
  },
  {
    id: "isotropic",
    label: "Control: Isotropic Drag (No Shape Propulsion)",
    summary: "Identical genome, blooms, and muscles, but isotropic drag kills shape propulsion so swimming waves go nowhere.",
    config: () => isotropicControlConfig(1),
  },
];
