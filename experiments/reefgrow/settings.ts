/**
 * Settings for the growable-network Reef study. Calibrated on seeds 1-4 only, then frozen in
 * docs/reef-growable-network-2026-11-21/PLAN.md before any run on a seed above 12.
 * Pure data and pure functions: no Deno APIs, so tests can import it.
 */

import type { ReefConfig } from '../../apps/lab/src/reefgrow/model.ts';

/** Seeds this world has been seen on (tuning and the seed 5-12 confirmation). */
export const SEEN_MAX_SEED = 12;
export const CALIBRATION_SEEDS = [1, 2, 3, 4] as const;
export const CONFIRM_SEEDS = [13, 14, 15, 16, 17, 18, 19, 20] as const;

export const WORLD = { gw: 40, gh: 20, founders: 24 } as const;
export const STEPS = 200_000;
export const CENSUS = 1_000;
/** Steps at which networks are sampled for the knockout assay. */
export const CHECKPOINTS = [0, 50_000, 100_000, 150_000, 200_000] as const;
/** Networks sampled per checkpoint. */
export const SAMPLES = 6;

/** Structural mutation: probability per division of one duplication, and of one deletion. */
export const DUP_RATE = 0.005;
export const DEL_RATE = 0.005;
/** Upkeep per hidden unit per step in the costed arms (zero at six units). */
export const E_HIDDEN = 0.003;

/** Every arm runs the confirmation's GRAZE_FULL condition. */
const GRAZE_FULL: Partial<ReefConfig> = { shadows: true, gravity: true, bonds: true, grazing: true, swimming: true };

export interface Arm {
  name: string;
  /** Which network of a sampled cell goes to the assay. */
  sample: 'expressed' | 'shadow';
  overrides: Partial<ReefConfig>;
}

export function arms(dupRate = DUP_RATE, delRate = DEL_RATE, eHidden = E_HIDDEN): Arm[] {
  return [
    // The live world: the network a cell expresses mutates, duplicates and deletes. A shadow rides along unexpressed.
    { name: 'LIVE', sample: 'expressed', overrides: { ...GRAZE_FULL, mutation: true, shadow: true, dupRate, delRate } },
    // The twin: every cell expresses the founder's network; its shadow mutates, duplicates and deletes.
    { name: 'TWIN', sample: 'shadow', overrides: { ...GRAZE_FULL, mutation: false, shadow: true, dupRate, delRate } },
    // The same pair with a cost per hidden unit (on the expressed network in the live world, on the shadow in the twin).
    { name: 'LIVE_COST', sample: 'expressed', overrides: { ...GRAZE_FULL, mutation: true, shadow: true, dupRate, delRate, eHidden } },
    { name: 'TWIN_COST', sample: 'shadow', overrides: { ...GRAZE_FULL, mutation: false, shadow: true, costOnShadow: true, dupRate, delRate, eHidden } },
    // The frozen world: six units for ever (rates 0). Equal to the frozen kernel step for step.
    { name: 'FIXED', sample: 'expressed', overrides: { ...GRAZE_FULL, mutation: true } },
  ];
}

/** Small generator for sampling and tank layout. Never the world's PRNG, so observing changes nothing. */
export function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s;
  };
}

/** `k` distinct indices out of `n`, in draw order (partial Fisher-Yates). Fewer when n < k. */
export function pickIndices(n: number, k: number, next: () => number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < Math.min(k, n); i++) {
    const j = i + (next() % (n - i));
    [idx[i], idx[j]] = [idx[j], idx[i]];
    out.push(idx[i]);
  }
  return out;
}
