import { describe, expect, it } from 'vitest';
import {
  defaultRoam3dConfig, R3_CC_ROUNDS, R3_PLANS, roam3dLabelFault, roam3dRootCount, roamHash, Roam3dWorld, type Roam3dFounder,
} from '../src/index.ts';

/**
 * A world of `n` one-cell founders on a grid, founder i put in slot slotOf(i), then joined into one chain by mother links.
 * The grid is 128 by 64 places a layer (a tile apart in x, two in z), 8,192 founders to a layer, and further layers a
 * tile apart in y: the default aquarium holds 16 layers, so 131,072 founders fit without two sharing a place (z used to
 * run on past the torus from 8,193, where a founder would wrap onto an earlier one and be refused). Each founder holds
 * 16 matter, so the world has at least 16 n.
 */
function chain(n: number, cap: number, slotOf: (i: number) => number): { w: Roam3dWorld; slots: number[] } {
  const w = new Roam3dWorld({ ...defaultRoam3dConfig(), cap, startPatches: 0, matter: Math.max(1_000_000, 16 * n) });
  const fs: Roam3dFounder[] = [];
  for (let i = 0; i < n; i++) {
    fs.push({ x: (i % 128) * 1024, y: 4096 + Math.floor(i / 8192) * 1024, z: (Math.floor(i / 128) % 64) * 2048, chase: 0, drive: 0, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 1, store: 16 });
  }
  const slots = w.found(fs, fs.map((_, i) => slotOf(i)));
  expect(slots.every((s) => s >= 0)).toBe(true);
  // Chain order is a second permutation (by a hash), so neither the chain nor the slots follow the cid order.
  for (let i = 1; i < n; i++) w.cells.mother[slots[i]] = slots[i - 1];
  return { w, slots };
}

function bitrev(i: number, bits: number): number {
  let r = 0;
  for (let b = 0; b < bits; b++) r |= ((i >>> b) & 1) << (bits - 1 - b);
  return r;
}

function randomPerm(n: number, seed: number): number[] {
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = roamHash(seed, 0, i, 77) % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

function orders(n: number, cap: number): Record<string, (i: number) => number> {
  const bits = Math.log2(cap);
  const rnd = randomPerm(cap, 5);
  const rnd2 = randomPerm(cap, 9);
  return {
    sorted: (i) => i,
    reversed: (i) => cap - 1 - i,
    interleaved: (i) => (i < n / 2 ? 2 * i : 2 * (i - Math.floor(n / 2)) + 1),
    bitReversed: (i) => bitrev(i, bits),
    random: (i) => rnd[i],
    random2: (i) => rnd2[i],
    // The lowest slot in the middle of the chain, rising toward both ends.
    middleOut: (i) => { const m = Math.floor(n / 2); return i >= m ? 2 * (i - m) : 2 * (m - i) - 1; },
  };
}

describe('softroam3d body labelling', () => {
  // The last is the largest body a world can hold: every slot of the largest cap, in one chain.
  for (const [n, cap] of [[200, 256], [1024, 1024], [8192, 8192], [131072, 131072]] as const) {
    it(`a ${n}-cell chain converges inside ${R3_CC_ROUNDS} rounds whatever the slot order (cap ${cap})`, () => {
      const rounds: Record<string, number> = {};
      for (const [name, slotOf] of Object.entries(orders(n, cap))) {
        const { w, slots } = chain(n, cap, slotOf);
        expect(new Set(slots).size, name).toBe(n);
        const r = w._labelOnly();
        rounds[name] = r;
        expect(r, name).toBeLessThan(R3_CC_ROUNDS);
        expect(w.componentsConverged(), name).toBe(true);
        expect(w.ccUnconverged, name).toBe(0);
        // One body; its root is the slot of the lowest cid.
        let minSlot = slots[0];
        for (const s of slots) if (w.cells.cid[s] < w.cells.cid[minSlot]) minSlot = s;
        let wrong = 0;
        for (const s of slots) if (w.cells.root[s] !== minSlot) wrong++;
        expect(wrong, name).toBe(0);
        // The independent check (union-find, no code shared with the labelling) agrees.
        expect(roam3dLabelFault(w.cells, cap), name).toBeNull();
        expect(roam3dRootCount(w.cells, cap), name).toBe(1);
      }
      // Recorded for the contract: rounds used per ordering.
      console.log(`chain ${n}: ${JSON.stringify(rounds)}`);
    }, 120_000);
  }

  it('the check notices labels that have not converged', () => {
    const { w, slots } = chain(200, 256, (i) => 255 - i);
    w._labelOnly();
    expect(w.componentsConverged()).toBe(true);
    // Join a new cell to the chain without relabelling: an edge with unequal labels remains.
    const extra = w.found([{ x: 100 * 1024, y: 20000, z: 100 * 2048, chase: 0, drive: 0, turn: 0, lift: 0, plan: R3_PLANS.speck, family: 1, store: 16 }])[0];
    w.cells.mother[extra] = slots[100];
    expect(w.componentsConverged()).toBe(false);
  });
});

describe('cc-convergence-check: the independent label check (roam3dLabelFault)', () => {
  it('passes labels the step made, and every labelled chain', () => {
    const { w } = chain(1024, 1024, (i) => bitrev(i, 10));
    w._labelOnly();
    expect(roam3dLabelFault(w.cells, 1024)).toBeNull();
    expect(roam3dRootCount(w.cells, 1024)).toBe(1);
  });

  it('fails a body split into two labels (both halves self-consistent), a stale root, and a link to a dead slot', () => {
    const { w, slots } = chain(200, 256, (i) => i);
    w._labelOnly();
    // Relabel the second half as its own body rooted at its lowest cid, as a labelling stopped short could leave it.
    const half = slots.slice(100);
    let low = half[0];
    for (const s of half) if (w.cells.cid[s] < w.cells.cid[low]) low = s;
    for (const s of half) w.cells.root[s] = low;
    expect(roam3dLabelFault(w.cells, 256)).toMatch(/root|roots/);
    w._labelOnly();
    expect(roam3dLabelFault(w.cells, 256)).toBeNull();
    // A root that is in the body but not its lowest cid.
    for (const s of slots) w.cells.root[s] = slots[1];
    expect(roam3dLabelFault(w.cells, 256)).toMatch(/lowest cid/);
    w._labelOnly();
    w.cells.mother[slots[5]] = 255;
    expect(w.cells.alive[255]).toBe(0);
    expect(roam3dLabelFault(w.cells, 256)).toMatch(/not a live slot/);
  });
});
