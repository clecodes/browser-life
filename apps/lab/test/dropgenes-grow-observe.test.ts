import { describe, expect, it } from 'vitest';
import { DG_SCALE, DropGenesKernel, defaultDropGenesConfig, type DgGrowKind } from '../src/dropgenes/kernel.ts';
import {
  CarrierDescent,
  CompartmentTracker,
  DescentWindow,
  growCarried,
  growCensus,
  growDecoyCount,
  growGeneCount,
  growGeneCountTrait,
  growLayout,
  heredity,
  parasiteShare,
  type Census,
  type Compartment,
} from '../src/dropgenes/observe.ts';

/** GROW observer: docs/droplet-genes-grow-2026-11-22/DESIGN.md sections 1, 6 and 8 (observer table), PLAN.md section 3. */

const SIZE = 16;
const MENU: readonly DgGrowKind[] = ['keeper', 'builder', 'hoarder', 'none', 'none'];
const S = 7; // core, parasite, keeper, builder, hoarder, decoyA, decoyB
const LAYOUT = growLayout(MENU, 8, 2);

function walls(...rects: [number, number, number, number][]): Uint32Array {
  const W = new Uint32Array(SIZE * SIZE);
  for (const [x0, y0, x1, y1] of rects) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) W[y * SIZE + x] = DG_SCALE;
  return W;
}
/** `copies[s]` copies of species s on the tile (x, y). */
function put(T: Uint32Array, x: number, y: number, copies: Record<number, number>): void {
  for (const [s, n] of Object.entries(copies)) T[(y * SIZE + x) * S + Number(s)] += n;
}
const tracker = (grow = true) => new CompartmentTracker(SIZE, SIZE, S, 1, { wallMin: 0.125, bareMax: 0.03, ...(grow ? { grow: LAYOUT } : {}) });
const byX = (c: Census) => c.compartments.slice().sort((a, b) => a.cx - b.cx);

describe('droplet genes GROW observer', () => {
  it('layout: paying kinds and decoys from the menu; a bad carryMin is refused', () => {
    expect(LAYOUT).toEqual({ paying: [true, true, true, false, false], carryMin: 8, geneSat: 2 });
    expect(growLayout(['none', 'hoarder'], 3, 4).paying).toEqual([false, true]);
    expect(() => growLayout(MENU, 0, 2)).toThrow(/carryMin/);
    expect(() => growLayout(MENU, 2.5, 2)).toThrow(/carryMin/);
  });

  it('carried, gene count and decoy count read the copies at carryMin; the parasite is not a gene', () => {
    //                 core par keep build hoard dA dB
    const copies = [40, 99, 8, 7, 12, 8, 0];
    expect(growCarried(copies, LAYOUT)).toEqual([true, true, false, true, true, false]);
    expect(growGeneCount(copies, LAYOUT)).toBe(3); // core, keeper, hoarder; the builder has 7
    expect(growDecoyCount(copies, LAYOUT)).toBe(1);
    expect(growGeneCount([7, 500, 0, 0, 0, 100, 100], LAYOUT)).toBe(0); // a core under carryMin is not counted
    expect(growGeneCount([8, 0, 8, 8, 8, 0, 0], LAYOUT)).toBe(4);
    expect(growDecoyCount([8, 0, 0, 0, 0, 8, 9], LAYOUT)).toBe(2);
    // As a trait: a compartment with no gene copy at all has gene count 0 (it is still a descendant).
    expect(growGeneCountTrait([0, 30, 0, 0, 0, 0, 0], LAYOUT)).toBe(0);
    expect(growGeneCountTrait([1, 0, 0, 0, 0, 0, 0], LAYOUT)).toBe(0);
    expect(growGeneCountTrait([0, 0, 0, 0, 9, 0, 0], LAYOUT)).toBe(1);
    expect(growGeneCountTrait([0, 0, 0, 0, 0, 3, 0], LAYOUT)).toBe(0); // decoy copies are gene copies: a count of 0, not no count
  });

  it('a compartment gets carried, geneCount, decoyCount and coverTiles; complete keeps its meaning', () => {
    const W = walls([1, 1, 3, 3], [8, 1, 10, 3]);
    const T = new Uint32Array(SIZE * SIZE * S);
    put(T, 2, 2, { 0: 20, 2: 8, 5: 9 }); // left: core, keeper, decoyA, all on the centre tile
    put(T, 8, 1, { 0: 3, 3: 30, 1: 4 }); // right: 3 core copies (complete, but under carryMin), the builder in one corner
    const c = tracker().observe(0, W, T);
    const [left, right] = byX(c);
    expect(left.copies).toEqual([20, 0, 8, 0, 0, 9, 0]);
    expect(left.carried).toEqual([true, true, false, false, true, false]);
    expect([left.geneCount, left.decoyCount, left.complete]).toEqual([2, 1, true]);
    expect([right.geneCount, right.decoyCount, right.complete]).toEqual([1, 0, true]); // complete with the core uncounted
    expect(right.carried).toEqual([false, false, true, false, false, false]);
    // Working cover: the patch rule. Copies on the centre of a 3 x 3 compartment reach all nine tiles; copies in
    // a corner reach the four tiles within one step of it.
    expect(left.coverTiles).toEqual([9, 9, 0, 0, 9, 0]);
    expect(right.coverTiles).toEqual([4, 0, 4, 0, 0, 0]);
  });

  it('working cover is "at least half function" by the kernel\'s rule: floor(1024 * min(copies, geneSat) / geneSat) >= 512', () => {
    const W = walls([1, 1, 3, 3]);
    const cover = (geneSat: number, copies: number) => {
      const T = new Uint32Array(SIZE * SIZE * S);
      put(T, 2, 2, { 0: copies });
      const t = new CompartmentTracker(SIZE, SIZE, S, 1, { grow: growLayout(MENU, 8, geneSat) });
      return t.observe(0, W, T).compartments[0].coverTiles![0];
    };
    expect([cover(2, 0), cover(2, 1), cover(2, 2)]).toEqual([0, 9, 9]);
    expect([cover(4, 1), cover(4, 2), cover(4, 9)]).toEqual([0, 9, 9]);
    expect([cover(3, 1), cover(3, 2)]).toEqual([0, 9]); // 341 of 1024, then 682
    // The patch wraps round the arena, as the kernel's does, and reads copies outside the compartment too.
    const Wedge = walls([0, 0, 2, 0]);
    const T = new Uint32Array(SIZE * SIZE * S);
    put(T, SIZE - 1, SIZE - 1, { 2: 1 }); // diagonal to (0, 0) across both edges, on a tile with no wall
    const c = new CompartmentTracker(SIZE, SIZE, S, 1, { grow: LAYOUT }).observe(0, Wedge, T).compartments[0];
    expect(c.coverTiles).toEqual([0, 1, 0, 0, 0, 0]);
    expect(c.copies[2]).toBe(0); // covered, not carried
  });

  it('the kernel agrees: a tile the observer calls covered by the keeper is a tile whose wall the kernel decays more slowly', () => {
    const cfg = defaultDropGenesConfig({
      width: SIZE, height: SIZE, seed: 2, genes: 1, growKinds: MENU, growStrength: 0.5,
      kLight: 0, kSyn: 0, mobility: 0, diffW: 0, noiseAmp: 0, diffF: 0, diffA: 0, kDecT: 0, diffT: 0, kRep: 0, kDeg: 0.5,
    });
    const live = new DropGenesKernel(cfg);
    const twin = new DropGenesKernel({ ...cfg, growNeutral: true });
    const W = walls([1, 1, 5, 5]);
    for (const k of [live, twin]) {
      k.W.set(W);
      k.T[(2 * SIZE + 2) * S + 2] = 1; // one keeper copy at (2, 2)
    }
    const c = new CompartmentTracker(SIZE, SIZE, S, 1, { grow: LAYOUT }).observe(0, live.W, live.T).compartments[0];
    expect(c.coverTiles![1]).toBe(9);
    live.step();
    twin.step();
    let slower = 0;
    for (let i = 0; i < live.nTiles; i++) {
      const x = i % SIZE;
      const y = (i / SIZE) | 0;
      const covered = Math.abs(x - 2) <= 1 && Math.abs(y - 2) <= 1;
      if (live.W[i] > twin.W[i]) {
        expect(covered).toBe(true);
        slower++;
      } else expect(live.W[i]).toBe(twin.W[i]);
    }
    expect(slower).toBe(9);
  });

  it('without the grow option a compartment has none of the GROW fields, and the tracker refuses a layout that does not fit', () => {
    const W = walls([1, 1, 3, 3]);
    const T = new Uint32Array(SIZE * SIZE * S);
    put(T, 2, 2, { 0: 20 });
    const c = tracker(false).observe(0, W, T).compartments[0];
    for (const key of ['carried', 'geneCount', 'decoyCount', 'coverTiles']) expect(key in c).toBe(false);
    expect(() => growCensus({ step: 0, compartments: [c], stranded: [], strandedBare: [], strandedHalo: [], strandedSmall: [] }, LAYOUT)).toThrow(/grow option/);
    expect(() => new CompartmentTracker(SIZE, SIZE, 6, 1, { grow: LAYOUT })).toThrow(/GROW tracker/);
    expect(() => new CompartmentTracker(SIZE, SIZE, 7, 2, { grow: LAYOUT })).toThrow(/GROW tracker/);
  });

  it('parasite share: the parasite is entry `genes`; the total takes every species when the species count is given', () => {
    const copies = [10, 5, 3, 0, 2, 0, 0];
    expect(parasiteShare(copies, 1)).toBe(5 / 15); // the first-rung default: entries 0 and 1 only
    expect(parasiteShare(copies, 1, 7)).toBe(5 / 20); // GROW: copies[1] over the sum of all seven
    expect(parasiteShare([10, 5, 0, 0, 0, 0, 0], 1, 7)).toBe(parasiteShare([10, 5], 1)); // with every slot empty they agree
    expect(parasiteShare([0, 0, 0, 0, 0, 0, 0], 1, 7)).toBe(null);
    expect(parasiteShare([4, 4, 2], 2)).toBe(0.2); // unchanged for two genes and a parasite
    expect(parasiteShare([0, 0, 9, 0, 0, 0, 0], 1, 7)).toBe(0);
  });

  it('the census readout: mean gene and decoy counts, compartments at each count, carriers and cover per kind', () => {
    const W = walls([1, 1, 3, 3], [6, 1, 8, 3], [11, 1, 13, 3]);
    const T = new Uint32Array(SIZE * SIZE * S);
    put(T, 2, 2, { 0: 10, 2: 8, 3: 8, 4: 8, 5: 8, 6: 8 }); // every kind: G = 4, D = 2
    put(T, 7, 2, { 0: 10, 2: 9 }); // core and keeper: G = 2
    put(T, 11, 1, { 0: 2, 1: 50 }); // two core copies in a corner and parasites: G = 0
    const t = tracker();
    const c = t.observe(0, W, T);
    const g = growCensus(c, LAYOUT);
    expect(g.compartments).toBe(3);
    expect(g.meanGeneCount).toBe(2);
    expect(g.meanDecoyCount).toBe(2 / 3);
    expect(g.atCount).toEqual([1, 0, 1, 0, 1]);
    expect(g.carriers).toEqual([2, 2, 1, 1, 1, 1]);
    expect(g.cover).toEqual([22 / 27, 18 / 27, 9 / 27, 9 / 27, 9 / 27, 9 / 27]);
    expect(g.coverCarriers).toEqual([1, 1, 1, 1, 1, 1]);
    // A census with no compartment has no count.
    const none = growCensus(tracker().observe(0, new Uint32Array(SIZE * SIZE), T), LAYOUT);
    expect([none.compartments, none.meanGeneCount, none.meanDecoyCount]).toEqual([0, null, null]);
    expect(none.cover).toEqual([null, null, null, null, null, null]);
    expect(none.coverCarriers).toEqual([null, null, null, null, null, null]);
    // The labels of the last census name the compartment of each tile: 1 + its index in `compartments`.
    const labels = t.labels!;
    c.compartments.forEach((k, idx) => {
      let area = 0;
      for (let i = 0; i < labels.length; i++) if (labels[i] === idx + 1) area++;
      expect(area).toBe(k.area);
    });
    expect(labels[0]).toBe(0);
    expect(tracker().labels).toBe(null);
  });

  it('gene count is a trait for the existing heredity and response readouts', () => {
    const trait = (copies: number[]) => growGeneCountTrait(copies, LAYOUT);
    const t = tracker();
    // Two compartments; the left one (G = 2) splits in two, the right one (G = 1) dies.
    const W0 = walls([1, 1, 6, 2], [10, 10, 12, 12]);
    const T0 = new Uint32Array(SIZE * SIZE * S);
    put(T0, 2, 1, { 0: 10, 2: 10 });
    put(T0, 5, 1, { 0: 10, 2: 10 });
    put(T0, 11, 11, { 0: 10 });
    const start = t.observe(0, W0, T0);
    const win = new DescentWindow(start, trait);
    const W1 = walls([1, 1, 2, 2], [5, 1, 6, 2]);
    const T1 = new Uint32Array(SIZE * SIZE * S);
    put(T1, 2, 1, { 0: 10, 2: 10 });
    put(T1, 5, 1, { 0: 10, 2: 10 });
    const end = t.observe(50, W1, T1);
    win.update(end);
    const r = win.finish(end);
    // The G = 2 compartment left two descendants and the G = 1 compartment none: the mean rose by selection alone.
    expect([r.n, r.zStart, r.zEnd, r.meanW]).toEqual([2, 1.5, 2, 1]);
    expect(r.between).toBe(0.5);
    expect(r.within).toBe(0);
    const h = heredity(t.fissionRecords, trait);
    expect(t.fissionRecords.length).toBe(1);
    expect(t.fissionRecords[0].parent).toEqual([20, 0, 20, 0, 0, 0, 0]);
    expect(h.pairs).toBe(2);
  });
});

describe('droplet genes GROW observer: carriers by line of descent (stage 0c)', () => {
  const comp = (uid: number, parentUid: number): Compartment => ({ uid, parentUid, bornStep: 0, area: 4, wall: 4096, cx: 0, cy: 0, copies: [], complete: true });
  const census = (step: number, comps: Compartment[]): Census => ({ step, compartments: comps, stranded: [], strandedBare: [], strandedHalo: [], strandedSmall: [] });

  it('splits the compartments of a later census by whether they carry the set and by the line they descend from', () => {
    // Start: 1 and 2 are carriers, 3 and 4 are not.
    const start = census(100, [comp(1, 0), comp(2, 0), comp(3, 0), comp(4, 0)]);
    const d = new CarrierDescent(start, [1, 2]);
    const carriers = new Set<number>([1, 2]);
    const is = (c: Compartment) => carriers.has(c.uid);
    expect(d.counts(start, is)).toEqual({ compartments: 4, carriersFromCarriers: 2, carriersFromNon: 0, nonFromCarriers: 0, nonFromNon: 2, orphanCarriers: 0, orphanNon: 0 });
    // Next census: 1 split (daughter 5), 3 split (daughter 6), 4 died, 7 appeared from nowhere.
    const c1 = census(150, [comp(1, 0), comp(5, 1), comp(2, 0), comp(3, 0), comp(6, 3), comp(7, 0)]);
    d.update(c1);
    carriers.add(5); // the daughter of a carrier carries the set
    carriers.delete(2); // 2 lost it
    carriers.add(6); // a non-carrier's daughter acquired it
    carriers.add(7); // an orphan that carries it
    expect(d.counts(c1, is)).toEqual({ compartments: 6, carriersFromCarriers: 2, carriersFromNon: 1, nonFromCarriers: 1, nonFromNon: 1, orphanCarriers: 1, orphanNon: 0 });
    // A granddaughter keeps the line of its grandmother; a daughter of an orphan stays an orphan.
    const c2 = census(200, [comp(8, 5), comp(9, 6), comp(10, 7), comp(3, 0)]);
    d.update(c2);
    carriers.add(8);
    expect(d.counts(c2, is)).toEqual({ compartments: 4, carriersFromCarriers: 1, carriersFromNon: 0, nonFromCarriers: 0, nonFromNon: 2, orphanCarriers: 0, orphanNon: 1 });
    expect(() => new CarrierDescent(start, [99])).toThrow(/not a compartment/);
  });

  it('follows the tracker\'s ids through a real split: both daughters of a marked compartment are on its line', () => {
    const t = tracker();
    const W0 = walls([1, 1, 6, 2], [10, 10, 12, 12]);
    const T0 = new Uint32Array(SIZE * SIZE * S);
    put(T0, 2, 1, { 0: 10, 2: 10 });
    put(T0, 5, 1, { 0: 10, 2: 10 });
    put(T0, 11, 11, { 0: 10 });
    const start = t.observe(0, W0, T0);
    const marked = start.compartments.filter((c) => c.carried![1]).map((c) => c.uid);
    expect(marked.length).toBe(1);
    const d = new CarrierDescent(start, marked);
    const W1 = walls([1, 1, 2, 2], [5, 1, 6, 2], [10, 10, 12, 12]);
    const T1 = new Uint32Array(SIZE * SIZE * S);
    put(T1, 2, 1, { 0: 10, 2: 10 }); // one daughter keeps the keeper
    put(T1, 5, 1, { 0: 10 }); // the other lost it
    put(T1, 11, 11, { 0: 10, 2: 9 }); // the unmarked compartment acquired it
    const next = t.observe(50, W1, T1);
    d.update(next);
    expect(d.counts(next, (c) => c.carried![1])).toEqual({ compartments: 3, carriersFromCarriers: 1, carriersFromNon: 1, nonFromCarriers: 1, nonFromNon: 0, orphanCarriers: 0, orphanNon: 0 });
  });
});
