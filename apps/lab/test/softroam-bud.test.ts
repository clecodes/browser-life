import { describe, expect, it } from 'vitest';
import { defaultSoftRoamConfig, planEntry, SOFT_U, type SoftRoamConfig, SoftRoamWorld } from '../src/softroam/kernel.ts';

/**
 * Soft Roam whole-body heredity probe (2026-12-25): with `budOnly` a kept daughter copies her mother's plan exactly (no plan draw), so plan
 * copy errors happen only when a daughter is released as a new one-cell body. Small hand-built worlds with plan errors at their highest
 * (0.5) and gene errors off, on seed 1 (the seed the tests below were looked at on).
 */

const U = SOFT_U;
const SEED = 1;
const SITTER: number[] = [0, 0, -512, 0, 0];
/** Smells food and swims to it. */
const MOVER: number[] = [256, 128, -512, 0, 0];

const world = (over: Partial<SoftRoamConfig> = {}): SoftRoamConfig => ({
  ...defaultSoftRoamConfig(),
  seed: SEED,
  size: 24,
  matter: 400_000,
  maxCells: 512,
  startPatches: 0,
  patchEvery: 1_000_000,
  mut: 0,
  planMut: 0.5,
  leakSide: 0,
  leakCell: 0,
  moveCost: 0,
  life: undefined,
  compost: undefined,
  turnMax: 0,
  minStore: 1,
  birthStore: 40,
  ...over,
});

/** A plan that never lets go: every cell keeps a daughter on each side in turn, for ever, and every daughter does the same. */
const keeper = (w: SoftRoamWorld): number => w.addPlan(Array.from({ length: 16 }, (_, m) => (m < 4 ? planEntry(m, 0, (m + 1) & 3) : planEntry(8, 0, m))));
/** A plan that keeps a daughter in front and one to the right (who rest), then lets daughters go behind for ever. */
const budder = (w: SoftRoamWorld): number =>
  w.addPlan(Array.from({ length: 16 }, (_, m) => (m === 0 ? planEntry(0, 15, 1) : m === 1 ? planEntry(1, 15, 2) : m === 2 ? planEntry(6, 0, 2) : planEntry(8, 0, m))));

const liveCells = (w: SoftRoamWorld): number[] => [...Array(w.cap).keys()].filter((c) => w.alive[c] === 1);
/** The cell at the top of `c`'s mother links. */
const root = (w: SoftRoamWorld, c: number): number => {
  while (w.mother[c] >= 0) c = w.mother[c];
  return c;
};

/** A lone founder with a big store and the plan that never lets go. */
function lone(over: Partial<SoftRoamConfig>): { w: SoftRoamWorld; a: number } {
  const w = new SoftRoamWorld(world(over));
  const a = w.found(12 * U, 12 * U, SITTER, 1, 40_000, keeper(w));
  expect(a).toBeGreaterThanOrEqual(0);
  return { w, a };
}

/** Twelve founders that swim to food, with the plan that lets daughters go, in a world with food patches and short lives. */
function budding(over: Partial<SoftRoamConfig>, rev = false): SoftRoamWorld {
  const w = new SoftRoamWorld(world({ matter: 200_000, startPatches: 6, patchEvery: 20, patchFood: 2000, leakCell: 0.01, life: 400, turnMax: 1 / 32, flow: 1 / 1024, ...over }));
  if (rev) w._testSlotOrder([...Array(w.cap).keys()].reverse());
  (w as unknown as { _reverseScan: boolean })._reverseScan = rev;
  const plan = budder(w);
  for (let k = 0; k < 12; k++) expect(w.found(((k * 7) % 24) * U + 300, ((k * 11) % 24) * U + 300, MOVER, 1 + (k % 3), 79, plan)).toBeGreaterThanOrEqual(0);
  return w;
}

describe('soft roam whole-body heredity: the key', () => {
  it('is true or false', () => {
    expect(() => new SoftRoamWorld(world({ budOnly: 1 as unknown as boolean }))).toThrow(/budOnly is true or false/);
    expect(() => new SoftRoamWorld(world({ budOnly: true }))).not.toThrow();
    expect(() => new SoftRoamWorld(world({ budOnly: false }))).not.toThrow();
  });

  it('absent and false are one world, step by step; true is another', () => {
    const absent = budding({}), no = budding({ budOnly: false }), yes = budding({ budOnly: true });
    let differed = false;
    for (let t = 0; t < 400; t++) {
      absent.stepOnce();
      no.stepOnce();
      yes.stepOnce();
      expect(no.digest(), `step ${t + 1}`).toBe(absent.digest());
      if (yes.digest() !== absent.digest()) differed = true;
    }
    expect(absent.census().divisions).toBeGreaterThan(100);
    expect(differed).toBe(true);
  });
});

describe('soft roam whole-body heredity: one plan per body', () => {
  it('a body grown from one cell holds one plan at every step; without the key a kept daughter holds another (seed 1)', () => {
    const grow = (budOnly: boolean) => {
      const { w, a } = lone(budOnly ? { budOnly: true } : {});
      const plan = w.pid[a];
      let strangers = 0;
      let most = 0;
      for (let t = 0; t < 300; t++) {
        w.stepOnce();
        expect(w.alive[a]).toBe(1);
        const cells = liveCells(w);
        most = Math.max(most, cells.length);
        // Cells joined to the founder by mother links, herself left out.
        for (const c of cells) if (c !== a && root(w, c) === a && w.pid[c] !== plan) strangers++;
        if (budOnly) {
          expect(strangers, `step ${t + 1}`).toBe(0);
          // The plan never lets go and cannot change inside the body, so there is nothing else in the world either.
          for (const c of cells) expect(root(w, c)).toBe(a);
        }
      }
      const c = w.census();
      expect(c.residual).toBe(0);
      w.checkInvariants();
      return { strangers, most, plans: w.plans.length, releases: c.releases, digest: w.digest() };
    };
    const on = grow(true), off = grow(false);
    expect(on.most).toBeGreaterThan(30);
    expect(on.releases).toBe(0);
    // The founder's plan is the only one ever made (plan 0 is the kernel's own empty one).
    expect(on.plans).toBe(2);
    expect(off.strangers).toBeGreaterThan(0);
    expect(off.plans).toBeGreaterThan(2);
    expect(off.digest).not.toBe(on.digest);
  });

  it('a daughter let go still copies the plan wrongly, and a new plan first exists in a body of one cell', () => {
    const w = budding({ budOnly: true });
    const seen = new Set<number>(liveCells(w).map((c) => w.pid[c]));
    let fresh = 0;
    for (let t = 0; t < 600; t++) {
      w.stepOnce();
      const cells = liveCells(w);
      // Every body holds one plan.
      const planOf = new Map<number, number>();
      for (const c of cells) {
        const p = planOf.get(w.body[c]);
        if (p === undefined) planOf.set(w.body[c], w.pid[c]);
        else expect(w.pid[c], `step ${t + 1}, body ${w.body[c]}`).toBe(p);
      }
      // A plan not seen before is in a cell let go this step, alone in her body, and is a copy of a plan seen before.
      for (const c of cells) {
        const p = w.pid[c];
        if (seen.has(p)) continue;
        expect([w.mother[c], w.bornStep[c], w.bodySize[w.body[c]]], `step ${t + 1}, plan ${p}`).toEqual([-1, w.step, 1]);
        expect(seen.has(w.planParent[p]), `step ${t + 1}, plan ${p}`).toBe(true);
        fresh++;
      }
      for (const c of cells) seen.add(w.pid[c]);
    }
    const c = w.census();
    expect(c.residual).toBe(0);
    w.checkInvariants();
    expect(c.releases).toBeGreaterThan(20);
    expect(fresh).toBeGreaterThan(5);
  });

  it('the history does not depend on the slots cells sit in or the scan order', () => {
    const run = (rev: boolean): number => {
      const w = budding({ budOnly: true }, rev);
      for (let t = 0; t < 400; t++) w.stepOnce();
      expect(w.census().residual).toBe(0);
      expect(w.census().releases).toBeGreaterThan(10);
      return w.digest();
    };
    expect(run(true)).toBe(run(false));
  });
});
