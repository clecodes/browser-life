import { type ChaseConfig, probeConfig } from './kernel.ts'

/** The page default: the probe's world, tuned by eye on 2026-12-02 for moving fronts. */
export function tunedConfig(): ChaseConfig {
  return {
    ...probeConfig(), seed: 1, n: 256, nut0: 48,
    sight: 6, hMove: 8, hPasses: 2, win2: 6, upHunter: 12, gMove: 1, rotDen: 600,
  }
}
