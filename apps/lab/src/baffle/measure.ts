import {
  BaffleWorld, COMB_COLLECTOR, COMB_NEIGHBOR, CUP_COLLECTOR, CUP_NEIGHBOR,
  DAM_CORE, GAP_SITE, HEIGHT, WIDTH, site,
} from "./kernel.ts";

export const ASSAY_DURATION = 260;
const PICKS = [CUP_COLLECTOR, CUP_NEIGHBOR, COMB_COLLECTOR, COMB_NEIGHBOR];

export function assaySummary(world: BaffleWorld, supply: readonly number[]) {
  return {
    step: world.step,
    gapFlux: world.flow.fluxX[GAP_SITE],
    cupCollectorIntake: world.intake[CUP_COLLECTOR],
    cupNeighborIntake: world.intake[CUP_NEIGHBOR],
    combCollectorIntake: world.intake[COMB_COLLECTOR],
    combNeighborIntake: world.intake[COMB_NEIGHBOR],
    cupNeighborSupply: supply[1],
    combNeighborSupply: supply[3],
    residual: world.matterResidual(),
  };
}

export function accumulateSupply(world: BaffleWorld, supply: number[]): void {
  for (let n = 0; n < PICKS.length; n++) supply[n] += world.food[PICKS[n]];
}

export function runAssay(seed: number, uniform: boolean, gapOpen: boolean) {
  const world = new BaffleWorld({ preset: "assay", seed, uniform, gapOpen });
  const supply = [0, 0, 0, 0];
  for (let step = 0; step < ASSAY_DURATION; step++) {
    world.tick();
    accumulateSupply(world, supply);
  }
  return assaySummary(world, supply);
}

export function damSummary(world: BaffleWorld) {
  return {
    coreStore: world.store[DAM_CORE],
    coreFood: world.food[DAM_CORE],
    fractures: world.fractures,
    survivors: world.active.length,
    residual: world.matterResidual(),
  };
}

const ADJACENT = [1, WIDTH, -1, -WIDTH];
export interface Body {
  count: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function bodies(world: BaffleWorld): Body[] {
  const seen = new Uint8Array(WIDTH * HEIGHT);
  const result: Body[] = [];
  for (const i of world.active) {
    if (seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    const body = { count: 0, minX: WIDTH, maxX: 0, minY: HEIGHT, maxY: 0 };
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % WIDTH;
      const y = (j / WIDTH) | 0;
      body.count++;
      body.minX = Math.min(body.minX, x);
      body.maxX = Math.max(body.maxX, x);
      body.minY = Math.min(body.minY, y);
      body.maxY = Math.max(body.maxY, y);
      for (let d = 0; d < 4; d++) {
        const n = j + ADJACENT[d];
        if ((world.bonds[j] & (1 << d)) && !seen[n]) {
          stack.push(n);
          seen[n] = 1;
        }
      }
    }
    result.push(body);
  }
  return result.sort((a, b) => b.count - a.count || a.minX - b.minX || a.minY - b.minY);
}

export function census(world: BaffleWorld, components: readonly Body[]) {
  const genotypes = new Map<number, number>();
  const quarters = [0, 0, 0, 0];
  let livingDepth = 0;
  let bonded = 0;
  for (const i of world.active) {
    const genome = world.genome[i];
    genotypes.set(genome, (genotypes.get(genome) ?? 0) + 1);
    quarters[Math.floor((i % WIDTH) * 4 / WIDTH)]++;
    livingDepth += world.depth[i];
    if (world.bonds[i]) bonded++;
  }
  const count = world.active.length;
  const dominant = [...genotypes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return {
    step: world.step,
    direction: world.flow.direction,
    count,
    births: world.births,
    deaths: world.deaths,
    fractures: world.fractures,
    drifts: world.drifts,
    maximumDepth: world.maximumDepth,
    meanLivingDepth: count ? livingDepth / count : 0,
    meanParentBirthAge: world.births ? world.birthAgeSum / world.births : 0,
    oldestLineStepsPerGeneration: world.maximumDepth ? world.step / world.maximumDepth : 0,
    genotypes: genotypes.size,
    dominantGenome: dominant?.[0] ?? 0,
    dominantShare: dominant ? dominant[1] / count : 0,
    bonded,
    largestBody: components[0]?.count ?? 0,
    quarters,
    matterResidual: world.matterResidual(),
  };
}

// Read food on free sites within eight cells of the two ends of a structure.
// A matched uniform rerun shares initial matter, recycling, tide and RNG.
export function supplyProbe(world: BaffleWorld, components: readonly Body[]) {
  const eligible = components.filter((body) => body.count >= 8).slice(0, 8);
  if (!eligible.length || world.flow.uniform) return [];
  const shaped = world.probeFood(64, false);
  const uniform = world.probeFood(64, true);
  const measure = (x1: number, x2: number, body: Body) => {
    let n = 0;
    let actual = 0;
    let flat = 0;
    let neighbors = 0;
    for (let x = Math.max(1, x1); x <= Math.min(WIDTH - 2, x2); x++) {
      for (let y = body.minY; y <= body.maxY; y++) {
        const i = site(x, y);
        if (world.genome[i]) {
          neighbors++;
          continue;
        }
        n++;
        actual += shaped[i];
        flat += uniform[i];
      }
    }
    return { sites: n, neighbors, shaped: n ? actual / n : 0, uniform: n ? flat / n : 0 };
  };
  return eligible.map((body) => {
    const left = measure(body.minX - 8, body.minX - 1, body);
    const right = measure(body.maxX + 1, body.maxX + 8, body);
    return {
      ...body,
      upstream: world.flow.direction > 0 ? left : right,
      downstream: world.flow.direction > 0 ? right : left,
    };
  });
}
