// From the repo root: see docs/softroam-2026-11-25/HUNTER-PANEL.md.
import { foundRoam3d, KIND_MOUTH, roam3dWorldPreset, type Roam3dConfig, type Roam3dWorld } from '@bl/softroam3d-ref';
import { roam3dPageConfig } from '../../apps/lab/src/softroam3d/worker-protocol.ts';

// A test imports this file, and that typecheck has no Deno types.
declare const Deno: { args: string[] };

export const seeds = [23301, 23302, 23303, 23304, 23305, 23306];
export const arms = ['full', 'noSteer', 'noDrift', 'corpseHalf'] as const;
export type Arm = typeof arms[number];
export const steps = 24000;
export const every = 100;

export function config(seed: number, arm: Arm): Roam3dConfig {
  const cfg: Roam3dConfig = { ...roam3dPageConfig('tank', seed, false, 'hunt', 'grounds'), groundsDrift: 100 };
  if (arm === 'noSteer') delete cfg.steer;
  if (arm === 'noDrift') delete cfg.groundsDrift;
  if (arm === 'corpseHalf') cfg.corpseOut = 0.5;
  return cfg;
}

export function census(w: Roam3dWorld) {
  w.labelBodies();
  const live = w.liveSlots();
  const { root, kind } = w.cells;
  const mouths = new Set<number>();
  for (const s of live) if (kind[s] === KIND_MOUTH) mouths.add(root[s]);
  let h = 0;
  for (const s of live) if (mouths.has(root[s])) h++;
  const residual = w.residual();
  if (residual !== 0 || w.ccUnconverged !== 0) throw new Error(`step ${w.step}: residual=${residual}, unconverged=${w.ccUnconverged}`);
  return { step: w.step, g: live.length - h, h, residual };
}

if (import.meta.main) {
  const [seedArg, armArg] = Deno.args;
  const seed = Number(seedArg);
  const arm = arms.find(a => a === armArg);
  // Allow the two original L5 runs as separate reference traces. The report only accepts the fresh panel.
  const historical = arm === 'full' && (seed === 50 || seed === 51);
  if (!arm || !(seeds.includes(seed) || historical)) throw new Error('Expected a panel seed and arm, or 50/51 full');
  const cfg = config(seed, arm);
  const founders = roam3dWorldPreset('tank').founders;
  const w = foundRoam3d(cfg, { founders });
  const rows = [census(w)];
  while (w.step < steps) {
    w.advance(every);
    rows.push(census(w));
    if (w.step % 2000 === 0) console.error(seed, arm, w.step);
  }
  console.log(JSON.stringify({ seed, arm, cfg, founders, rows, digest: w.digest() }));
}
