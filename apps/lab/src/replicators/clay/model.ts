/**
 * Crystal genes (Cairns-Smith's clay; Schulman and Winfree's tile ribbons). Rules in ./world.ts, observer in
 * ./observer.ts, prose and results in experiments/replicators/clay.md.
 */
import { Rng } from '../rng.ts';
import type { AssayResult, Condition, Sim, SimDef } from '../types.ts';
import { NREP, Observer } from './observer.ts';
import { EVOLVE, FOUNDER, FOUNDER_LAYERS, G, K, NEUTRAL, NOMUT, NREG, type Physics, REG, RG, W, World } from './world.ts';

const PX = 4;
const MOVIE_STEPS = 30000;
const ASSAY_STEPS = 8000;
const ASSAY_CHUNKS = 16;
const ASSAY_REPEATS = 3;

export const KIND_COLOURS = ['#e8504a', '#f2b33d', '#4fb3e8', '#7bd85b', '#c77dff', '#ff8fc8'];
const RGB = KIND_COLOURS.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

export function physicsFor(condition: Condition): Physics {
  return condition === 'evolve' ? EVOLVE : condition === 'nomut' ? NOMUT : NEUTRAL;
}

class ClaySim implements Sim {
  readonly w = G * PX;
  readonly h = G * PX;
  readonly world: World;
  readonly obs = new Observer();
  private readonly total: number;
  constructor(seed: number, condition: Condition) {
    this.world = new World(seed, physicsFor(condition));
    this.obs.attachTo(this.world);
    this.total = this.conserved();
  }
  get t() { return this.world.t; }
  step() { this.world.step(); }
  conserved() { return this.world.looseTotal() + this.world.crystalTotal(); }
  digest() { return this.world.digest(); }
  census() { return this.obs.census(this.world); }
  render(out: Uint8ClampedArray) { renderWorld(this.world, out, this.total); }
}

export function renderWorld(world: World, out: Uint8ClampedArray, total: number): void {
  const w = G * PX;
  // Background: dark, faintly lighter where the solution is rich.
  const mean = total / NREG;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const r = ((y / PX / REG) | 0) * RG + ((x / PX / REG) | 0);
    let n = 0; for (let k = 0; k < K; k++) n += world.sol[r * K + k];
    const v = 8 + Math.min(22, ((n * 10) / (mean || 1)) | 0);
    const o = (y * w + x) * 4;
    out[o] = v; out[o + 1] = v; out[o + 2] = v + 4; out[o + 3] = 255;
  }
  for (const p of world.pieces) {
    if (!p) continue;
    for (let i = 0; i < p.kinds.length; i++) for (let j = 0; j < W; j++) {
      const k = p.kinds[i][j];
      if (k < 0) continue;
      const c = world.cell(p, i, j), cx = (c % G) * PX, cy = ((c / G) | 0) * PX;
      const [r, g, b] = RGB[k];
      for (let dy = 0; dy < PX; dy++) for (let dx = 0; dx < PX; dx++) {
        // A darker seam on the far edge of each tile so single tiles read.
        const seam = dx === PX - 1 || dy === PX - 1;
        const o = ((cy + dy) * w + cx + dx) * 4;
        out[o] = seam ? r >> 1 : r; out[o + 1] = seam ? g >> 1 : g; out[o + 2] = seam ? b >> 1 : b; out[o + 3] = 255;
      }
    }
  }
}

/** Assay: grow the condition, cut 16 six-layer chunks from its replicators, set them beside 16 founder chunks in a
 *  fresh tank under the same condition's physics with mistakes off, and measure the share of tiles in replicators
 *  that descend (by template) from the end-of-run half. */
function assay(seed: number, condition: Condition): AssayResult {
  const sim = new ClaySim(seed, condition);
  for (let s = 0; s < MOVIE_STEPS; s++) sim.step();
  const phys = { ...physicsFor(condition), mistake: 0 };
  const ownShare = assayWith(sim.world, phys, seed);
  const crossShare = condition === 'evolve' ? ownShare : assayWith(sim.world, { ...EVOLVE, mistake: 0 }, seed);
  return {
    share: ownShare,
    note: condition === 'evolve' ? `${ASSAY_REPEATS} tanks, evolve physics, mistakes off`
      : `${ASSAY_REPEATS} tanks, own physics, mistakes off; under evolve physics the share is ${crossShare.toFixed(3)}`,
  };
}

/** Cut the stock: random six-layer windows of complete layers from replicators (experimenter's preparation). */
export function cutStock(world: World, rng: Rng, n: number): number[][][] {
  const reps = [];
  for (const p of world.pieces) {
    if (!p) continue;
    const [a, b] = World.core(p);
    if (b - a + 1 >= Math.max(NREP, FOUNDER_LAYERS)) reps.push({ p, a, b });
  }
  const chunks: number[][][] = [];
  if (!reps.length) return chunks;
  for (let c = 0; c < n; c++) {
    const { p, a, b } = reps[rng.int(reps.length)];
    const start = a + rng.int(b - a + 2 - FOUNDER_LAYERS);
    const chunk: number[][] = [];
    for (let i = start; i < start + FOUNDER_LAYERS; i++) chunk.push(Array.from(p.kinds[i]));
    chunks.push(chunk);
  }
  return chunks;
}

/** Sixteen founder ribbons, as stock. */
export function founderStock(): number[][][] {
  const founder: number[][] = [];
  for (let i = 0; i < FOUNDER_LAYERS; i++) founder.push(FOUNDER);
  return Array.from({ length: ASSAY_CHUNKS }, () => founder);
}

/** One assay tank: stock `a` (tag 1) and stock `b` (tag 2), placed alternately, run with `phys`. Returns the share
 *  of tagged tiles in replicators that carry tag 1. */
export function contest(a: number[][][], b: number[][][], phys: Physics, worldSeed: number): number {
  const world = new World(worldSeed, phys, true);
  // Alternate which half places first, so neither takes all the first picks of places (a founder-vs-founder null
  // with half `a` always first came out at 0.544 under evolve physics).
  for (let c = 0; c < ASSAY_CHUNKS; c++) {
    if (c % 2 === 0) { world.placeRandom(a[c], 1); world.placeRandom(b[c], 2); }
    else { world.placeRandom(b[c], 2); world.placeRandom(a[c], 1); }
  }
  for (let s = 0; s < ASSAY_STEPS; s++) world.step();
  let mine = 0, all = 0;
  for (const p of world.pieces) {
    if (!p) continue;
    const [lo, hi] = World.core(p);
    if (hi - lo + 1 < NREP) continue;
    for (let i = 0; i < p.kinds.length; i++) for (let j = 0; j < W; j++) {
      if (p.kinds[i][j] < 0) continue;
      all++; if (p.tags[i][j] === 1) mine++;
    }
  }
  return all ? mine / all : 0.5;
}

export function assayWith(end: World, phys: Physics, seed: number): number {
  let sum = 0;
  for (let rep = 0; rep < ASSAY_REPEATS; rep++) {
    const rng = new Rng(seed * 7919 + rep * 104729 + 17);
    const stock = cutStock(end, rng, ASSAY_CHUNKS);
    if (!stock.length) return NaN; // nothing to plant (extinct, or no ribbon long enough): no contest, not a tie
    sum += contest(stock, founderStock(), phys, seed * 31 + rep + 1000);
  }
  return sum / ASSAY_REPEATS;
}

const def: SimDef = {
  key: 'clay',
  title: 'Crystal genes',
  summary: 'Crystal ribbons of six kinds of tile sit in a tank of loose tiles. Each new layer is laid tile by tile on a ribbon end, each tile sticking best where it matches the tile beneath, so the cross-ways pattern repeats, now and then with a wrong tile that stays. Ribbons multiply only by snapping in two; which kinds a pattern uses, and how well its neighbours bond, set how fast it grows from a closed, shared supply.',
  legend: [
    ...KIND_COLOURS.map((colour, k) => ({ colour, label: `tile kind ${k}${k < 3 ? ' (in the founder pattern)' : ' (not in the founder pattern)'}` })),
    { colour: '#161618', label: 'solution (lighter = more loose tiles)' },
  ],
  traits: ['newKinds', 'sideBond', 'kindsUsed'],
  movieSteps: MOVIE_STEPS,
  stepsPerFrame: 20,
  create: (seed, condition) => new ClaySim(seed, condition),
  assay,
};

export default def;
