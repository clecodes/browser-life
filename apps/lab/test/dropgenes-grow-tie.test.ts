import { describe, expect, it } from 'vitest';
import { DG_SCALE, DropGenesKernel, defaultDropGenesConfig, dgHash32, dgMulStochQ16, type DgGrowKind, type DropGenesConfig } from '../src/dropgenes/kernel.ts';

/**
 * The tie of docs/droplet-genes-grow-2026-11-22/PLAN.md section 3, in lockstep: a GROW world with gain 0, loss 0
 * and no accessory copy is today's one-gene world with its parasite, step for step, in A, F, W and both columns
 * of T (old T[2 * tile + s] against new T[7 * tile + s], s = 0, 1), with every slot entry zero throughout.
 * Raw digests are not compared: the GROW digest hashes the five empty columns too.
 *
 * The payoff strength is on (1/4) in the GROW world: with no accessory copy every payoff term must be zero.
 */
const MENU: readonly DgGrowKind[] = ['keeper', 'builder', 'hoarder', 'none', 'none'];
/** Stage 0a's regime: fuel only, 64 sites, mutPar 1e-5 (PLAN.md, "Stage 0a: commands"). */
const FUEL_ONLY = { diffT: 0.1, diffF: 0.6, diffA: 0.44 } as const;

function pair(size: number, ov: Partial<DropGenesConfig>): { old: DropGenesKernel; grow: DropGenesKernel } {
  const base = { width: size, height: size, genes: 1, ...ov };
  const old = new DropGenesKernel(defaultDropGenesConfig(base));
  const grow = new DropGenesKernel(defaultDropGenesConfig({ ...base, growKinds: MENU, growStrength: 1 / 4, growGain: 0, growLoss: 0 }));
  // The runner's founders: a grid of spots of radius 3, 16 tiles apart, two copies of the gene per wall tile.
  const gridN = Math.floor(size / 16);
  for (const w of [old, grow]) {
    for (let gy = 0; gy < gridN; gy++) {
      for (let gx = 0; gx < gridN; gx++) w.seedDroplet(Math.floor(((gx + 0.5) / gridN) * size), Math.floor(((gy + 0.5) / gridN) * size), 3);
    }
  }
  const a = old.seedTemplates(2, 0.125, 0);
  const b = grow.seedGrow(2, [0], 0.125);
  expect(b.tiles).toBe(a);
  expect(b.shortTiles).toBe(0);
  return { old, grow };
}

/** Throws at the first tile where the two worlds differ. */
function same(old: DropGenesKernel, grow: DropGenesKernel, step: number): void {
  const n = old.nTiles;
  for (let i = 0; i < n; i++) {
    if (old.A[i] !== grow.A[i] || old.F[i] !== grow.F[i] || old.W[i] !== grow.W[i]) {
      throw new Error(`step ${step} tile ${i}: A ${old.A[i]}/${grow.A[i]} F ${old.F[i]}/${grow.F[i]} W ${old.W[i]}/${grow.W[i]}`);
    }
    if (old.T[2 * i] !== grow.T[7 * i] || old.T[2 * i + 1] !== grow.T[7 * i + 1]) {
      throw new Error(`step ${step} tile ${i}: core ${old.T[2 * i]}/${grow.T[7 * i]} parasite ${old.T[2 * i + 1]}/${grow.T[7 * i + 1]}`);
    }
    for (let s = 2; s < 7; s++) if (grow.T[7 * i + s] !== 0) throw new Error(`step ${step} tile ${i}: slot species ${s} holds ${grow.T[7 * i + s]}`);
  }
}

interface Seen { parasiteTiles: number; bothPresent: [number, number]; clipped: [number, number] }

/**
 * What the coming step's copying will meet, read from the old world before the step: tiles with core and
 * parasite both present after decay, by the service order drawn (hash 540 % 2), and of those the tiles where
 * the two groups together want more births than there are free sites, so that the order decides who is clipped.
 */
function look(old: DropGenesKernel, seen: Seen): void {
  const p = old.p;
  const step = old.stepCount + 1;
  for (let i = 0; i < old.nTiles; i++) {
    if (old.T[2 * i + 1] === 0) continue;
    seen.parasiteTiles++;
    const after = [0, 1].map((s) => {
      const t = old.T[2 * i + s];
      return t - Math.min(t, dgMulStochQ16(t, p.kDecTQ16, dgHash32(p.seed, step, i, 500 + s)));
    });
    if (after[0] === 0 || after[1] === 0) continue;
    const wc = old.W[i] > DG_SCALE ? DG_SCALE : old.W[i];
    const cap = Math.imul(wc, p.capPerTile) >>> 10;
    const tot = after[0] + after[1];
    if (cap <= tot) continue;
    const free0 = cap - tot;
    const order = dgHash32(p.seed, step, i, 540) % 2;
    seen.bothPresent[order]++;
    const want0 = dgMulStochQ16(after[0], Math.floor((p.kRepQ16 * free0) / cap), dgHash32(p.seed, step, i, 520));
    const want1 = dgMulStochQ16(after[1], Math.floor((p.kRepParQ16 * free0) / cap), dgHash32(p.seed, step, i, 521));
    if (want0 > 0 && want1 > 0 && want0 + want1 > free0) seen.clipped[order]++;
  }
}

function lockstep(size: number, ov: Partial<DropGenesConfig>, steps: number): Seen {
  const { old, grow } = pair(size, ov);
  const seen: Seen = { parasiteTiles: 0, bothPresent: [0, 0], clipped: [0, 0] };
  const total = old.totalMatter();
  expect(grow.totalMatter()).toBe(total);
  same(old, grow, 0);
  for (let t = 1; t <= steps; t++) {
    look(old, seen);
    old.step();
    grow.step();
    same(old, grow, t);
    if (grow.totalMatter() !== total) throw new Error(`matter changed at step ${t}`);
  }
  // The GROW world's own tallies agree: nothing was ever born, gained or lost in a slot.
  for (let s = 2; s < 7; s++) {
    expect(grow.growBirths[s]).toBe(0);
    expect(grow.growGained[s]).toBe(0);
    expect(grow.growLost[s]).toBe(0);
  }
  expect(grow.growBirths[0]).toBeGreaterThan(0);
  return seen;
}

describe('droplet genes GROW: lockstep tie to the one-gene world with its parasite (PLAN.md section 3)', () => {
  it.each([
    ['stage 0a GATED_PAR, seed 1', { seed: 1, gated: true }],
    ['stage 0a GATED_PAR, seed 2', { seed: 2, gated: true }],
    ['the same ungated, seed 1', { seed: 1, gated: false }],
  ] as [string, Partial<DropGenesConfig>][])('%s: equal after every one of 2,500 steps', (_name, ov) => {
    const seen = lockstep(64, { capPerTile: 64, mutPar: 1e-5, ...FUEL_ONLY, ...ov }, 2500);
    // Not a vacuous tie: parasites appeared and were copied beside the core under both service orders, and under
    // each order there were tiles where the two together wanted more births than there were free sites.
    // (Seen on these three cases: 385,000 to 2,965,000 tile-steps with a parasite, 20,000 to 80,000 with both
    // present under each order, 11 to 91 clipped under each order.)
    expect(seen.parasiteTiles).toBeGreaterThan(100_000);
    expect(seen.bothPresent[0]).toBeGreaterThan(10_000);
    expect(seen.bothPresent[1]).toBeGreaterThan(10_000);
    expect(seen.clipped[0]).toBeGreaterThanOrEqual(10);
    expect(seen.clipped[1]).toBeGreaterThanOrEqual(10);
  }, 3_600_000);

  it.each([
    ['gated, seed 1', { seed: 1, gated: true }],
    ['ungated, seed 2', { seed: 2, gated: false }],
  ] as [string, Partial<DropGenesConfig>][])('a crowded world (16 sites, kRep 0.5, parasite origin 1e-3), %s: equal after every one of 3,000 steps, with the order deciding clipped births', (_name, ov) => {
    const seen = lockstep(32, { capPerTile: 16, mutPar: 1e-3, kRep: 0.5, ...FUEL_ONLY, ...ov }, 3000);
    expect(seen.bothPresent[0]).toBeGreaterThan(5000);
    expect(seen.bothPresent[1]).toBeGreaterThan(5000);
    // Tiles where pool and parasite together wanted more births than free sites, under each order (seen: 219 to 310).
    expect(seen.clipped[0]).toBeGreaterThan(200);
    expect(seen.clipped[1]).toBeGreaterThan(200);
  }, 3_600_000);
});
