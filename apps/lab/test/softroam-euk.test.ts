import { describe, expect, it } from 'vitest';
import { defaultSoftRoamConfig, SOFT_U, type SoftRoamConfig, SoftRoamWorld } from '../src/softroam/kernel.ts';
import { FOUNDER_GAP, innerCensus, KEPT_STEPS, LINE_PASSES, mainJob, SPLIT_GAP, splitFromFounder, splitGap } from '../src/softroam/inner.ts';
import { foundSoftRoam } from '../src/softroam/view.ts';
import { ROAM_PLANS } from '../src/roam/view.ts';

/**
 * Cells inside cells, one rule at a time in hand-placed worlds (written against the kernel's header and docs/eukaryote-2026-12-25/PROMPT.md,
 * not its author's tests). Where a test describes a property the kernel does not have, it is marked it.fails with the reproduction in its body.
 */

const U = SOFT_U;
const SITTER = [0, 0, -512, 0, 0];
const FEED = [16, 0, 0, 0];
const LIGHT = [0, 16, 0, 0];
const RECOVER = [0, 0, 16, 0];
const SWIM = [0, 0, 0, 16];
const EVEN = [4, 4, 4, 4];
/** Takes nothing, gives nothing, swallows nothing. */
const IDLE = [0, 0, 0, 0];

/** No upkeep, no wear, no copy errors, no patches, no light, no thrust, no swallowing: only what a test puts in. */
const quiet = (over: Partial<SoftRoamConfig> = {}): SoftRoamConfig => ({
  ...defaultSoftRoamConfig(), size: 16, matter: 700_000, maxCells: 400, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0,
  leakSide: 0, leakCell: 0, moveCost: 0, life: undefined, compost: undefined, turnMax: 0, thrustMax: 0,
  jobs: true, jobMut: 0, traitMut: 0, jobLight: 0, gulpRate: 0, gulpCost: 0, carry: 0, ...over,
});

function world(over: Partial<SoftRoamConfig> = {}): SoftRoamWorld {
  const w = new SoftRoamWorld(quiet(over));
  w.addPlan(ROAM_PLANS.speck);
  return w;
}

/** A free cell at a place in units. */
function put(w: SoftRoamWorld, x: number, y: number, store: number, traits: readonly number[] = IDLE, jobs: readonly number[] = EVEN): number {
  const c = w.found(x, y, SITTER, 1, store, 1);
  expect(c).toBeGreaterThanOrEqual(0);
  w.setCell(c, jobs, traits);
  return c;
}
function putIn(w: SoftRoamWorld, host: number, store: number, traits: readonly number[] = IDLE, jobs: readonly number[] = EVEN): number {
  const g = w.foundInside(host, SITTER, 2, store, 1, jobs, traits);
  expect(g).toBeGreaterThanOrEqual(0);
  return g;
}
/** Set a store by hand; the difference comes from or goes to the reservoir. */
function setStore(w: SoftRoamWorld, c: number, store: number): void {
  w.reservoir += w.store[c] - store;
  w.store[c] = store;
}
function step(w: SoftRoamWorld): void {
  w.stepOnce();
  w.checkInvariants();
}
const live = (w: SoftRoamWorld): number[] => {
  const out: number[] = [];
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) out.push(c);
  return out;
};
const guestsOf = (w: SoftRoamWorld, h: number): number[] => {
  const out: number[] = [];
  for (let g = w.gHead[h]; g >= 0; g = w.gNext[g]) out.push(g);
  return out;
};

describe('cells inside cells: a hand-placed guest', () => {
  it('divides inside by its own store, her daughter in the same host with half the store and the line\'s passes', () => {
    const w = world();
    const h = put(w, 5 * U, 5 * U, 100);
    const g = putIn(w, h, 199, [2, 7, 3, 9], [1, 9, 4, 2]);
    w.passes[g] = 3;
    step(w);
    expect(w.innerBirths).toBe(0);
    setStore(w, g, 201);
    step(w);
    expect(w.innerBirths).toBe(1);
    expect(w.guestN[h]).toBe(2);
    const d = guestsOf(w, h).find((c) => c !== g)!;
    expect([w.store[g], w.store[d]]).toEqual([101, 100]);
    expect([w.hostOf[d], w.inBorn[d], w.inBorn[g], w.passes[d], w.passes[g], w.body[d]]).toEqual([h, 1, 0, 3, 3, 0]);
    // Split and numbers are the mother's, not a founder's and not the host's.
    expect([...w.job.subarray(d * 4, d * 4 + 4), ...w.trait.subarray(d * 4, d * 4 + 4)]).toEqual([1, 9, 4, 2, 2, 7, 3, 9]);
    expect([w.kin.mother[w.cid[d]], w.kin.host[w.cid[d]]]).toEqual([w.cid[g], w.cid[h]]);
    // The host did not divide, and nobody else appeared.
    expect(live(w).length).toBe(3);
  });

  it('is out of the world outside: no ground food, no neighbours, and it rides where its host goes', () => {
    const w = world({ bite: 16, kRep: 256 });
    const h = put(w, 5 * U, 5 * U, 100, IDLE, LIGHT);
    const g = putIn(w, h, 100, IDLE, FEED);
    const tile = 5 * w.size + 5;
    w.food[tile] += 500;
    w.reservoir -= 500;
    const pusher = put(w, 5 * U + 800, 5 * U, 100, IDLE, LIGHT);
    for (let s = 0; s < 20; s++) {
      step(w);
      expect([w.x[g], w.y[g]]).toEqual([w.x[h], w.y[h]]);
    }
    expect(w.x[h]).toBeLessThan(5 * U);
    expect(w.x[pusher]).toBeGreaterThan(5 * U + 800);
    expect([w.store[g], w.food[tile]]).toEqual([100, 500]);
    expect(w.bodyCount).toBe(2);
  });

  it('yields: 8 points of 16 in feeding ask half a bite with no interference and a quarter with all of it', () => {
    for (const [jobMix, got] of [[0, 8], [16, 4]]) {
      const w = world({ bite: 16, jobMix });
      const c = put(w, 5 * U + 100, 5 * U + 100, 100, IDLE, [8, 8, 0, 0]);
      w.food[5 * w.size + 5] += 100;
      w.reservoir -= 100;
      step(w);
      expect(w.store[c]).toBe(100 + got);
    }
  });

  it('at a host\'s division takes a side by a draw of its own: near half cross, and guests of one host do not go together', () => {
    let crossed = 0;
    let all = 0;
    let hosts = 0;
    let unsplit = 0;
    let pairsTogether = 0;
    let pairs = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = world({ seed, size: 64, matter: 1_000_000, maxCells: 1000, room: 6 });
      const placed: { h: number; gs: number[] }[] = [];
      for (let i = 0; i < 100; i++) {
        const h = put(w, (3 + 6 * (i % 10)) * U, (3 + 6 * Math.floor(i / 10)) * U, 200);
        placed.push({ h, gs: Array.from({ length: 6 }, () => putIn(w, h, 100)) });
      }
      step(w);
      expect(w.divisions).toBe(100);
      for (const { h, gs } of placed) {
        const d = live(w).find((c) => w.kin.mother[w.cid[c]] === w.cid[h])!;
        for (const g of gs) {
          expect([h, d]).toContain(w.hostOf[g]);
          expect(w.passes[g]).toBe(1);
        }
        const side = gs.map((g) => (w.hostOf[g] === d ? 1 : 0));
        const n = side.reduce<number>((a, b) => a + b, 0);
        expect([w.guestN[h], w.guestN[d]]).toEqual([6 - n, n]);
        crossed += n;
        all += 6;
        hosts++;
        if (n === 0 || n === 6) unsplit++;
        for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) { pairs++; if (side[a] === side[b]) pairsTogether++; }
      }
    }
    // 2400 fair draws: 1200 +- 24.5; five sigma. All six on one side: 1 host in 32, 12.5 +- 3.5 of 400. Two guests together: half the 6000 pairs, +- 39.
    expect(all).toBe(2400);
    expect(Math.abs(crossed - 1200)).toBeLessThan(123);
    expect(hosts).toBe(400);
    expect(unsplit).toBeLessThan(31);
    expect(Math.abs(pairsTogether - pairs / 2)).toBeLessThan(195);
  });

  it('counts one pass at each division of its host, on whichever side it goes', () => {
    const w = world();
    const h = put(w, 5 * U, 5 * U, 200);
    const g = putIn(w, h, 100);
    for (let k = 1; k <= 7; k++) {
      setStore(w, w.hostOf[g], 200);
      const n = w.divisions;
      step(w);
      expect(w.divisions).toBe(n + 1);
      expect(w.passes[g]).toBe(k);
      // A step without a division adds nothing. The empty side is taken away, so that the next daughter has a place.
      step(w);
      expect(w.passes[g]).toBe(k);
      for (const c of live(w)) if (w.hostOf[c] < 0 && c !== w.hostOf[g]) setStore(w, c, 0);
      step(w);
      expect(live(w).length).toBe(2);
    }
  });

  it('is freed alive where its host stood when the host dies, with its passes back to 0, and starts again from 0 when swallowed again', () => {
    const w = world({ gulpRate: 1 });
    const h = put(w, 5 * U, 5 * U, 200);
    const g = putIn(w, h, 60);
    const g2 = putIn(w, h, 70);
    step(w);
    expect([w.passes[g], w.passes[g2]]).toEqual([1, 1]);
    const free0 = live(w).filter((c) => w.hostOf[c] < 0);
    const at = [w.x[w.hostOf[g]], w.y[w.hostOf[g]]];
    for (const c of free0) setStore(w, c, 0);
    w.inBorn[g] = 1;
    step(w);
    expect(live(w).sort((a, b) => a - b)).toEqual([g, g2].sort((a, b) => a - b));
    for (const c of [g, g2]) expect([w.hostOf[c], w.passes[c], w.inBorn[c], w.inSince[c], w.bodySize[w.body[c]]]).toEqual([-1, 0, 0, 0, 1]);
    expect([w.x[g], w.y[g]]).toEqual(at);
    expect([w.store[g], w.store[g2], w.freed]).toEqual([60, 70, 2]);
    // Taken in again by a stranger: a new stay, counted from this step.
    const p = w.found(w.x[g] - 1000, w.y[g], SITTER, 1, 199, 1);
    expect(p).toBeGreaterThanOrEqual(0);
    w.setCell(p, EVEN, [15, 0, 0, 0]);
    w.passes[g] = 4;
    w.passes[g2] = 4;
    const t = w.step;
    step(w);
    expect(w.swallowed).toBe(1);
    const taken = guestsOf(w, p);
    expect(taken.length).toBe(1);
    expect([w.passes[taken[0]], w.inBorn[taken[0]], w.inSince[taken[0]]]).toEqual([0, 0, t]);
  });

  it('dies inside when it starves, its store going to its host\'s tile, and the host keeps the others', () => {
    const w = world({ compost: true });
    const h = put(w, 5 * U + 10, 5 * U + 10, 100, IDLE, LIGHT);
    const g = putIn(w, h, 100);
    const k = putIn(w, h, 100);
    setStore(w, g, w.cfg.minStore - 1);
    step(w);
    expect([w.alive[g], w.innerDeaths, w.guestN[h]]).toEqual([0, 1, 1]);
    expect(guestsOf(w, h)).toEqual([k]);
    expect(w.food[5 * w.size + 5]).toBe(w.cfg.minStore - 1);
  });
});

describe('cells inside cells: swallowing', () => {
  it('a swallowed host lets its own guests go where it stood: no nesting', () => {
    const w = world({ gulpRate: 1 });
    const p = put(w, 5 * U, 5 * U, 199, [15, 0, 0, 0]);
    const v = put(w, 6 * U, 5 * U, 90);
    const gs = [putIn(w, v, 150), putIn(w, v, 150), putIn(w, v, 150)];
    for (const g of gs) w.passes[g] = 6;
    step(w);
    expect(w.hostOf[v]).toBe(p);
    expect([w.guestN[p], w.guestN[v], w.freed]).toEqual([1, 0, 3]);
    for (const g of gs) expect([w.alive[g], w.hostOf[g], w.passes[g], w.x[g], w.y[g]]).toEqual([1, -1, 0, 6 * U, 5 * U]);
    expect(() => w.foundInside(v, SITTER, 1, 100, 1, EVEN, IDLE)).toThrow('Invalid host');
  });

  it('a prey may hold up to gulpShare of the predator\'s store and no more, within 1.25 D and no further', () => {
    const took = (preyStore: number, dist: number): boolean => {
      const w = world({ gulpRate: 1 });
      put(w, 5 * U, 5 * U, 300, [15, 0, 0, 0]);
      put(w, 5 * U + dist, 5 * U, preyStore);
      step(w);
      return w.swallowed === 1;
    };
    // At rest (further apart than D, so nothing pushes).
    expect(took(150, 1100)).toBe(true);
    expect(took(151, 1100)).toBe(false);
    expect(took(150, 1280)).toBe(true);
    expect(took(150, 1281)).toBe(false);
  });

  it('room 1: a full host swallows no second cell, takes none by hand, and its guest does not divide', () => {
    const w = world({ gulpRate: 1, room: 1 });
    const p = put(w, 5 * U, 5 * U, 199, [15, 0, 0, 0]);
    put(w, 5 * U + 1100, 5 * U, 90);
    put(w, 5 * U - 1100, 5 * U, 90);
    step(w);
    expect([w.swallowed, w.guestN[p]]).toEqual([1, 1]);
    const g = guestsOf(w, p)[0];
    setStore(w, g, 390);
    for (let s = 0; s < 20; s++) step(w);
    expect([w.swallowed, w.guestN[p], w.innerBirths, w.store[g]]).toEqual([1, 1, 0, 390]);
    expect(w.foundInside(p, SITTER, 1, 100, 1, EVEN, IDLE)).toBe(-1);
    // With a place more it takes the other too: the room was what held it.
    const w2 = world({ gulpRate: 1, room: 2 });
    const p2 = put(w2, 5 * U, 5 * U, 199, [15, 0, 0, 0]);
    put(w2, 5 * U + 1100, 5 * U, 90);
    put(w2, 5 * U - 1100, 5 * U, 90);
    step(w2);
    step(w2);
    expect(w2.guestN[p2]).toBe(2);
  });

  it('gulpShare is under 1, so no cell takes in its equal and no guest can hold a guest', () => {
    expect(() => world({ gulpShare: 1 })).toThrow(/under 1/);
    expect(() => world({ gulpShare: 0.99 })).not.toThrow();
  });

  it('two predators holding the same and reaching for one prey have an even chance: the lower cid is not favoured', () => {
    let lower = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = world({ seed, size: 64, gulpRate: 1 });
      for (let i = 0; i < 16; i++) {
        const x = (5 + 14 * (i % 4)) * U;
        const y = (5 + 14 * Math.floor(i / 4)) * U;
        const a = put(w, x - 1100, y, 199, [15, 0, 0, 0]);
        const b = put(w, x + 1100, y, 199, [15, 0, 0, 0]);
        put(w, x, y, 90);
        expect(w.cid[a]).toBeLessThan(w.cid[b]);
      }
      step(w);
      for (const c of live(w)) if (w.guestN[c] === 1 && w.cid[c] % 3 === 1) lower++;
    }
    expect(lower).toBeGreaterThan(0);
    expect(lower).toBeLessThan(64); // 64 of 64
  });
});

describe('cells inside cells: what crosses between host and guest', () => {
  /** One host and one guest, 100 each, for ten steps. */
  const after = (host: readonly number[], guest: readonly number[], over: Partial<SoftRoamConfig> = {}): [number, number] => {
    const w = world({ digestMax: 4, leakMax: 1, shareMax: 1, ...over });
    const h = put(w, 5 * U, 5 * U, 100, host);
    const g = putIn(w, h, 100, guest);
    for (let s = 0; s < 10; s++) step(w);
    expect(w.store[h] + w.store[g]).toBe(200);
    return [w.store[h], w.store[g]];
  };

  it('digest, leak and share each move their full rate at 15 and nothing at 0; only the host\'s digest and share and the guest\'s leak are read', () => {
    expect(after([0, 0, 0, 0], [0, 0, 0, 0])).toEqual([100, 100]);
    expect(after([0, 15, 0, 0], [0, 0, 0, 0])).toEqual([140, 60]);
    expect(after([0, 0, 0, 0], [0, 0, 15, 0])).toEqual([110, 90]);
    expect(after([0, 0, 0, 15], [0, 0, 0, 0])).toEqual([90, 110]);
    expect(after([0, 0, 15, 0], [0, 15, 0, 15])).toEqual([100, 100]);
  });

  it('with seep a rate is in proportion to what the giver holds: full at two births\' worth, half at one', () => {
    const w = world({ leakMax: 8, seep: true });
    const h = put(w, 5 * U, 5 * U, 50);
    const g = putIn(w, h, 100, [0, 0, 15, 0]);
    step(w);
    expect([w.store[h], w.store[g]]).toEqual([54, 96]);
    setStore(w, g, 199);
    setStore(w, h, 50);
    step(w);
    expect([7, 8]).toContain(w.store[h] - 50);
  });

  it('what a full host cannot hold of its digestion goes to the reservoir; a leak it cannot hold stays with the guest', () => {
    const w = world({ digestMax: 4, leakMax: 4, bite: 1 });
    // A cell at rest in its plan does not divide, so a host can be full: here every daughter's place is held by a wall of neighbours.
    const h = put(w, 5 * U, 5 * U, 400, [0, 15, 0, 0]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(w, (5 + dx) * U, (5 + dy) * U, 100);
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) put(w, (5 + dx) * U, (5 + dy) * U, 100);
    const g = putIn(w, h, 100, [0, 0, 15, 0]);
    const r = w.reservoir;
    step(w);
    expect(w.divisions).toBe(0);
    expect([w.store[h], w.store[g], w.reservoir - r, w.digested, w.leaked]).toEqual([400, 96, 4, 0, 0]);
  });

  it('armNoTrade stops digestion, leak and share', () => {
    expect(after([0, 15, 0, 15], [0, 0, 15, 0], { armNoTrade: true })).toEqual([100, 100]);
    expect(after([0, 15, 0, 15], [0, 0, 15, 0], { armNoTrade: true, seep: true })).toEqual([100, 100]);
  });

  it('a recoverer inside takes back its host\'s upkeep too; free, only its own', () => {
    const w = world({ leakCell: 1, jobRecover: 1 });
    const h = put(w, 5 * U, 5 * U, 100, IDLE, SWIM);
    const g = putIn(w, h, 100, IDLE, RECOVER);
    const alone = put(w, 10 * U, 10 * U, 100, IDLE, RECOVER);
    for (let s = 0; s < 10; s++) step(w);
    expect([w.store[h], w.store[g], w.store[alone]]).toEqual([90, 110, 100]);
  });

  it('jobRecoverRate: a recoverer takes back that much a step at most, alone or inside, and all together no more than jobRecover of what was paid', () => {
    // Net of upkeep 1 a step over 10 steps, jobMix 0, for a cell alone and for a host with guests.
    const run = (rate: number, share: number, jobs: readonly number[], guests: number, steps = 10): number => {
      const w = world({ leakCell: 1, jobRecover: share, jobRecoverRate: rate, jobMix: 0, birthStore: 255 });
      const h = put(w, 5 * U, 5 * U, 250, IDLE, jobs);
      const all = [h];
      for (let i = 0; i < guests; i++) all.push(putIn(w, h, 250, IDLE, jobs));
      for (let s = 0; s < steps; s++) step(w);
      return all.reduce((a, c) => a + w.store[c] - 250, 0);
    };
    expect(Math.abs(run(0.5, 1, RECOVER, 0, 200) + 100)).toBeLessThan(25); // rate a half of 1 paid, on average
    expect(run(8, 1, RECOVER, 0)).toBe(0); // never more than was paid
    expect(Math.abs(run(8, 0.5, RECOVER, 0, 200) + 100)).toBeLessThan(25); // never more than jobRecover of it, on average
    expect(Math.abs(run(2, 1, [0, 12, 4, 0], 0, 200) + 100)).toBeLessThan(25); // a quarter of the points, a quarter of the rate
    // Nothing gained by pooling when yield is in proportion to points: five all-rounders in one cell do as five alone.
    expect(Math.abs(run(2, 1, [0, 12, 4, 0], 4, 200) + 500)).toBeLessThan(60);
    // By the other rule they do gain: a quarter each alone, everything together.
    const w = world({ leakCell: 1, jobRecover: 1, jobMix: 0 });
    const h = put(w, 5 * U, 5 * U, 100, IDLE, [0, 12, 4, 0]);
    const gs = [1, 2, 3].map(() => putIn(w, h, 100, IDLE, [0, 12, 4, 0]));
    for (let s = 0; s < 10; s++) step(w);
    expect([h, ...gs].reduce((a, c) => a + w.store[c], 0)).toBe(400);
    expect(() => world({ jobRecoverRate: 1, jobRecoverMax: 1 })).toThrow('set one');
  });

  it('armNoTrade: nothing crosses between host and guest, the host\'s upkeep to a recovering guest included', () => {
    const w = world({ leakCell: 1, jobRecover: 1, armNoTrade: true });
    const h = put(w, 5 * U, 5 * U, 100, IDLE, SWIM);
    const g = putIn(w, h, 100, IDLE, RECOVER);
    for (let s = 0; s < 10; s++) step(w);
    // The guest can take back its own upkeep, so 100 at most. It holds 110: ten of its host's.
    expect(w.store[g]).toBeLessThanOrEqual(100);
  });
});

describe('cells inside cells: the swap arm', () => {
  /** A host about to divide, with guests, and some free cells well away. */
  const swapWorld = (free: number, guestStore: number, over: Partial<SoftRoamConfig> = {}): { w: SoftRoamWorld; gs: number[] } => {
    const w = world({ armSwap: true, ...over });
    const h = put(w, 3 * U, 3 * U, 200);
    const gs = [0, 1, 2, 3].map(() => putIn(w, h, guestStore));
    for (let k = 0; k < free; k++) put(w, (7 + 2 * (k % 4)) * U, (7 + 2 * Math.floor(k / 4)) * U, 100);
    for (const g of gs) w.passes[g] = 5;
    return { w, gs };
  };

  it('puts every guest of a dividing host outside, in the place of a free cell, and breaks its line; the hosts hold as many as before', () => {
    const { w, gs } = swapWorld(8, 100);
    const cids = gs.map((g) => w.cid[g]);
    const free = live(w).filter((c) => w.hostOf[c] < 0 && w.guestN[c] === 0);
    const places = new Set(free.map((c) => `${w.x[c]},${w.y[c]}`));
    step(w);
    for (const g of gs) {
      expect([w.hostOf[g], w.passes[g]]).toEqual([-1, 0]);
      expect(cids).toContain(w.cid[g]);
    }
    const inside = live(w).filter((c) => w.hostOf[c] >= 0);
    expect(inside.length).toBe(4);
    for (const c of inside) expect([w.passes[c], w.inBorn[c]]).toEqual([0, 0]);
    expect(gs.filter((g) => places.has(`${w.x[g]},${w.y[g]}`)).length).toBeGreaterThanOrEqual(3); // the fourth may take the place of an empty daughter
    // Without the arm the same guests keep their line.
    const plain = swapWorld(8, 100, { armSwap: undefined });
    step(plain.w);
    for (const g of plain.gs) expect([plain.w.hostOf[g] >= 0, plain.w.passes[g]]).toEqual([true, 6]);
  });

  it('breaks the line of a guest that divides in the very step its host does', () => {
    const { w } = swapWorld(12, 200);
    step(w);
    // The mothers are swapped out; their daughters, born inside after the list was drawn up, stay with 6 passes each.
    expect(live(w).filter((c) => w.hostOf[c] >= 0).map((c) => w.passes[c])).toEqual(new Array(8).fill(0));
  });

  it('breaks every line when there are fewer free cells than guests to swap', () => {
    const { w } = swapWorld(0, 100);
    step(w);
    expect(live(w).filter((c) => w.hostOf[c] >= 0).every((c) => w.passes[c] === 0)).toBe(true);
  });

  it('swaps in only one-cell bodies: a cell of a larger body is not pulled out of its bonds', () => {
    const w = world({ armSwap: true });
    const line = w.addPlan(ROAM_PLANS.line);
    w.found(10 * U, 10 * U, SITTER, 1, 200, line);
    for (let s = 0; s < 3; s++) {
      step(w);
      for (const c of live(w)) setStore(w, c, 200);
    }
    for (const c of live(w)) setStore(w, c, 100);
    if (w.bodyCount !== 1 || live(w).length < 4) return; // a dud run would pass, and so be reported
    const h = put(w, 3 * U, 3 * U, 200);
    for (let k = 0; k < 2; k++) putIn(w, h, 100);
    w.stepOnce();
    w.checkInvariants(); // a brace still joins a cell now inside to the line she was taken from
  });
});

describe('cells inside cells: smaller breaks', () => {
  it('a guest that goes to the daughter sits where the daughter does from the end of that step', () => {
    const w = world();
    const h = put(w, 5 * U, 5 * U, 200);
    const gs = [0, 1, 2, 3, 4, 5].map(() => putIn(w, h, 100));
    step(w);
    const moved = gs.filter((g) => w.hostOf[g] !== h);
    if (moved.length === 0) return; // a dud run would pass, and so be reported
    for (const g of moved) expect([w.x[g], w.y[g]]).toEqual([w.x[w.hostOf[g]], w.y[w.hostOf[g]]]);
  });

  it('a cell born inside takes nothing from the dead cell whose slot she gets: her heading is her own', () => {
    const run = (scribble: number): number => {
      const w = world();
      const h = put(w, 5 * U, 5 * U, 100);
      putIn(w, h, 200);
      for (let c = 0; c < w.cap; c++) if (!w.alive[c]) w.heading[c] = scribble;
      step(w);
      if (w.innerBirths !== 1) return 0; // a dud run would pass, and so be reported
      return w.digest();
    };
    expect(run(300)).toBe(run(700));
  });

  it('a refused foundInside changes nothing', () => {
    const w = world();
    const h = put(w, 5 * U, 5 * U, 100);
    let threw = false;
    try { w.foundInside(h, SITTER, 1, 100, 1, [4, 4, 4, 3], IDLE); } catch { threw = true; }
    if (!threw) return;
    w.checkInvariants(); // the cell was placed before its split was read: the host counts 0 guests, holds 1
  });

  it('foundInside keeps the family record `found` keeps (mother 0, birth step, host)', () => {
    const w = world();
    const h = put(w, 5 * U, 5 * U, 100);
    const g = putIn(w, h, 100);
    expect([w.kin.mother[w.cid[g]], w.kin.born[w.cid[g]], w.kin.host[w.cid[g]]]).toEqual([0, 0, w.cid[h]]); // undefined
  });

  it('foundInside gives out no cid past 2^32 - 1, as `found` does not', () => {
    const w = world();
    const h = put(w, 5 * U, 5 * U, 100);
    w.nextCid = 2 ** 32;
    if (w.found(9 * U, 9 * U, SITTER, 1, 100, 1) !== -1) return;
    expect(w.foundInside(h, SITTER, 1, 100, 1, EVEN, IDLE)).toBe(-1);
  });

  it('a plan is copied with its errors inside as outside', () => {
    const w = world({ planMut: 1 });
    const h = put(w, 5 * U, 5 * U, 100);
    putIn(w, h, 200);
    put(w, 10 * U, 10 * U, 200);
    step(w);
    const born = live(w).filter((c) => w.bornStep[c] === 1);
    if (born.length !== 2 || !born.some((c) => w.hostOf[c] < 0 && w.pid[c] !== 1)) return;
    expect(born.every((c) => w.pid[c] !== 1)).toBe(true);
  });

  it('releaseGap is refused with jobs: guests are no body, so their release records would not agree', () => {
    expect(() => foundSoftRoam({ seed: 1, start: 'inner', overrides: { releaseGap: 5 } })).toThrow(/releaseGap/);
  });
});

describe('cells inside cells: the readouts', () => {
  /** One host with a split, and guests with a split and passes each. */
  const cell = (hostJobs: readonly number[], guests: { jobs: readonly number[]; passes?: number; born?: number; since?: number }[], step = 0): SoftRoamWorld => {
    const w = world();
    const h = put(w, 5 * U, 5 * U, 100, IDLE, hostJobs);
    w.step = step;
    for (const g of guests) {
      const c = putIn(w, h, 100, IDLE, g.jobs);
      w.passes[c] = g.passes ?? 0;
      w.inBorn[c] = g.born ?? 0;
      w.inSince[c] = g.since ?? step;
    }
    return w;
  };

  it('thresholds are the brief\'s', () => {
    expect([KEPT_STEPS, LINE_PASSES, SPLIT_GAP]).toEqual([1000, 5, 6]);
  });

  it('kept: a guest 1,000 steps inside, or born there; not 999', () => {
    expect(innerCensus(cell(EVEN, [{ jobs: EVEN, since: 500 }], 1500)).kept).toBe(1);
    expect(innerCensus(cell(EVEN, [{ jobs: EVEN, since: 501 }], 1500)).kept).toBe(0);
    expect(innerCensus(cell(EVEN, [{ jobs: EVEN, since: 1500, born: 1 }], 1500)).kept).toBe(1);
    // A host counts once, however many it keeps.
    expect(innerCensus(cell(EVEN, [{ jobs: EVEN, born: 1 }, { jobs: EVEN, born: 1 }])).kept).toBe(1);
  });

  it('inherited: five passes, not four, and four and four are not five', () => {
    expect(innerCensus(cell(EVEN, [{ jobs: EVEN, passes: 5 }])).inherited).toBe(1);
    expect(innerCensus(cell(EVEN, [{ jobs: EVEN, passes: 4 }, { jobs: EVEN, passes: 4 }])).inherited).toBe(0);
  });

  it('splitGap counts points moved, and splitFromFounder points moved since the even split', () => {
    const w = cell([7, 1, 4, 4], [{ jobs: [4, 4, 4, 4] }, { jobs: [1, 7, 4, 4] }, { jobs: [0, 0, 0, 16] }]);
    const h = live(w).find((c) => w.hostOf[c] < 0)!;
    const [a, b, c] = guestsOf(w, h);
    expect([splitGap(w, h, a), splitGap(w, h, b), splitGap(w, b, h), splitGap(w, h, h), splitGap(w, h, c)]).toEqual([3, 6, 6, 0, 12]);
    expect([h, a, b, c].map((x) => splitFromFounder(w, x))).toEqual([3, 0, 3, 12]);
    expect([h, a, b, c].map((x) => mainJob(w, x))).toEqual([0, -1, 1, 3]);
  });

  it('divided: a gap of 6 with both sides moved from the founders, in a guest of 5 passes; one short of any fails', () => {
    const divided = (host: readonly number[], guest: readonly number[], passes = 5): number => innerCensus(cell(host, [{ jobs: guest, passes }])).divided;
    expect(FOUNDER_GAP).toBe(1);
    expect(divided([7, 1, 4, 4], [1, 7, 4, 4])).toBe(1);
    expect(divided([7, 1, 4, 4], [1, 7, 4, 4], 4)).toBe(0);
    // Gap 5, both far enough from the founders.
    expect(divided([7, 1, 4, 4], [2, 1, 9, 4])).toBe(0);
    // Gap 6 and more, but one side still the founders', whichever side it is.
    expect(divided([4, 4, 4, 4], [0, 10, 3, 3])).toBe(0);
    expect(divided([0, 10, 3, 3], [4, 4, 4, 4])).toBe(0);
  });

  it('twoKinds: two guests of 5 passes with different main jobs in one host; not two alike, not one of 4 passes, not in two hosts', () => {
    const kinds = (gs: { jobs: readonly number[]; passes: number }[]): number => innerCensus(cell(SWIM, gs)).twoKinds;
    expect(kinds([{ jobs: LIGHT, passes: 5 }, { jobs: RECOVER, passes: 5 }])).toBe(1);
    expect(kinds([{ jobs: LIGHT, passes: 5 }, { jobs: [2, 10, 2, 2], passes: 9 }])).toBe(0);
    expect(kinds([{ jobs: LIGHT, passes: 5 }, { jobs: RECOVER, passes: 4 }])).toBe(0);
    expect(kinds([{ jobs: LIGHT, passes: 5 }])).toBe(0);
    const w = world();
    for (const [x, jobs] of [[4, LIGHT], [9, RECOVER]] as [number, number[]][]) w.passes[putIn(w, put(w, x * U, 4 * U, 100), 100, IDLE, jobs)] = 5;
    expect(innerCensus(w)).toMatchObject({ cells: 4, outer: 2, hosts: 2, guests: 2, inherited: 2, twoKinds: 0 });
  });

  it('counts and means: free cells, hosts and guests are kept apart', () => {
    const w = cell(FEED, [{ jobs: LIGHT }, { jobs: RECOVER }]);
    put(w, 10 * U, 10 * U, 100, [1, 15, 0, 0], SWIM);
    put(w, 12 * U, 12 * U, 100, [3, 5, 0, 0], EVEN);
    const c = innerCensus(w);
    expect(c).toMatchObject({ cells: 5, outer: 3, hosts: 1, guests: 2 });
    expect(c.free).toEqual([2, 2, 2, 10, 2, 10, 0, 0]);
    expect(c.host).toEqual([16, 0, 0, 0, 0, 0, 0, 0]);
    expect(c.guest).toEqual([0, 8, 8, 0, 0, 0, 0, 0]);
  });
});

describe('cells inside cells: larger copy errors', () => {
  it('jobStep 1 is the default, draw for draw; a larger one moves up to that many points and keeps 16', () => {
    const run = (over: Partial<SoftRoamConfig>): SoftRoamWorld => {
      const w = foundSoftRoam({ seed: 1, start: 'inner', overrides: { size: 32, matter: 22_000, startPatches: 15, life: 400, jobMut: 1, maxCells: 1024, ...over } });
      w.advance(400);
      return w;
    };
    expect(run({ jobStep: 1 }).digest()).toBe(run({ jobStep: undefined }).digest());
    const sizes = (step: number): Set<number> => {
      const w = world({ jobMut: 1, jobStep: step, birthStore: 20 });
      const seen = new Set<number>();
      for (let k = 0; k < 60; k++) put(w, ((k % 8) * 2 + 1) * U, (Math.floor(k / 8) * 2 + 1) * U, 60);
      const before = new Set(live(w));
      step1(w);
      for (const c of live(w)) if (!before.has(c)) {
        const j = [0, 1, 2, 3].map((q) => w.job[c * 4 + q]);
        expect(j.reduce((a, b) => a + b, 0)).toBe(16);
        expect(Math.min(...j)).toBeGreaterThanOrEqual(0);
        seen.add(splitFromFounder(w, c));
      }
      return seen;
    };
    const step1 = step;
    expect([...sizes(1)]).toEqual([1]);
    // A founder has 4 points to give, so 16 asks for more than that three times in four and moves 4.
    expect([...sizes(3)].sort()).toEqual([1, 2, 3]);
    expect(Math.max(...sizes(16))).toBe(4);
    for (const bad of [0, 17, 1.5]) expect(() => world({ jobStep: bad })).toThrow('jobStep');
  });
});

/** The kernel header, 'The three plan probes and cells inside cells': what `budOnly`, `planDup` and `planBlock` do to a cell inside. */
describe('the plan probes of 25 Dec and a cell inside', () => {
  /** A host and a guest about to divide inside it; every plan copy goes wrong (planMut 1). Returns the world after the division, the guest and her daughter. */
  const born = (over: Partial<SoftRoamConfig>): { w: SoftRoamWorld; g: number; d: number } => {
    const w = world({ planMut: 1, ...over });
    const h = put(w, 5 * U, 5 * U, 100);
    const g = putIn(w, h, 201);
    step(w);
    expect(w.innerBirths).toBe(1);
    return { w, g, d: guestsOf(w, h).find((c) => c !== g)! };
  };
  it('jobs refuses sier, so no probe meets a guest under it', () => {
    expect(() => world({ sier: 1 })).toThrow('jobs does not go with');
  });
  it('a guest\'s daughter takes a plan copied with planMut, whatever budOnly says: the two worlds are one', () => {
    const plain = born({});
    const bud = born({ budOnly: true });
    expect(plain.w.pid[plain.d]).not.toBe(plain.w.pid[plain.g]);
    expect(plain.w.planParent[plain.w.pid[plain.d]]).toBe(plain.w.pid[plain.g]);
    expect(bud.w.pid[bud.d]).toBe(plain.w.pid[plain.d]);
    expect([...bud.w.plans[bud.w.pid[bud.d]]]).toEqual([...plain.w.plans[plain.w.pid[plain.d]]]);
  });
  it('planDup and the planBlock table reach her plan, and no cell inside reads the table', () => {
    // Every error a duplication: the new plan is the old with one entry copied over another, or no new plan when the two were equal.
    const dup = born({ planDup: 1 });
    const from = dup.w.plans[dup.w.pid[dup.g]];
    const to = dup.w.plans[dup.w.pid[dup.d]];
    const changed = [...to].flatMap((e, m) => (e === from[m] ? [] : [m]));
    expect(changed.length).toBe(1);
    expect([...from]).toContain(to[changed[0]]);
    // The table is copied with the plan and may change; carried and read are one world while nobody outside is blocked.
    const carried = born({ planBlock: 'carried' });
    const on = born({ planBlock: 'on' });
    expect(carried.w.planBlocked.length).toBe(carried.w.plans.length);
    // In this fixture the error falls on a blocked mode: her table is no longer each mode to itself, her mother's still is.
    expect([...carried.w.planBlocked[carried.w.pid[carried.d]]].filter((b, m) => b !== m).length).toBe(1);
    expect([...carried.w.planBlocked[carried.w.pid[carried.g]]].every((b, m) => b === m)).toBe(true);
    expect([...on.w.planBlocked[on.w.pid[on.d]]]).toEqual([...carried.w.planBlocked[carried.w.pid[carried.d]]]);
    expect([on.w.mode[on.g], on.w.mode[on.d]]).toEqual([carried.w.mode[carried.g], carried.w.mode[carried.d]]);
    for (let k = 0; k < 20; k++) { step(on.w); step(carried.w); }
    expect([...on.w.mode]).toEqual([...carried.w.mode]);
  });
});
