import type { PulseConfig } from "./kernel.ts";

export interface PulseDial {
  group: string;
  key: keyof PulseConfig;
  label: string;
  min: number;
  max: number;
  step: number;
  restart?: boolean;
  say: (v: number, cfg: PulseConfig) => string;
}

export const PULSE_DIALS: PulseDial[] = [
  {
    group: "Hydrodynamics (Zero Free Thrust)",
    key: "anisotropic",
    label: "Anisotropic drag",
    min: 0,
    max: 1,
    step: 1,
    say: (v) => (v ? "ON: slender bond drag converts waves into thrust" : "OFF: isotropic drag kills shape propulsion"),
  },
  {
    group: "Hydrodynamics (Zero Free Thrust)",
    key: "dragPar",
    label: "Tangential drag (/256)",
    min: 4,
    max: 64,
    step: 2,
    say: (v) => `Parallel damping = ${v}/256 (${((v / 256) * 100).toFixed(1)}% per step)`,
  },
  {
    group: "Hydrodynamics (Zero Free Thrust)",
    key: "dragPerp",
    label: "Broadside drag (/256)",
    min: 16,
    max: 160,
    step: 4,
    say: (v, c) => `Normal damping = ${v}/256 (anisotropy ratio ${(v / Math.max(1, c.dragPar)).toFixed(1)}x)`,
  },
  {
    group: "Bioelectric Bus & Muscles",
    key: "bendAmp",
    label: "Muscle bend gain",
    min: 0,
    max: 96,
    step: 4,
    say: (v) => `Max active curvature sweep = ±${Math.round((v * 360) / 256)}° per hinge`,
  },
  {
    group: "Bioelectric Bus & Muscles",
    key: "effortPerUnit",
    label: "Muscle efficiency",
    min: 200,
    max: 1400,
    step: 40,
    say: (v) => `${v} muscle effort units per 1 unit of metabolic store`,
  },
  {
    group: "Bioelectric Bus & Muscles",
    key: "breakExt",
    label: "Bond break strain",
    min: 320,
    max: 1100,
    step: 20,
    say: (v) => `Fracture fission triggers at +${(v / 1024).toFixed(2)} tiles stretch`,
  },
  {
    group: "Noisy Patchy Ocean & Trophic Roles",
    key: "gradNoise",
    label: "Gradient noise",
    min: 0,
    max: 120,
    step: 4,
    say: (v) => `±${v} noise per cell (high noise favors multi-cell gradient averaging)`,
  },
  {
    group: "Noisy Patchy Ocean & Trophic Roles",
    key: "bloomSpeed",
    label: "Bloom drift speed",
    min: 0,
    max: 480,
    step: 20,
    restart: true,
    say: (v) => `Nutrient blooms drift at ${(v / (8 * 1024)).toFixed(3)} tiles/step`,
  },
  {
    group: "Noisy Patchy Ocean & Trophic Roles",
    key: "hardMargin",
    label: "Predation margin",
    min: 15,
    max: 90,
    step: 3,
    say: (v) => `Harder tissue drains softer foreign cells when Δh > ${v}`,
  },
  {
    group: "Noisy Patchy Ocean & Trophic Roles",
    key: "biteRate",
    label: "Predation bite rate",
    min: 0,
    max: 24,
    step: 1,
    say: (v) => (v === 0 ? "Predation disabled" : `Drain factor ${v}/128 per contact step`),
  },
  {
    group: "Evolution",
    key: "mutRate",
    label: "Mutation rate (/256)",
    min: 0,
    max: 200,
    step: 8,
    say: (v) => `${((v / 256) * 100).toFixed(1)}% of cell divisions tweak 1–2 GRN weights`,
  },
  {
    group: "Evolution",
    key: "mutAmp",
    label: "Mutation step size",
    min: 1,
    max: 20,
    step: 1,
    say: (v) => `±${v} int8 perturbation per mutated weight`,
  },
];
