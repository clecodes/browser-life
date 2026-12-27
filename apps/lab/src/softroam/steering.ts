import { foundSoftRoam } from './view.ts';
import { PULSE_IN, PULSE_ONE, softPulseStill, type PatchCycle, type PatchRefill } from './kernel.ts';

export const foodPatterns = {
  original: undefined,
  dense: { first: 1, second: 1, duration: 40 },
  wide: { first: 8, second: 8, duration: 40 },
  mixed: { first: 1, second: 8, duration: 40 },
  short: { first: 1, second: 8, duration: 2000 },
  long: { first: 1, second: 8, duration: 12000 },
  reverse: { first: 8, second: 1, duration: 12000 },
} as const satisfies Record<string, PatchCycle | undefined>;
export type FoodPattern = keyof typeof foodPatterns;

// Two dormant self-connections, subject to the same copy errors as every other weight.
// A and B start at zero. They cannot affect a motor or receive a cue without further mutations.
export function steeringFounder(trace = false) {
  const net = softPulseStill();
  if (trace) net[1] = net[PULSE_IN + 2] = PULSE_ONE - 1;
  return net;
}

// Same closed tank in the page, the climb and the contests. Even at minStore, 25,000 matter can't fill 2,048 slots.
// Single-cell plan. The chase gene receives zero scent. Only the 40 network weights can change.
export function steeringWorld(seed: number, turn: number, mutation: number, trace = false, ground = false, wear = 2000,
  pattern: FoodPattern = 'original', lapse = 0, patchRefill?: PatchRefill, bite?: number) {
  const patchCycle = foodPatterns[pattern];
  const w = foundSoftRoam({
    start: 'grown-specks', seed, size: 64, mut: 0, planMut: 0,
    pulse: true, pulseSpread: 0, pulseMut: mutation, pulseThrust: 1,
    overrides: {
      ...(bite !== undefined && { bite }),
      ...(ground && { pulseGround: true as const }),
      ...(lapse !== 0 && { pulseLapse: lapse }),
      ...(patchCycle && { patchCycle }),
      ...(patchRefill && { patchRefill }),
      maxCells: 2048, pulseTurn: turn, scentIters: 0, foodSpread: 0,
      birthStore: 60, minStore: 15, leakSide: 0.012, life: wear === 0 ? undefined : wear, patchFood: 1000,
      patchRadius: 3, patchEvery: 40, thrustMax: 540, keep: 220,
    },
  });
  if (trace) {
    const net = steeringFounder(true);
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.setPulse(c, net);
  }
  return w;
}
