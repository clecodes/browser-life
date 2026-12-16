/** Paired clonal transplants. Only the nine outgoing weights of the tested unit change. */
import {
  createFounderGenome, defaultReefConfig, GRN_HID, HID_MAX, HID_MIN, knockoutUnit,
  type Net, netFromGenome, ReefGrowWorld, UNIT_LEN,
} from '../../apps/lab/src/reefgrow/model.ts';
import { observeMatter } from '../../apps/lab/src/reefgrow/observe.ts';
import { CALIBRATION_SEEDS } from './settings.ts';

export const TANK = { gw: 12, gh: 8, copies: 4, steps: 500, seeds: CALIBRATION_SEEDS } as const;
// Range of intact founder biomass across the four tanks. Keep this fixed for all transplants.
export const MARGIN = 38;

export interface Scores {
  intact: number[];
  knockouts: number[][];
}

interface EncodedNet {
  nHid: number;
  genome: number[];
  family: number[];
}

/** Check JSON numbers before typed arrays can silently truncate or wrap them. */
export function decodeNet({ nHid, genome, family }: EncodedNet): Net {
  if (!Number.isInteger(nHid) || nHid < HID_MIN || nHid > HID_MAX ||
      !Array.isArray(genome) || genome.length !== UNIT_LEN * nHid ||
      !genome.every(w => Number.isInteger(w) && w >= -127 && w <= 127) ||
      !Array.isArray(family) || family.length !== nHid ||
      !family.every(f => Number.isInteger(f) && f >= 0 && f < GRN_HID)) {
    throw new Error('malformed sampled network');
  }
  return { nHid, genome: Int8Array.from(genome), family: Uint8Array.from(family) };
}

function biomass(net: Net, seed: number): number {
  const { gw, gh, copies, steps } = TANK;
  const world = new ReefGrowWorld(defaultReefConfig({ gw, gh, seed, mutation: false, grazing: true, swimming: true }));
  for (let i = 0; i < copies; i++) {
    const cell = world.seedCell((i + 0.5) * world.width / copies, world.height - 4 - (i % 2) * 7, net, 1, 16, 4, 8);
    if (!cell) throw new Error('could not seed the assay tank');
  }
  world.stepN(steps);
  const { residual, cellMass } = observeMatter(world);
  if (residual !== 0) throw new Error(`tank seed ${seed}: matter residual ${residual}`);
  return cellMass;
}

export function assay(net: Net): Scores {
  const run = (variant: Net) => TANK.seeds.map(seed => biomass(variant, seed));
  const intact = run(net);
  const knockouts = Array.from({ length: net.nHid }, (_, k) => run(knockoutUnit(net, k)));
  return { intact, knockouts };
}

/** Require a material loss both on average and in at least three paired tanks. */
export function essentialUnits({ intact, knockouts }: Scores, nHid: number): number[] {
  const valid = (values: number[]) => Array.isArray(values) && values.length === TANK.seeds.length &&
    values.every(x => Number.isSafeInteger(x) && x >= 0);
  if (!valid(intact) || !Array.isArray(knockouts) || knockouts.length !== nHid || !knockouts.every(valid)) {
    throw new Error('incomplete or invalid knockout scores');
  }
  const essential: number[] = [];
  for (const [k, scores] of knockouts.entries()) {
    const losses = scores.map((v, i) => intact[i] - v);
    if (losses.filter(x => x > MARGIN).length >= 3 && losses.reduce((a, b) => a + b, 0) > MARGIN * losses.length) {
      essential.push(k);
    }
  }
  return essential;
}

export function founderCheck() {
  const scores = assay(netFromGenome(createFounderGenome()));
  if (Math.max(...scores.intact) - Math.min(...scores.intact) !== MARGIN) {
    throw new Error('intact founder spread changed; check the tank calibration');
  }
  return { ...scores, essential: essentialUnits(scores, GRN_HID) };
}
