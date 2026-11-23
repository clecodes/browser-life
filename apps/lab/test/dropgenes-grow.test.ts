import { describe, expect, it } from 'vitest';
import {
  DG_GROW_MAX_SLOTS,
  DG_MAX_SPECIES,
  DG_SCALE,
  DropGenesKernel,
  defaultDropGenesConfig,
  dgGrowDealShare,
  dgGrowKindNames,
  dgGrowSpecies,
  dgGrowTables,
  dgHash32,
  dgMulStochQ16,
  packDropGenesParams,
  type DgGrowKind,
  type DropGenesConfig,
} from '../src/dropgenes/kernel.ts';

/**
 * GROW (accessory genes): docs/droplet-genes-grow-2026-11-22/PLAN.md and DESIGN.md. Seeds 1 to 4 only.
 * The tie to today's one-gene world is in dropgenes-grow-tie.test.ts.
 */

const MENU: readonly DgGrowKind[] = ['keeper', 'builder', 'hoarder', 'none', 'none'];
// Species: 0 core, 1 parasite, 2 keeper, 3 builder, 4 hoarder, 5 decoyA, 6 decoyB.
const CORE = 0;
const PAR = 1;
const KEEPER = 2;
const BUILDER = 3;
const HOARDER = 4;
const DECOY_A = 5;
const DECOY_B = 6;

/** Everything that moves wall or soluble matter switched off, so one rule can be read at a time. */
const still: Partial<DropGenesConfig> = {
  width: 16, height: 16, seed: 3, kLight: 0, kDeg: 0, kSyn: 0, mobility: 0, diffW: 0, noiseAmp: 0, diffF: 0, diffA: 0, kDecT: 0, diffT: 0, kRep: 0,
};
function bare(ov: Partial<DropGenesConfig>): DropGenesKernel {
  const k = new DropGenesKernel(defaultDropGenesConfig({ ...still, genes: 1, growKinds: MENU, ...ov }));
  k.A.fill(0);
  k.F.fill(0);
  return k;
}
/** Tiles on a 4-spaced lattice: their 3x3 patches and hop targets never overlap. */
function lattice(k: DropGenesKernel): number[] {
  const out: number[] = [];
  for (let y = 1; y < k.cfg.height; y += 4) for (let x = 1; x < k.cfg.width; x += 4) out.push(y * k.cfg.width + x);
  return out;
}
function perSpecies(k: DropGenesKernel): number[] {
  const S = k.p.species;
  const out = new Array<number>(S).fill(0);
  for (let i = 0; i < k.nTiles; i++) for (let s = 0; s < S; s++) out[s] += k.T[i * S + s];
  return out;
}
/** A small GROW world with three founder spots carrying the listed species, two copies each per wall tile. */
function world(ov: Partial<DropGenesConfig>, founders: readonly number[] = [CORE]): DropGenesKernel {
  const k = new DropGenesKernel(defaultDropGenesConfig({ width: 32, height: 32, seed: 2, genes: 1, growKinds: MENU, ...ov }));
  k.seedDroplet(8, 8, 3);
  k.seedDroplet(24, 8, 3);
  k.seedDroplet(16, 24, 3);
  k.seedGrow(2, founders, 0.125);
  return k;
}
const ALL_KINDS = [CORE, KEEPER, BUILDER, HOARDER, DECOY_A, DECOY_B];

describe('droplet genes GROW: keys, layout and refusals', () => {
  it('is off by default: the default configuration has no GROW key and packs to GROW off', () => {
    const cfg = defaultDropGenesConfig({ genes: 1 });
    for (const key of ['growKinds', 'growStrength', 'growGain', 'growLoss', 'growNeutral']) expect(key in cfg).toBe(false);
    const p = packDropGenesParams(cfg);
    expect(p.growSlots).toBe(0);
    expect(p.growSQ10).toBe(0);
    expect(p.growGainQ16).toBe(0);
    expect(p.growLossQ16).toBe(0);
    expect([p.growKeeper, p.growBuilder, p.growHoarder]).toEqual([-1, -1, -1]);
    expect(p.species).toBe(2);
    expect(packDropGenesParams(defaultDropGenesConfig({ genes: 0 })).species).toBe(0);
    expect(packDropGenesParams(defaultDropGenesConfig({ genes: 4 })).species).toBe(5);
    expect(packDropGenesParams(defaultDropGenesConfig({ genes: 2, ladderLevels: 5 })).species).toBe(10);
    const k = new DropGenesKernel(cfg);
    expect(k.growBirths.length).toBe(0);
    expect(() => k.seedGrow(2, [0])).toThrow(/growKinds/);
  });

  it('layout: the core at 0, the parasite at 1 where it is today, the slots at 2 up; rates and strength in fixed point', () => {
    const p = packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 1 / 8, growGain: 1 / 4096, growLoss: 1 / 64 }));
    expect(p.species).toBe(7);
    expect(p.genes).toBe(1);
    expect(p.growSlots).toBe(5);
    expect([p.growKeeper, p.growBuilder, p.growHoarder]).toEqual([2, 3, 4]);
    expect(p.growSQ10).toBe(128);
    expect(p.growGainQ16).toBe(16);
    expect(p.growLossQ16).toBe(1024);
    expect(p.growNeutral).toBe(0);
    const r2 = packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 1 / 4, growGain: 1 / 16384, growLoss: 1 / 256 }));
    expect([r2.growSQ10, r2.growGainQ16, r2.growLossQ16]).toEqual([256, 4, 256]);
    expect(packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 1 / 16 })).growSQ10).toBe(64);
    expect(packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 0.5 })).growSQ10).toBe(512);
    // Any order of the menu: the paying kinds are found by name.
    const other = packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: ['none', 'hoarder', 'keeper'] }));
    expect([other.species, other.growKeeper, other.growBuilder, other.growHoarder]).toEqual([5, 4, -1, 3]);
    expect(dgGrowKindNames(MENU)).toEqual(['core', 'keeper', 'builder', 'hoarder', 'decoyA', 'decoyB']);
    expect(dgGrowKindNames(['none', 'hoarder', 'none'])).toEqual(['core', 'decoyA', 'hoarder', 'decoyB']);
    expect([0, 1, 2, 5].map(dgGrowSpecies)).toEqual([0, 2, 3, 6]);
    // dgGrowTables is what packDropGenesParams uses.
    expect(dgGrowTables(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 1 / 8 })).growSQ10).toBe(128);
  });

  it('neutral twin: the strength is read as 0 and everything else is kept', () => {
    const live = packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 1 / 4, growGain: 1 / 4096, growLoss: 1 / 64 }));
    const twin = packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 1 / 4, growGain: 1 / 4096, growLoss: 1 / 64, growNeutral: true }));
    expect(twin.growSQ10).toBe(0);
    expect(twin.growNeutral).toBe(1);
    expect({ ...twin, growSQ10: live.growSQ10, growNeutral: 0 }).toEqual(live);
  });

  it('refusals (DESIGN.md section 8)', () => {
    const bad = (ov: Partial<DropGenesConfig>) => () => packDropGenesParams(defaultDropGenesConfig({ genes: 1, ...ov }));
    expect(bad({ growKinds: MENU, linked: true })).toThrow(/linked/);
    expect(bad({ growKinds: MENU, ladderLevels: 5 })).toThrow(/ladderLevels/);
    expect(bad({ growKinds: MENU, genes: 2 })).toThrow(/genes = 1/);
    expect(bad({ growKinds: MENU, genes: 0 })).toThrow(/genes = 1/);
    expect(bad({ growKinds: new Array<DgGrowKind>(16).fill('none') })).toThrow(/above 15/);
    expect(bad({ growKinds: new Array<DgGrowKind>(15).fill('none') })).not.toThrow();
    expect(packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: new Array<DgGrowKind>(15).fill('none') })).species).toBe(DG_MAX_SPECIES);
    expect(DG_GROW_MAX_SLOTS).toBe(15);
    expect(bad({ growKinds: [] })).toThrow(/growKinds/);
    expect(bad({ growKinds: 'keeper' as unknown as DgGrowKind[] })).toThrow(/growKinds/);
    expect(bad({ growKinds: ['keeper', 'none', 'keeper'] })).toThrow(/keeper twice/);
    expect(bad({ growKinds: ['builder', 'builder'] })).toThrow(/builder twice/);
    expect(bad({ growKinds: ['hoarder', 'hoarder'] })).toThrow(/hoarder twice/);
    expect(bad({ growKinds: ['none', 'none', 'none'] })).not.toThrow(); // decoys may repeat
    expect(bad({ growKinds: ['light' as DgGrowKind] })).toThrow(/Invalid growKinds entry/);
    expect(bad({ growKinds: MENU, growGain: 1e-6 })).toThrow(/resolution/); // would round to no gain at all
    expect(bad({ growKinds: MENU, growLoss: 1e-6 })).toThrow(/resolution/);
    expect(bad({ growKinds: MENU, growGain: 1 / 65536, growLoss: 1 / 65536 })).not.toThrow();
    expect(bad({ growKinds: MENU, growGain: -0.1 })).toThrow(/growGain/);
    expect(bad({ growKinds: MENU, growGain: 1.5 })).toThrow(/growGain/);
    expect(bad({ growKinds: MENU, growLoss: 2 })).toThrow(/growLoss/);
    expect(bad({ growKinds: MENU, growStrength: 0.51 })).toThrow(/growStrength/);
    expect(bad({ growKinds: MENU, growStrength: -0.1 })).toThrow(/growStrength/);
    expect(bad({ growKinds: MENU, growStrength: Number.NaN })).toThrow(/growStrength/);
    expect(bad({ growKinds: MENU, growNeutral: 1 as unknown as boolean })).toThrow(/growNeutral/);
    for (const ov of [{ growStrength: 0.1 }, { growGain: 0.01 }, { growLoss: 0.01 }, { growNeutral: true }, { growNeutral: false }, { growStrength: 0 }]) {
      expect(bad(ov)).toThrow(/need growKinds/);
    }
    // The plan's four rates are exact in 65,536ths.
    for (const r of [1 / 4096, 1 / 64, 1 / 16384, 1 / 256]) expect(Number.isInteger(r * 65536)).toBe(true);
  });

  it('bounds: at the largest settings every payoff rate stays in [0, 65536], every product is exact, and no hash channel range overlaps', () => {
    const p = packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: MENU, growStrength: 0.5, kDeg: 1, diffF: 1, kSyn: 10, geneSat: 1024 }));
    expect([p.growSQ10, p.kDegQ16, p.diffFQ16]).toEqual([512, 65536, 65536]);
    // Function is at most 1024 (floor(1024 * min(copies, sat) / sat)), so red = (strength * function) >>> 10 is at most 512.
    const redMax = (p.growSQ10 * 1024) >>> 10;
    expect(redMax).toBe(512);
    // rate * red is at most 2^16 * 2^9 = 2^25: inside Math.imul's exact range.
    expect(Math.imul(65536, redMax)).toBe(65536 * 512);
    expect(65536 * 512).toBe(2 ** 25);
    // Keeper and hoarder: between half the rate and the rate. Builder: capped where it was.
    expect(p.kDegQ16 - (Math.imul(p.kDegQ16, redMax) >>> 10)).toBe(32768);
    expect(p.diffFQ16 - (Math.imul(p.diffFQ16, redMax) >>> 10)).toBe(32768);
    expect(Math.min(65536, 65536 + (Math.imul(65536, redMax) >>> 10))).toBe(65536);
    // The deal's numerator at the largest births (a tile's sites) and counts (the world's matter) is exact in a double.
    expect(Number.isSafeInteger(4096 * (2 ** 30 - 1) + 2 ** 30)).toBe(true);
    // Channels with 15 slots (17 species): decay 500..516, births 520 and 521, order 540, shuffle 542..556,
    // origin 560 and 561, gain and loss 570..586, gain slot 590, hops 600..616, shares 620..636.
    const S = packDropGenesParams(defaultDropGenesConfig({ genes: 1, growKinds: new Array<DgGrowKind>(15).fill('none') })).species;
    expect(S).toBe(17);
    const ranges: [number, number][] = [[500, 500 + S - 1], [520, 521], [540, 540], [542, 541 + (S - 2)], [560, 561], [570, 570 + S - 1], [590, 590], [600, 600 + S - 1], [620, 620 + S - 1]];
    ranges.forEach(([lo, hi], i) => {
      expect(hi).toBeGreaterThanOrEqual(lo);
      if (i > 0) expect(lo).toBeGreaterThan(ranges[i - 1][1]);
    });
    // In the kernel: a keeper at full function and strength 1/2 halves a decay rate of 1, exactly.
    const k = bare({ kDeg: 1, growStrength: 0.5 });
    const [a, b] = lattice(k);
    k.W[a] = 1000;
    k.W[b] = 1000;
    k.T[a * 7 + KEEPER] = 2;
    k.step();
    expect([k.W[a], k.W[b]]).toEqual([500, 0]);
  });

  it('seeding is by species: seedGrow conserves matter, never seeds the parasite, and seedTemplates refuses a GROW world', () => {
    const k = new DropGenesKernel(defaultDropGenesConfig({ width: 32, height: 32, genes: 1, growKinds: MENU }));
    k.seedDroplet(8, 8, 3);
    const before = k.totalMatter();
    const r = k.seedGrow(2, [CORE, KEEPER, DECOY_B]);
    expect(r.tiles).toBeGreaterThan(0);
    expect(r).toEqual({ tiles: r.tiles, copies: 6 * r.tiles, shortTiles: 0, shortCopies: 0 });
    expect(k.totalMatter()).toBe(before);
    expect(perSpecies(k)).toEqual([2 * r.tiles, 0, 2 * r.tiles, 0, 0, 0, 2 * r.tiles]);
    expect(() => k.seedTemplates(2)).toThrow(/seedGrow/);
    expect(() => k.seedGrow(2, [PAR])).toThrow(/Invalid species/);
    expect(() => k.seedGrow(2, [7])).toThrow(/Invalid species/);
    expect(() => k.seedGrow(2, [CORE, CORE])).toThrow(/twice/);
    expect(() => k.seedGrow(2, [])).toThrow(/at least one/);
    expect(() => k.seedGrow(-1, [CORE])).toThrow(/non-negative/);
    expect(() => k.seedGrow(2, [CORE], 0.125, { tiles: [k.nTiles] })).toThrow(/Invalid tile/);
  });

  it('seeding chosen tiles (stage 0c): only listed tiles with wall are seeded; a tile short of matter gets a whole smaller set', () => {
    const k = new DropGenesKernel(defaultDropGenesConfig({ width: 32, height: 32, genes: 1, growKinds: MENU }));
    k.seedDroplet(8, 8, 3);
    const walled: number[] = [];
    for (let i = 0; i < k.nTiles; i++) if (k.W[i] >= 0.125 * DG_SCALE) walled.push(i);
    const chosen = [walled[0], walled[1], walled[2], 0]; // tile 0 has no wall
    expect(k.W[0]).toBe(0);
    // walled[1] has 7 units of soluble matter for a request of 3 kinds x 3 copies; walled[2] has none.
    k.A[walled[1]] = 4;
    k.F[walled[1]] = 3;
    k.A[walled[2]] = 0;
    k.F[walled[2]] = 0;
    const before = k.totalMatter();
    expect(() => k.seedGrow(3, [KEEPER, BUILDER, HOARDER], 0.125, { tiles: chosen })).toThrow(/Not enough soluble matter/);
    expect(k.totalMatter()).toBe(before);
    const fresh = new DropGenesKernel(defaultDropGenesConfig({ width: 32, height: 32, genes: 1, growKinds: MENU }));
    fresh.seedDroplet(8, 8, 3);
    fresh.A[walled[1]] = 4;
    fresh.F[walled[1]] = 3;
    fresh.A[walled[2]] = 0;
    fresh.F[walled[2]] = 0;
    const r = fresh.seedGrow(3, [KEEPER, BUILDER, HOARDER], 0.125, { tiles: chosen, short: 'reduce' });
    expect(r).toEqual({ tiles: 3, copies: 9 + 6 + 0, shortTiles: 2, shortCopies: 3 + 9 });
    expect(fresh.totalMatter()).toBe(before);
    const S = fresh.p.species;
    expect(Array.from(fresh.T.subarray(walled[0] * S, walled[0] * S + S))).toEqual([0, 0, 3, 3, 3, 0, 0]);
    expect(Array.from(fresh.T.subarray(walled[1] * S, walled[1] * S + S))).toEqual([0, 0, 2, 2, 2, 0, 0]);
    expect([fresh.A[walled[1]], fresh.F[walled[1]]]).toEqual([0, 1]); // A first, then F
    expect(Array.from(fresh.T.subarray(walled[2] * S, walled[2] * S + S))).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(perSpecies(fresh)).toEqual([0, 0, 5, 5, 5, 0, 0]);
  });
});

describe('droplet genes GROW: the deal as a pure function', () => {
  /** Every outcome of dealing `births` among `counts` in the order `order`, by enumerating every draw r. */
  function enumerate(counts: number[], order: number[], births: number): { outcomes: number; sumShares: number[] } {
    const sum = new Array<number>(counts.length).fill(0);
    let outcomes = 0;
    const walk = (j: number, birthsLeft: number, copiesLeft: number, shares: number[]) => {
      if (j === order.length) {
        expect(birthsLeft).toBe(0); // the shares sum to the births
        outcomes++;
        shares.forEach((x, s) => { sum[s] += x; });
        return;
      }
      const s = order[j];
      const c = counts[s];
      const rs = j === order.length - 1 ? [0, c - 1] : Array.from({ length: copiesLeft }, (_, r) => r);
      const seen = new Set<number>();
      for (const r of rs) {
        const share = dgGrowDealShare(birthsLeft, c, copiesLeft, r);
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(birthsLeft); // no share above the births left
        if (j === order.length - 1) {
          expect(share).toBe(birthsLeft); // the last kind takes the rest, whatever is drawn
          if (seen.has(share)) continue;
          seen.add(share);
        }
        const next = shares.slice();
        next[s] = share;
        walk(j + 1, birthsLeft - share, copiesLeft - c, next);
      }
    };
    walk(0, births, counts.reduce((a, b) => a + b, 0), new Array<number>(counts.length).fill(0));
    return { outcomes, sumShares: sum };
  }
  const orders = (n: number): number[][] => {
    if (n === 1) return [[0]];
    const out: number[][] = [];
    for (const o of orders(n - 1)) for (let at = 0; at <= o.length; at++) out.push([...o.slice(0, at), n - 1, ...o.slice(at)]);
    return out;
  };

  it.each([
    [[1, 2, 4], [1, 2, 3, 5, 7]],
    [[3, 1], [1, 2, 3, 4]],
    [[40, 8, 2], [1, 2, 5, 13]],
    [[1, 1, 1, 1], [1, 2, 3]],
    [[5, 1, 1], [1, 6]],
    [[2, 9], [1, 4, 11]],
  ] as [number[], number[]][])('counts %j: each kind\'s expected share is exactly births * copies / pool, in every order', (counts, birthsList) => {
    const pool = counts.reduce((a, b) => a + b, 0);
    for (const births of birthsList) {
      for (const order of orders(counts.length)) {
        const { outcomes, sumShares } = enumerate(counts, order, births);
        // Every draw is uniform, but the number of draws at a step does not depend on the path, so each outcome
        // of the enumeration is equally likely: mean share = sumShares / outcomes = births * c / pool, exactly.
        counts.forEach((c, s) => expect(sumShares[s] * pool).toBe(births * c * outcomes));
      }
    }
  });

  it('bounds: exact at the largest births and counts the kernel can hand it', () => {
    // 4096 births, counts near 2^30: the numerator is below 2^43.
    const big = 2 ** 30 - 1;
    expect(dgGrowDealShare(4096, big, big, big - 1)).toBe(4096);
    expect(dgGrowDealShare(4096, 1, big, 0)).toBe(0);
    expect(dgGrowDealShare(4096, 1, big, big - 1)).toBe(1);
    expect(dgGrowDealShare(4096, 1, big, big - 4096)).toBe(1);
    expect(dgGrowDealShare(4096, 1, big, big - 4097)).toBe(0);
    expect(dgGrowDealShare(4096, big - 1, big, 0)).toBe(4095);
    expect(dgGrowDealShare(4096, big - 1, big, 4095)).toBe(4095);
    expect(dgGrowDealShare(4096, big - 1, big, 4096)).toBe(4096);
    expect(dgGrowDealShare(0, 5, 9, 8)).toBe(0);
  });
});

// ---- The copy step in the kernel ----------------------------------------------------------------------------

/** One copy-only step on every tile of a still world whose tiles all hold `counts` (per species) and `fuel`. */
function copyStep(k: DropGenesKernel, counts: readonly number[], fuel: number): void {
  const S = k.p.species;
  for (let i = 0; i < k.nTiles; i++) {
    k.W[i] = DG_SCALE; // wall 1.0: capPerTile sites
    k.A[i] = 0;
    k.F[i] = fuel;
    for (let s = 0; s < S; s++) k.T[i * S + s] = counts[s];
  }
  k.step();
}

/**
 * The test's own statement of the copy rule, from DESIGN.md section 2 and PLAN.md section 3: births per species
 * on one tile. Channels: 540 % 2 order, 520 pool, 521 parasite, 541 + position shuffle, 620 + s shares.
 */
function oracleBirths(seed: number, step: number, tile: number, counts: readonly number[], cap: number, fuel: number, kRepQ16: number, kRepParQ16: number): number[] {
  const S = counts.length;
  const births = new Array<number>(S).fill(0);
  const tot = counts.reduce((a, b) => a + b, 0);
  if (tot === 0 || fuel === 0 || cap <= tot) return births;
  const free0 = cap - tot;
  let freeLeft = free0;
  let f = fuel;
  const poolFirst = dgHash32(seed, step, tile, 540) % 2 === 0;
  for (const group of poolFirst ? ['pool', 'par'] : ['par', 'pool']) {
    if (freeLeft === 0 || f === 0) break;
    if (group === 'par') {
      if (counts[1] === 0) continue;
      const b = Math.min(dgMulStochQ16(counts[1], Math.floor((kRepParQ16 * free0) / cap), dgHash32(seed, step, tile, 521)), freeLeft, f);
      births[1] = b;
      f -= b;
      freeLeft -= b;
      continue;
    }
    const kinds = [0, ...Array.from({ length: S - 2 }, (_, j) => j + 2)].filter((s) => counts[s] > 0);
    let pool = 0;
    for (const s of kinds) pool += counts[s];
    if (pool === 0) continue;
    const B = Math.min(dgMulStochQ16(pool, Math.floor((kRepQ16 * free0) / cap), dgHash32(seed, step, tile, 520)), freeLeft, f);
    f -= B;
    freeLeft -= B;
    for (let j = kinds.length - 1; j >= 1; j--) {
      const pick = dgHash32(seed, step, tile, 541 + j) % (j + 1);
      [kinds[j], kinds[pick]] = [kinds[pick], kinds[j]];
    }
    let birthsLeft = B;
    let copiesLeft = pool;
    kinds.forEach((s, j) => {
      const share = j === kinds.length - 1 ? birthsLeft : Math.floor((birthsLeft * counts[s] + (dgHash32(seed, step, tile, 620 + s) % copiesLeft)) / copiesLeft);
      births[s] = share;
      birthsLeft -= share;
      copiesLeft -= counts[s];
    });
  }
  return births;
}

describe('droplet genes GROW: pooled copying dealt per copy', () => {
  it.each([
    ['plenty of both', [40, 0, 8, 0, 2, 0, 0], 4096, 1000],
    ['scarce fuel', [40, 0, 8, 0, 2, 0, 0], 4096, 1],
    ['scarce fuel, with the parasite', [40, 25, 8, 0, 2, 0, 3], 4096, 2],
    ['scarce sites, with the parasite', [40, 60, 8, 1, 2, 0, 0], 113, 1000],
    ['every kind present', [9, 4, 7, 6, 5, 3, 1], 300, 5],
    ['the core alone', [30, 0, 0, 0, 0, 0, 0], 64, 3],
    ['no core', [0, 6, 0, 12, 0, 5, 0], 64, 4],
    ['the parasite alone', [0, 20, 0, 0, 0, 0, 0], 64, 4],
  ] as [string, number[], number, number][])('each tile\'s births are the stated rule exactly: %s', (_name, counts, cap, fuel) => {
    const k = bare({ kRep: 0.5, capPerTile: cap, seed: 4 });
    for (let t = 1; t <= 12; t++) {
      copyStep(k, counts, fuel);
      for (let i = 0; i < k.nTiles; i++) {
        const want = oracleBirths(4, t, i, counts, cap, fuel, k.p.kRepQ16, k.p.kRepParQ16);
        const got = counts.map((c, s) => k.T[i * 7 + s] - c);
        if (got.some((b, s) => b !== want[s])) throw new Error(`step ${t} tile ${i}: births ${got} but the rule gives ${want}`);
        const born = want.reduce((a, b) => a + b, 0);
        expect(k.F[i]).toBe(fuel - born); // every birth is paid for in fuel
        expect(born).toBeLessThanOrEqual(cap - counts.reduce((a, b) => a + b, 0)); // and has a free site
      }
    }
  });

  /**
   * Per-copy neutrality (invariant 1). Payoffs off, unequal counts. Over `steps` copy-only steps on 256 tiles the
   * births of kind s must be its share of the pool's births, within 5 standard deviations of a binomial with that
   * share (the deal's own variance is smaller). Returns the births per species and the largest deviation in sd.
   */
  function neutrality(k: DropGenesKernel, counts: readonly number[], fuel: number, steps: number): { births: number[]; worstSd: number; perCopy: number[] } {
    const start = Array.from(k.growBirths);
    for (let t = 0; t < steps; t++) copyStep(k, counts, fuel);
    const births = Array.from(k.growBirths).map((b, s) => b - start[s]);
    const poolKinds = counts.map((c, s) => (s !== 1 && c > 0 ? s : -1)).filter((s) => s >= 0);
    const pool = poolKinds.reduce((a, s) => a + counts[s], 0);
    const poolBirths = poolKinds.reduce((a, s) => a + births[s], 0);
    let worstSd = 0;
    for (const s of poolKinds) {
      const share = counts[s] / pool;
      const sd = Math.sqrt(poolBirths * share * (1 - share));
      worstSd = Math.max(worstSd, Math.abs(births[s] - poolBirths * share) / sd);
    }
    return { births, worstSd, perCopy: counts.map((c, s) => (c > 0 ? births[s] / c : 0)) };
  }

  it('neither fuel nor sites scarce: births per copy are equal across kinds', () => {
    const k = bare({ kRep: 0.2, capPerTile: 4096 });
    const r = neutrality(k, [40, 0, 8, 0, 2, 0, 0], 1000, 400);
    expect(r.births[0] + r.births[2] + r.births[4]).toBeGreaterThan(900_000);
    expect(r.worstSd).toBeLessThan(5);
    expect(r.perCopy[2] / r.perCopy[0]).toBeGreaterThan(0.99);
    expect(r.perCopy[2] / r.perCopy[0]).toBeLessThan(1.01);
    expect(r.perCopy[4] / r.perCopy[0]).toBeGreaterThan(0.98);
    expect(r.perCopy[4] / r.perCopy[0]).toBeLessThan(1.02);
  });

  it('scarce fuel (one unit a tile): the one birth goes to a kind in proportion to its copies', () => {
    const k = bare({ kRep: 0.2, capPerTile: 4096 });
    const r = neutrality(k, [40, 0, 8, 0, 2, 0, 0], 1, 800);
    const total = r.births[0] + r.births[2] + r.births[4];
    expect(total).toBeGreaterThan(200_000); // nearly every tile-step makes its one birth
    expect(r.worstSd).toBeLessThan(5);
    // The design's example: 8 accessory copies of 48 get a sixth, not the fifth that serving by kind gives.
    const k2 = bare({ kRep: 0.2, capPerTile: 4096 });
    const two = neutrality(k2, [40, 0, 8, 0, 0, 0, 0], 1, 800);
    const share = two.births[2] / (two.births[0] + two.births[2]);
    expect(share).toBeGreaterThan(1 / 6 - 0.004);
    expect(share).toBeLessThan(1 / 6 + 0.004);
  });

  it('scarce sites (one free site a tile): the same', () => {
    const k = bare({ kRep: 1, kRepPar: 1, capPerTile: 51 });
    const r = neutrality(k, [40, 0, 8, 0, 2, 0, 0], 1000, 800);
    expect(r.births[0] + r.births[2] + r.births[4]).toBeGreaterThan(190_000);
    expect(r.worstSd).toBeLessThan(5);
  });

  it('with the parasite taking sites and fuel first on half the tiles: the pool is clipped, its kinds still share per copy', () => {
    // 100 parasite copies at kRepPar 1 and 50 gene copies at kRep 0.5 on 152 sites: 2 free sites. The parasite
    // wants 1 or 2 of them; when it is served first and takes both, the pool gets nothing.
    const counts = [40, 100, 8, 0, 2, 0, 0];
    const k = bare({ kRep: 0.5, capPerTile: 152, seed: 1 });
    let clippedPoolSecond = 0;
    let clippedParSecond = 0;
    let poolFirst = 0;
    let parFirst = 0;
    const steps = 800;
    for (let t = 1; t <= steps; t++) {
      for (let i = 0; i < k.nTiles; i++) {
        const order = dgHash32(1, t, i, 540) % 2;
        const wantPool = dgMulStochQ16(50, Math.floor((k.p.kRepQ16 * 2) / 152), dgHash32(1, t, i, 520));
        const wantPar = dgMulStochQ16(100, Math.floor((k.p.kRepParQ16 * 2) / 152), dgHash32(1, t, i, 521));
        if (order === 0) {
          poolFirst++;
          if (wantPool + wantPar > 2) clippedParSecond++;
        } else {
          parFirst++;
          if (wantPool + wantPar > 2) clippedPoolSecond++;
        }
      }
    }
    // Both service orders were drawn, and each clipped the group served second on many tile-steps.
    expect(poolFirst).toBeGreaterThan(90_000);
    expect(parFirst).toBeGreaterThan(90_000);
    expect(clippedPoolSecond).toBeGreaterThan(5_000);
    expect(clippedParSecond).toBeGreaterThan(5_000);
    const r = neutrality(k, counts, 1000, steps);
    expect(r.births[0] + r.births[2] + r.births[4]).toBeGreaterThan(50_000);
    expect(r.worstSd).toBeLessThan(5);
  });

  it('the test has teeth: today\'s per-species rule fails the same assertion under scarce fuel', () => {
    // Three essential genes of a first-rung world at the same counts (40, 8, 2), one unit of fuel a tile.
    const k = new DropGenesKernel(defaultDropGenesConfig({ ...still, genes: 3, kRep: 0.2, capPerTile: 4096 }));
    const counts = [40, 8, 2, 0];
    const births = [0, 0, 0, 0];
    for (let t = 0; t < 800; t++) {
      for (let i = 0; i < k.nTiles; i++) {
        k.W[i] = DG_SCALE;
        k.A[i] = 0;
        k.F[i] = 1;
        for (let s = 0; s < 4; s++) k.T[i * 4 + s] = counts[s];
      }
      k.step();
      for (let i = 0; i < k.nTiles; i++) for (let s = 0; s < 4; s++) births[s] += k.T[i * 4 + s] - counts[s];
    }
    const total = births[0] + births[1] + births[2];
    expect(total).toBeGreaterThan(200_000);
    let worstSd = 0;
    counts.slice(0, 3).forEach((c, s) => {
      const share = c / 50;
      worstSd = Math.max(worstSd, Math.abs(births[s] - total * share) / Math.sqrt(total * share * (1 - share)));
    });
    expect(worstSd).toBeGreaterThan(20); // far outside sampling error: the rare kinds gain per copy
    expect(births[2] / 2).toBeGreaterThan(1.5 * (births[0] / 40));
  });
});

// ---- Gain, loss and the parasite origin ---------------------------------------------------------------------

describe('droplet genes GROW: gain, loss and the parasite origin', () => {
  it('gain: of the core copies born on a tile, a rounded share is made as one accessory kind, the slot drawn once per tile', () => {
    const k = bare({ kRep: 0.2, capPerTile: 4096, growGain: 1 / 4, seed: 2 });
    const counts = [40, 0, 0, 0, 0, 0, 0];
    const perSlot = [0, 0, 0, 0, 0];
    let births = 0;
    let gained = 0;
    for (let t = 1; t <= 300; t++) {
      copyStep(k, counts, 1000);
      for (let i = 0; i < k.nTiles; i++) {
        const b = oracleBirths(2, t, i, counts, 4096, 1000, k.p.kRepQ16, k.p.kRepParQ16)[0];
        const m = Math.min(b, dgMulStochQ16(b, 16384, dgHash32(2, t, i, 570)));
        const slot = 2 + (dgHash32(2, t, i, 590) % 5);
        const want = [40 + b - m, 0, 0, 0, 0, 0, 0];
        want[slot] = m;
        const got = Array.from(k.T.subarray(i * 7, i * 7 + 7));
        if (got.some((v, s) => v !== want[s])) throw new Error(`step ${t} tile ${i}: ${got} but the rule gives ${want}`);
        births += b;
        gained += m;
        perSlot[slot - 2] += m;
      }
    }
    expect(births).toBeGreaterThan(600_000);
    // The rate is exact in expectation: a quarter of the new core copies.
    expect(gained / births).toBeGreaterThan(0.2475);
    expect(gained / births).toBeLessThan(0.2525);
    // Each slot gets a fifth (one draw per tile-step, 76,800 of them).
    for (const g of perSlot) {
      expect(g / gained).toBeGreaterThan(0.19);
      expect(g / gained).toBeLessThan(0.21);
    }
    expect(Array.from(k.growGained)).toEqual([0, 0, ...perSlot]);
    expect(k.growBirths[0]).toBe(births);
    expect(Array.from(k.growLost)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('loss: of the copies of a slot born on a tile, a rounded share is made as core copies; the parasite is never touched', () => {
    const k = bare({ kRep: 0.2, capPerTile: 4096, growLoss: 1 / 2, seed: 1 });
    const counts = [0, 20, 30, 0, 0, 0, 10];
    let births2 = 0;
    let lost2 = 0;
    for (let t = 1; t <= 200; t++) {
      copyStep(k, counts, 1000);
      for (let i = 0; i < k.nTiles; i++) {
        const b = oracleBirths(1, t, i, counts, 4096, 1000, k.p.kRepQ16, k.p.kRepParQ16);
        const m2 = Math.min(b[2], dgMulStochQ16(b[2], 32768, dgHash32(1, t, i, 572)));
        const m6 = Math.min(b[6], dgMulStochQ16(b[6], 32768, dgHash32(1, t, i, 576)));
        const want = [m2 + m6, 20 + b[1], 30 + b[2] - m2, 0, 0, 0, 10 + b[6] - m6];
        const got = Array.from(k.T.subarray(i * 7, i * 7 + 7));
        if (got.some((v, s) => v !== want[s])) throw new Error(`step ${t} tile ${i}: ${got} but the rule gives ${want}`);
        births2 += b[2];
        lost2 += m2;
      }
    }
    expect(births2).toBeGreaterThan(250_000);
    expect(lost2 / births2).toBeGreaterThan(0.495);
    expect(lost2 / births2).toBeLessThan(0.505);
    expect(k.growLost[2]).toBe(lost2);
    expect(k.growLost[1]).toBe(0);
    expect(k.growGained.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('with gain 0 and loss 0 no copy ever changes kind', () => {
    const k = world({ growStrength: 1 / 8, mutPar: 0 }, [CORE, BUILDER]);
    for (let t = 0; t < 300; t++) k.step();
    const c = perSpecies(k);
    expect(c[CORE]).toBeGreaterThan(0);
    expect(c[BUILDER]).toBeGreaterThan(0);
    expect([c[PAR], c[KEEPER], c[HOARDER], c[DECOY_A], c[DECOY_B]]).toEqual([0, 0, 0, 0, 0]);
    expect(k.growGained.reduce((a, b) => a + b, 0) + k.growLost.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('gain 1 and loss 1: every new core copy is an accessory copy and every new accessory copy a core copy', () => {
    const k = bare({ kRep: 0.2, capPerTile: 4096, growGain: 1, growLoss: 1, seed: 3 });
    const counts = [30, 0, 0, 12, 0, 0, 0];
    copyStep(k, counts, 1000);
    for (let i = 0; i < k.nTiles; i++) {
      const b = oracleBirths(3, 1, i, counts, 4096, 1000, k.p.kRepQ16, k.p.kRepParQ16);
      const slot = 2 + (dgHash32(3, 1, i, 590) % 5);
      const want = [30 + b[3], 0, 0, 12, 0, 0, 0];
      want[slot] += b[0];
      expect(Array.from(k.T.subarray(i * 7, i * 7 + 7))).toEqual(want);
    }
  });

  it('the parasite origin picks a copy, not a kind: each kind is hit in proportion to its copies', () => {
    const counts = [40, 0, 8, 0, 2, 0, 0];
    const k = bare({ mutPar: 1, seed: 4 });
    const hit = [0, 0, 0, 0, 0, 0, 0];
    const steps = 400;
    for (let t = 1; t <= steps; t++) {
      copyStep(k, counts, 0);
      for (let i = 0; i < k.nTiles; i++) {
        if (dgHash32(4, t, i, 560) === 0xffffffff) continue; // the one draw in 2^32 that mutPar 1 does not fire on
        const j = dgHash32(4, t, i, 561) % 50;
        const kind = j < 40 ? 0 : j < 48 ? 2 : 4;
        const want = counts.slice();
        want[kind] -= 1;
        want[1] = 1;
        const got = Array.from(k.T.subarray(i * 7, i * 7 + 7));
        if (got.some((v, s) => v !== want[s])) throw new Error(`step ${t} tile ${i}: ${got} but the rule gives ${want}`);
        hit[kind]++;
      }
    }
    const n = hit[0] + hit[2] + hit[4];
    expect(n).toBeGreaterThan(102_000);
    [0, 2, 4].forEach((s) => {
      const share = counts[s] / 50;
      expect(Math.abs(hit[s] - n * share) / Math.sqrt(n * share * (1 - share))).toBeLessThan(5);
    });
    // By kind it would be a third each: the rare kind would lose a copy 8 times as often per copy as it does.
    expect(hit[4] / n).toBeLessThan(0.05);
    // No gene copy on the tile: nothing happens, and an existing parasite is left alone.
    const lone = bare({ mutPar: 1, seed: 4 });
    copyStep(lone, [0, 5, 0, 0, 0, 0, 0], 0);
    expect(perSpecies(lone)).toEqual([0, 5 * lone.nTiles, 0, 0, 0, 0, 0]);
  });
});

// ---- The payoffs --------------------------------------------------------------------------------------------

describe('droplet genes GROW: each payoff does what the design says and no more', () => {
  /** red = (strength * function) >>> 10 for `copies` of a kind in the patch. */
  const red = (sQ10: number, copies: number, sat = 2) => (sQ10 * Math.floor((Math.min(copies, sat) * 1024) / sat)) >>> 10;

  it('keeper: wall decay is slower by strength x function, only where the keeper is in the 3x3 patch', () => {
    for (const neutral of [false, true]) {
      const k = bare({ kDeg: 0.085, growStrength: 1 / 4, seed: 2, ...(neutral ? { growNeutral: true } : {}) });
      const tiles = lattice(k);
      const Wd = k.cfg.width;
      for (const i of tiles) k.W[i] = 1000;
      // What sits near each lattice tile, and the keeper copies in its patch.
      const keeperInPatch = new Map<number, number>();
      k.T[tiles[0] * 7 + KEEPER] = 2; // on the tile: full function
      keeperInPatch.set(tiles[0], 2);
      k.T[(tiles[1] + Wd + 1) * 7 + KEEPER] = 1; // one copy on a diagonal neighbour: half function
      keeperInPatch.set(tiles[1], 1);
      k.T[(tiles[2] - 1) * 7 + KEEPER] = 7; // many copies beside it: still full function, no more
      keeperInPatch.set(tiles[2], 7);
      for (const s of [CORE, PAR, BUILDER, HOARDER, DECOY_A, DECOY_B]) k.T[tiles[3] * 7 + s] = 5; // every other kind: nothing
      k.T[(tiles[4] + 2) * 7 + KEEPER] = 9; // two tiles away: outside the patch
      const sQ10 = neutral ? 0 : 256;
      const base = k.p.kDegQ16;
      for (let t = 1; t <= 6; t++) {
        const before = Uint32Array.from(k.W);
        k.step();
        for (const i of tiles) {
          const rate = base - ((base * red(sQ10, keeperInPatch.get(i) ?? 0)) >>> 10);
          const d = Math.min(before[i], dgMulStochQ16(before[i], rate, dgHash32(2, t, i, 20)));
          if (k.W[i] !== before[i] - d) throw new Error(`step ${t} tile ${i}: wall ${k.W[i]}, expected ${before[i] - d}`);
        }
      }
      if (!neutral) {
        // Full function at strength 1/4 takes the rate to three quarters, half function to seven eighths.
        expect(base - ((base * red(256, 2)) >>> 10)).toBe(base - (base >>> 2));
        expect(base - ((base * red(256, 1)) >>> 10)).toBe(base - (base >>> 3));
        expect(k.W[tiles[0]]).toBeGreaterThan(k.W[tiles[5]]);
        expect(k.W[tiles[1]]).toBeGreaterThan(k.W[tiles[5]]);
      }
      expect(k.totalMatter()).toBe(BigInt(1000 * tiles.length + perSpecies(k).reduce((a, b) => a + b, 0)));
    }
  });

  it('builder: wall synthesis is faster by strength x function and never above the existing cap', () => {
    const walls = [300, 700, 1023, 1024, 1500, 2000];
    const run = (ov: Partial<DropGenesConfig>, withBuilder: boolean): { k: DropGenesKernel; tiles: number[] } => {
      const k = bare({ kSyn: 1, seed: 1, ...ov });
      const tiles = lattice(k);
      tiles.forEach((i, n) => {
        k.W[i] = walls[n % walls.length];
        k.F[i] = 500;
        k.T[i * 7 + CORE] = 2; // the core at full function, so synthesis is not gated down
        if (withBuilder) k.T[i * 7 + BUILDER] = 2;
        else for (const s of [KEEPER, HOARDER, DECOY_A]) k.T[i * 7 + s] = 4; // every other accessory: nothing
      });
      return { k, tiles };
    };
    /** The kernel's synthesis for one tile, with the builder's line between the cap and the gene multiplier. */
    const synth = (step: number, i: number, w: number, f0: number, bRed: number): number => {
      const c = w > 1536 ? 1536 : w;
      let rate = Math.min(65536, (65536 * ((c * c) >>> 10)) >>> 10);
      rate = Math.min(65536, rate + ((rate * bRed) >>> 10));
      const dem = Math.floor((f0 * rate) / 256);
      expect(dem).toBeLessThanOrEqual(f0 * 256);
      return Math.min(f0, (dem + (dgHash32(1, step, i, 40) & 0xff)) >>> 8);
    };
    for (const strength of [1 / 16, 1 / 4, 1 / 2]) {
      const live = run({ growStrength: strength }, true);
      const off = run({ growStrength: strength }, false);
      const twin = run({ growStrength: strength, growNeutral: true }, true);
      const sQ10 = Math.round(strength * 1024);
      live.k.step();
      off.k.step();
      twin.k.step();
      live.tiles.forEach((i, n) => {
        const w = walls[n % walls.length];
        expect(live.k.W[i] - w).toBe(synth(1, i, w, 500, red(sQ10, 2)));
        expect(off.k.W[i] - w).toBe(synth(1, i, w, 500, 0));
        expect(twin.k.W[i] - w).toBe(synth(1, i, w, 500, 0));
        expect(live.k.F[i]).toBe(500 - (live.k.W[i] - w));
        if (w >= 1024) expect(live.k.W[i]).toBe(off.k.W[i]); // at the cap the builder adds nothing
        else expect(live.k.W[i]).toBeGreaterThanOrEqual(off.k.W[i]);
        // Never more than the capped rate allows: all the fuel's worth at rate 1, rounded.
        expect(live.k.W[i] - w).toBeLessThanOrEqual(500);
      });
      expect(live.k.W[live.tiles[1]]).toBeGreaterThan(off.k.W[off.tiles[1]]); // wall 700: under the cap, the builder shows
    }
  });

  it('hoarder: fuel leaves a tile slower by strength x function of that tile, and every transfer uses its sender\'s rate', () => {
    const one = (place: (k: DropGenesKernel, x: number) => void, ov: Partial<DropGenesConfig> = {}): { out: number; got: number[]; k: DropGenesKernel; x: number } => {
      const k = bare({ diffF: 0.6, growStrength: 1 / 2, seed: 3, ...ov });
      const Wd = k.cfg.width;
      const x = 5 * Wd + 5;
      k.F[x] = 10_000;
      place(k, x);
      k.step();
      const got = [x + 1, x - 1, x + Wd, x - Wd].map((i) => k.F[i]);
      return { out: 10_000 - k.F[x], got, k, x };
    };
    const sent = (k: DropGenesKernel, x: number, rate: number) => Math.min(10_000, dgMulStochQ16(10_000, rate, dgHash32(3, 1, x, 200)));
    const check = (r: { out: number; got: number[]; k: DropGenesKernel; x: number }, rate: number) => {
      expect(r.out).toBe(sent(r.k, r.x, rate));
      expect(r.got.reduce((a, b) => a + b, 0)).toBe(r.out); // what left arrived, all of it, on the four neighbours
      for (const g of r.got) expect([r.out >>> 2, (r.out >>> 2) + 1]).toContain(g);
      let total = 0;
      for (let i = 0; i < r.k.nTiles; i++) total += r.k.F[i];
      expect(total).toBe(10_000);
    };
    const base = 39322; // round(0.6 * 65536)
    expect(bare({ diffF: 0.6 }).p.diffFQ16).toBe(base);
    const half = base - ((base * 512) >>> 10);
    const three4 = base - ((base * 256) >>> 10);
    // No hoarder anywhere; other kinds on the tile: the plain rate.
    check(one(() => {}), base);
    check(one((k, x) => { for (const s of [CORE, PAR, KEEPER, BUILDER, DECOY_A, DECOY_B]) k.T[x * 7 + s] = 6; }), base);
    // Hoarder on the sending tile, or anywhere in its patch: its own outflow is slower (wall or no wall).
    check(one((k, x) => { k.T[x * 7 + HOARDER] = 2; }), half);
    check(one((k, x) => { k.T[(x - k.cfg.width - 1) * 7 + HOARDER] = 5; }), half);
    check(one((k, x) => { k.T[(x + 1) * 7 + HOARDER] = 1; }), three4);
    check(one((k, x) => { k.T[x * 7 + HOARDER] = 2; k.W[x] = 800; }), half);
    // Hoarder two tiles away: in the receiving neighbour's patch, not the sender's. The sender's rate is plain.
    check(one((k, x) => { k.T[(x + 2) * 7 + HOARDER] = 9; }), base);
    // The twin: plain everywhere.
    check(one((k, x) => { k.T[x * 7 + HOARDER] = 2; }, { growNeutral: true }), base);
    expect(half).toBeLessThan(three4);
    expect(three4).toBeLessThan(base);
  });

  it('hoarder: fuel is conserved exactly with every tile sending at its own rate', () => {
    const k = bare({ diffF: 0.6, diffA: 0.44, growStrength: 1 / 2, seed: 4 });
    let fuel = 0;
    let waste = 0;
    for (let i = 0; i < k.nTiles; i++) {
      const h = dgHash32(4, 0, i, 1); // only a way to scatter the fixture
      k.F[i] = h % 3000;
      k.A[i] = (h >>> 12) % 500;
      fuel += k.F[i];
      waste += k.A[i];
      if (h % 3 === 0) k.T[i * 7 + HOARDER] = 1 + ((h >>> 8) % 3);
      if (h % 5 === 0) k.W[i] = 600;
    }
    const plain = bare({ diffF: 0.6, diffA: 0.44, growStrength: 1 / 2, growNeutral: true, seed: 4 });
    plain.F.set(k.F);
    plain.A.set(k.A);
    plain.T.set(k.T);
    plain.W.set(k.W);
    let differ = false;
    for (let t = 0; t < 60; t++) {
      k.step();
      plain.step();
      let f = 0;
      let a = 0;
      for (let i = 0; i < k.nTiles; i++) {
        f += k.F[i];
        a += k.A[i];
        if (k.F[i] !== plain.F[i]) differ = true;
        if (k.A[i] !== plain.A[i]) throw new Error('the hoarder changed waste');
      }
      if (f !== fuel || a !== waste) throw new Error(`step ${t + 1}: fuel ${f} (was ${fuel}), waste ${a} (was ${waste})`);
    }
    expect(differ).toBe(true); // the hoarder did act
  });

  it('no payoff touches sites, template decay, copy rate, hops or the parasite origin', () => {
    // With wall decay, wall synthesis and fuel diffusion off, the three payoffs have no term left to act on. The
    // templates still decay, copy, mutate and hop; strength 0.5 and strength 0 must then be the same world.
    const quiet = { kDeg: 0, kSyn: 0, diffF: 0, growGain: 1 / 64, growLoss: 1 / 64, mutPar: 1e-3 } as const;
    const a = world({ ...quiet, growStrength: 0.5 }, ALL_KINDS);
    const b = world({ ...quiet, growStrength: 0 }, ALL_KINDS);
    const first = perSpecies(a);
    for (let t = 1; t <= 400; t++) {
      a.step();
      b.step();
      if (a.digest() !== b.digest()) throw new Error(`the worlds differ at step ${t}`);
    }
    expect(Array.from(a.T)).toEqual(Array.from(b.T));
    expect(Array.from(a.F)).toEqual(Array.from(b.F));
    expect(perSpecies(a)).not.toEqual(first); // templates did turn over
    expect(perSpecies(a)[PAR]).toBeGreaterThan(0);
    expect(a.growBirths.reduce((x, y) => x + y, 0)).toBeGreaterThan(1000);
  });

  it('a decoy changes nothing: with only the core and decoys present, strength 0.5 and strength 0 are the same world', () => {
    const a = world({ growStrength: 0.5, growLoss: 1 / 64, mutPar: 1e-4 }, [CORE, DECOY_A, DECOY_B]);
    const b = world({ growStrength: 0, growLoss: 1 / 64, mutPar: 1e-4 }, [CORE, DECOY_A, DECOY_B]);
    for (let t = 1; t <= 500; t++) {
      a.step();
      b.step();
      if (a.digest() !== b.digest()) throw new Error(`the worlds differ at step ${t}`);
    }
    const c = perSpecies(a);
    expect(c[DECOY_A] + c[DECOY_B]).toBeGreaterThan(0);
    expect(c[KEEPER] + c[BUILDER] + c[HOARDER]).toBe(0);
    // The same founders with a paying kind in a decoy's place are a different world: the payoffs are live.
    const live = world({ growStrength: 0.5, growLoss: 1 / 64, mutPar: 1e-4 }, [CORE, KEEPER, DECOY_B]);
    const dead = world({ growStrength: 0, growLoss: 1 / 64, mutPar: 1e-4 }, [CORE, KEEPER, DECOY_B]);
    for (let t = 0; t < 50; t++) {
      live.step();
      dead.step();
    }
    expect(live.digest()).not.toBe(dead.digest());
  });
});

// ---- The twin, conservation, determinism --------------------------------------------------------------------

describe('droplet genes GROW: the twin, conservation and determinism', () => {
  it('the twin is the same code path: growNeutral at any strength is the world with growStrength 0, step for step', () => {
    const rates = { growGain: 1 / 64, growLoss: 1 / 64, mutPar: 1e-4 } as const;
    const twin = world({ ...rates, growStrength: 1 / 4, growNeutral: true }, ALL_KINDS);
    const zero = world({ ...rates, growStrength: 0 }, ALL_KINDS);
    const live = world({ ...rates, growStrength: 1 / 4 }, ALL_KINDS);
    let liveDiffersAt = 0;
    for (let t = 1; t <= 600; t++) {
      twin.step();
      zero.step();
      live.step();
      if (twin.digest() !== zero.digest()) throw new Error(`twin and strength 0 differ at step ${t}`);
      if (liveDiffersAt === 0 && live.digest() !== twin.digest()) liveDiffersAt = t;
    }
    for (const arr of ['A', 'F', 'W', 'T'] as const) expect(Array.from(twin[arr])).toEqual(Array.from(zero[arr]));
    expect(Array.from(twin.growBirths)).toEqual(Array.from(zero.growBirths));
    expect(Array.from(twin.growGained)).toEqual(Array.from(zero.growGained));
    expect(Array.from(twin.growLost)).toEqual(Array.from(zero.growLost));
    expect(twin.growGained.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    // The live arm is a different world from the first steps on: the strength is the only difference.
    expect(liveDiffersAt).toBeGreaterThan(0);
    expect(liveDiffersAt).toBeLessThan(10);
  });

  it.each([
    ['live, strength 1/8, R1 rates, every kind, gated, parasite 1e-4', { growStrength: 1 / 8, growGain: 1 / 4096, growLoss: 1 / 64, mutPar: 1e-4 }, ALL_KINDS],
    ['the twin of that', { growStrength: 1 / 8, growGain: 1 / 4096, growLoss: 1 / 64, mutPar: 1e-4, growNeutral: true }, ALL_KINDS],
    ['strength 1/2, every new copy changes kind', { growStrength: 0.5, growGain: 1, growLoss: 1, mutPar: 1e-3 }, ALL_KINDS],
    ['ungated, strength 1/4, R2 rates, the core only, parasite 1e-3', { gated: false, growStrength: 1 / 4, growGain: 1 / 16384, growLoss: 1 / 256, mutPar: 1e-3 }, [CORE]],
    ['fuel only, 64 sites, strength 1/16, gain 1/16', { diffT: 0.1, diffF: 0.6, diffA: 0.44, capPerTile: 64, growStrength: 1 / 16, growGain: 1 / 16, growLoss: 1 / 64, mutPar: 1e-5 }, [CORE]],
    ['kRep 0.5, 8 sites, gain 1/2, parasite 1e-2', { kRep: 0.5, capPerTile: 8, growStrength: 0.5, growGain: 0.5, growLoss: 0.25, mutPar: 1e-2 }, [CORE, HOARDER]],
    ['4096 sites, saturation 1024, strength 1/2', { capPerTile: 4096, geneSat: 1024, growStrength: 0.5, growGain: 1 / 8, growLoss: 1 / 8, mutPar: 1e-3 }, ALL_KINDS],
    ['15 slots', { growKinds: ['hoarder', 'none', 'builder', 'none', 'none', 'keeper', 'none', 'none', 'none', 'none', 'none', 'none', 'none', 'none', 'none'], growStrength: 0.5, growGain: 0.5, growLoss: 1 / 16, mutPar: 1e-3 }, [CORE, 16]],
    ['one slot, a hoarder', { growKinds: ['hoarder'], growStrength: 0.5, growGain: 1 / 4, growLoss: 1 / 4, mutPar: 1e-3 }, [CORE, 2]],
  ] as [string, Partial<DropGenesConfig>, number[]][])('conserves matter exactly at every step: %s', (_name, ov, founders) => {
    const k = world(ov, founders);
    const total = k.totalMatter();
    expect(total).toBe(k.initTotalMatter);
    let accessory = 0;
    for (let t = 0; t < 400; t++) {
      k.step();
      if (k.totalMatter() !== total) throw new Error(`matter changed at step ${t + 1}`);
      if (t % 20 === 0) {
        const c = perSpecies(k);
        for (let s = 2; s < c.length; s++) accessory = Math.max(accessory, c[s]);
      }
      if (t === 199) {
        // Stage 0c's addition, mid-run: a test set onto the wall tiles of the left half, reduced where matter is short.
        const tiles: number[] = [];
        for (let i = 0; i < k.nTiles; i++) if (i % k.cfg.width < k.cfg.width / 2) tiles.push(i);
        const r = k.seedGrow(2, [2], 0.125, { tiles, short: 'reduce' });
        expect(r.tiles).toBeGreaterThan(0);
        if (k.totalMatter() !== total) throw new Error('the addition changed matter');
      }
    }
    expect(accessory).toBeGreaterThan(0); // accessory copies were there during the run
    // An underflow of a u32 count would show as a count above the world's whole matter.
    for (let i = 0; i < k.T.length; i++) expect(k.T[i]).toBeLessThanOrEqual(Number(total));
    for (let i = 0; i < k.nTiles; i++) expect(k.A[i] + k.F[i] + k.W[i]).toBeLessThanOrEqual(Number(total));
  });

  it('conserves matter with a tile holding far more copies than sites', () => {
    const k = world({ growStrength: 0.5, growGain: 0.5, growLoss: 0.5, mutPar: 1e-2, capPerTile: 1 }, [CORE]);
    const i = 8 * 32 + 8;
    // 60,000 units of fuel moved onto one tile as templates of every kind.
    let moved = 0;
    for (let j = 0; j < k.nTiles && moved < 60_000; j++) {
      const take = Math.min(k.F[j], 60_000 - moved);
      k.F[j] -= take;
      moved += take;
    }
    for (let s = 0; s < 7; s++) k.T[i * 7 + s] += s === 6 ? moved - 6 * Math.floor(moved / 7) : Math.floor(moved / 7);
    const total = k.totalMatter();
    expect(total).toBe(k.initTotalMatter);
    for (let t = 0; t < 300; t++) {
      k.step();
      if (k.totalMatter() !== total) throw new Error(`matter changed at step ${t + 1}`);
    }
  });

  it('is deterministic for a seed and differs between seeds', () => {
    const ov = { growStrength: 1 / 8, growGain: 1 / 64, growLoss: 1 / 64, mutPar: 1e-4 };
    const a = world({ ...ov, seed: 1 }, ALL_KINDS);
    const b = world({ ...ov, seed: 1 }, ALL_KINDS);
    const c = world({ ...ov, seed: 2 }, ALL_KINDS);
    for (let t = 0; t < 200; t++) {
      a.step();
      b.step();
      c.step();
    }
    expect(a.digest()).toBe(b.digest());
    expect(a.digest()).not.toBe(c.digest());
  });
});
