/**
 * Crystal genes (Cairns-Smith's clay; Schulman and Winfree's tile ribbons). Rules in ./world.ts, observer in
 * ./observer.ts, prose and results in experiments/replicators/clay.md.
 */
import { Genealogy } from '../lineage.ts';
import { Rng } from '../rng.ts';
import type { AssayResult, Condition, LineageView, Sim, SimDef } from '../types.ts';
import { FOUNDER_FAMILY, NREP, Observer, familyOf } from './observer.ts';
import { EVOLVE, FOUNDER, FOUNDER_LAYERS, G, K, NEUTRAL, NOMUT, NREG, type Physics, type Piece, REG, RG, W, World } from './world.ts';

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

  // ------------------------------------------------------------ family view (observer only; changes nothing)
  readonly tree = new Genealogy();
  readonly lineage: LineageView = {
    tree: this.tree,
    counts: () => {
      this.trace();
      const m = new Map<number, number>();
      this.eachLayer((row) => { const f = this.tree.id(familyOf(row)); m.set(f, (m.get(f) ?? 0) + 1); });
      return m;
    },
    traitBins: () => {
      const b = new Array<number>(W + 1).fill(0);
      this.eachLayer((row) => { let n = 0; for (let j = 0; j < W; j++) if (row[j] >= 3) n++; b[n]++; });
      return b;
    },
    traitMean: () => {
      let n = 0, s = 0;
      this.lineage.traitBins().forEach((v, i) => { n += v; s += v * i; });
      return s / n;
    },
    render: (out) => {
      this.trace();
      paintTiles(this.world, out, this.total, (p, i) => {
        const [a, b] = World.core(p);
        if (i < a || i > b) return [0x3a3a42, 1]; // a layer still being laid
        return [this.tree.rgb[this.tree.id(familyOf(p.kinds[i]))], b - a + 1 >= NREP ? 1 : 0.45];
      });
    },
  };

  /** Every complete layer of every replicator (a ribbon with at least NREP complete layers). */
  private eachLayer(f: (row: Int8Array) => void): void {
    for (const p of this.world.pieces) {
      if (!p) continue;
      const [a, b] = World.core(p);
      if (b - a + 1 >= NREP) for (let i = a; i <= b; i++) f(p.kinds[i]);
    }
  }

  /** Give every complete layer's pattern a place in the family tree. A layer is laid on the layer beside it, so a
   *  pattern seen for the first time takes as parent the known pattern next to it (the nearer of the two if both
   *  are known). A ribbon is often a mosaic of patterns, which is why families are per layer, not per ribbon. */
  private trace(): void {
    const tree = this.tree, t = this.world.t;
    tree.node(FOUNDER_FAMILY, null, 0);
    for (const p of this.world.pieces) {
      if (!p) continue;
      const [a, b] = World.core(p);
      let pending: number[] = [];
      for (let i = a; i <= b; i++) if (tree.id(familyOf(p.kinds[i])) < 0) pending.push(i);
      while (pending.length) {
        const rest: number[] = [];
        for (const i of pending) {
          if (tree.id(familyOf(p.kinds[i])) >= 0) continue;
          let best = -1, bestD = 99;
          for (const n of [i - 1, i + 1]) {
            if (n < a || n > b || tree.id(familyOf(p.kinds[n])) < 0) continue;
            let d = 0; for (let j = 0; j < W; j++) if (p.kinds[n][j] !== p.kinds[i][j]) d++;
            if (d < bestD) { bestD = d; best = n; }
          }
          if (best >= 0) tree.node(familyOf(p.kinds[i]), familyOf(p.kinds[best]), t); else rest.push(i);
        }
        // No known neighbour anywhere in the ribbon (it was all replaced between two looks): hang it on the founder.
        if (rest.length === pending.length) tree.node(familyOf(p.kinds[rest[0]]), FOUNDER_FAMILY, t);
        pending = rest;
      }
    }
  }
}

/** Race colours: end-of-run stock orange, founder stock blue. */
const ORIGIN_COL = [0x888888, 0xf59e0b, 0x38bdf8];

/** Paint the tank with each tile in the colour (and brightness) `colour(piece, layer, slot)` gives. */
function paintTiles(world: World, out: Uint8ClampedArray, total: number, colour: (p: Piece, i: number, j: number) => [number, number]): void {
  const w = G * PX, mean = total / NREG;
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
      if (p.kinds[i][j] < 0) continue;
      const c = world.cell(p, i, j), cx = (c % G) * PX, cy = ((c / G) | 0) * PX;
      const [rgb, f] = colour(p, i, j);
      const r = (rgb >> 16) * f, g = ((rgb >> 8) & 255) * f, b = (rgb & 255) * f;
      for (let dy = 0; dy < PX; dy++) for (let dx = 0; dx < PX; dx++) {
        const seam = dx === PX - 1 || dy === PX - 1, o = ((cy + dy) * w + cx + dx) * 4;
        out[o] = seam ? r / 2 : r; out[o + 1] = seam ? g / 2 : g; out[o + 2] = seam ? b / 2 : b; out[o + 3] = 255;
      }
    }
  }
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
  const world = contestWorld(a, b, phys, worldSeed);
  for (let s = 0; s < ASSAY_STEPS; s++) world.step();
  return originShare(world);
}

function contestWorld(a: number[][][], b: number[][][], phys: Physics, worldSeed: number): World {
  const world = new World(worldSeed, phys, true);
  // Alternate which half places first, so neither takes all the first picks of places (a founder-vs-founder null
  // with half `a` always first came out at 0.544 under evolve physics).
  for (let c = 0; c < ASSAY_CHUNKS; c++) {
    if (c % 2 === 0) { world.placeRandom(a[c], 1); world.placeRandom(b[c], 2); }
    else { world.placeRandom(b[c], 2); world.placeRandom(a[c], 1); }
  }
  return world;
}

/** The assay's measure: of the tiles in replicators, the fraction carrying tag 1. */
function originShare(world: World): number {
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

/** The assay's first tank, to watch: tiles painted by origin tag, with the assay's share in the census. */
function race(source: Sim, seed: number): Sim | null {
  const end = (source as ClaySim).world;
  const stock = cutStock(end, new Rng(seed * 7919 + 17), ASSAY_CHUNKS);
  if (!stock.length) return null;
  const world = contestWorld(stock, founderStock(), { ...end.phys, mistake: 0 }, seed * 31 + 1000);
  const obs = new Observer(); obs.attachTo(world);
  const total = world.looseTotal() + world.crystalTotal();
  return {
    w: G * PX, h: G * PX, get t() { return world.t; },
    step: () => world.step(), conserved: () => world.looseTotal() + world.crystalTotal(), digest: () => world.digest(),
    census: () => { const c = obs.census(world); return { replicators: c.replicators, births: c.births, evolvedShare: originShare(world) }; },
    render: (out) => paintTiles(world, out, total, (p, i, j) => { const [a, b] = World.core(p); return [ORIGIN_COL[p.tags[i][j]], b - a + 1 >= NREP ? 1 : 0.45]; }),
  };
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
  headline: { label: 'NEW TILE KINDS PER LAYER', bins: [0x7b8aa8, 0xfde68a, 0xfb923c, 0xef4444, 0xa21caf] },
  movieSteps: MOVIE_STEPS,
  stepsPerFrame: 20,
  create: (seed, condition) => new ClaySim(seed, condition),
  assay,
  race,
  raceSteps: ASSAY_STEPS,
};

export default def;
