import { describe, expect, it } from 'vitest';
import { defaultSoftRoamConfig, planEntry, SOFT_U, type SoftRoamConfig, SoftRoamWorld } from '../src/softroam/kernel.ts';

/**
 * Soft Roam duplicate and diverge probe (2026-12-25): with `planDup` a share of plan copy errors overwrite the entry the error fell on,
 * whole, with a copy of one of the plan's other 15 entries; the rest change one field of the entry, as always. Small hand-built worlds
 * (the whole-body heredity tests' budding world) with plan errors at their highest (0.5) and gene errors off, on seed 1 (the seed the
 * tests below were looked at on).
 */

const U = SOFT_U;
const SEED = 1;
/** Smells food and swims to it. */
const MOVER: number[] = [256, 128, -512, 0, 0];

const world = (over: Partial<SoftRoamConfig> = {}): SoftRoamConfig => ({
  ...defaultSoftRoamConfig(),
  seed: SEED,
  size: 24,
  matter: 200_000,
  maxCells: 512,
  startPatches: 6,
  patchEvery: 20,
  patchFood: 2000,
  mut: 0,
  planMut: 0.5,
  leakSide: 0,
  leakCell: 0.01,
  moveCost: 0,
  life: 400,
  compost: undefined,
  turnMax: 1 / 32,
  flow: 1 / 1024,
  minStore: 1,
  birthStore: 40,
  ...over,
});

/** A plan that keeps a daughter in front and one to the right (who rest), then lets daughters go behind for ever. */
const budder = (w: SoftRoamWorld): number =>
  w.addPlan(Array.from({ length: 16 }, (_, m) => (m === 0 ? planEntry(0, 15, 1) : m === 1 ? planEntry(1, 15, 2) : m === 2 ? planEntry(6, 0, 2) : planEntry(8, 0, m))));

/** Twelve founders that swim to food, with the plan that lets daughters go, in a world with food patches and short lives. */
function budding(over: Partial<SoftRoamConfig>, rev = false): SoftRoamWorld {
  const w = new SoftRoamWorld(world(over));
  if (rev) w._testSlotOrder([...Array(w.cap).keys()].reverse());
  (w as unknown as { _reverseScan: boolean })._reverseScan = rev;
  const plan = budder(w);
  for (let k = 0; k < 12; k++) expect(w.found(((k * 7) % 24) * U + 300, ((k * 11) % 24) * U + 300, MOVER, 1 + (k % 3), 79, plan)).toBeGreaterThanOrEqual(0);
  return w;
}

/** How a plan differs from the plan it was copied from. */
interface Change {
  plan: number;
  /** The entries that differ. */
  at: number[];
  /** For one differing entry: how many of its fields (act, daughter's mode, next mode, kind, toughness) differ. */
  fields: number;
  /** For one differing entry: whether the new entry equals one of the parent's other 15 entries. */
  copied: boolean;
}

const FIELDS: readonly [number, number][] = [[0, 15], [4, 15], [8, 15], [12, 3], [14, 3]];

/** Every plan made by a copy (the founders' plan and the kernel's empty plan 0 are left out), set against its parent. */
function changes(w: SoftRoamWorld, first: number): Change[] {
  const out: Change[] = [];
  for (let p = first; p < w.plans.length; p++) {
    const mine = w.plans[p], old = w.plans[w.planParent[p]];
    expect(w.planParent[p], `plan ${p}`).toBeGreaterThan(0);
    expect(w.planParent[p], `plan ${p}`).toBeLessThan(p);
    const at = [...Array(16).keys()].filter((m) => mine[m] !== old[m]);
    const m = at[0] ?? 0;
    out.push({
      plan: p,
      at,
      fields: FIELDS.filter(([shift, mask]) => ((mine[m] >>> shift) & mask) !== ((old[m] >>> shift) & mask)).length,
      copied: [...Array(16).keys()].some((k) => k !== m && old[k] === mine[m]),
    });
  }
  return out;
}

/** Run the budding world and return it with every plan change it made. The matter residual is checked at every step. */
function run(over: Partial<SoftRoamConfig>, steps = 600, rev = false): { w: SoftRoamWorld; made: Change[] } {
  const w = budding(over, rev);
  const first = w.plans.length;
  for (let t = 0; t < steps; t++) {
    w.stepOnce();
    expect(w.census().residual, `step ${t + 1}`).toBe(0);
  }
  w.checkInvariants();
  return { w, made: changes(w, first) };
}

describe('soft roam duplicate and diverge: the key', () => {
  it('is a share from 0 to 1', () => {
    expect(() => new SoftRoamWorld(world({ planDup: -0.1 }))).toThrow(/Invalid planDup/);
    expect(() => new SoftRoamWorld(world({ planDup: 1.5 }))).toThrow(/Invalid planDup/);
    expect(() => new SoftRoamWorld(world({ planDup: Number.NaN }))).toThrow(/Invalid planDup/);
    expect(() => new SoftRoamWorld(world({ planDup: '0.5' as unknown as number }))).toThrow(/Invalid planDup/);
    expect(() => new SoftRoamWorld(world({ planDup: true as unknown as number }))).toThrow(/Invalid planDup/);
    expect(() => new SoftRoamWorld(world({ planDup: null as unknown as number }))).toThrow(/Invalid planDup/);
    for (const v of [0, 0.5, 1]) expect(() => new SoftRoamWorld(world({ planDup: v }))).not.toThrow();
  });

  it('absent and 0 are one world, step by step; 1 is another', () => {
    const absent = budding({}), none = budding({ planDup: 0 }), all = budding({ planDup: 1 });
    let differed = false;
    for (let t = 0; t < 400; t++) {
      absent.stepOnce();
      none.stepOnce();
      all.stepOnce();
      expect(none.digest(), `step ${t + 1}`).toBe(absent.digest());
      if (all.digest() !== absent.digest()) differed = true;
    }
    expect(absent.census().divisions).toBeGreaterThan(100);
    expect(absent.plans.length).toBeGreaterThan(10);
    expect(differed).toBe(true);
  });
});

describe('soft roam duplicate and diverge: what a plan copy error does', () => {
  it('without the key every new plan differs from its parent in one field of one entry', () => {
    const { made } = run({});
    expect(made.length).toBeGreaterThan(20);
    for (const c of made) expect([c.at.length, c.fields], `plan ${c.plan}`).toEqual([1, 1]);
  });

  it('at 1 every new plan differs from its parent in one entry, which is a copy of another of the parent\'s entries; none equals its parent', () => {
    const { w, made } = run({ planDup: 1 });
    expect(made.length).toBeGreaterThan(20);
    for (const c of made) {
      // Never byte-equal to the parent: a duplication onto an equal entry adds no plan.
      expect(c.at.length, `plan ${c.plan}`).toBe(1);
      expect(c.copied, `plan ${c.plan}`).toBe(true);
    }
    // Some of them could not have been made by a change of one field.
    expect(made.filter((c) => c.fields > 1).length).toBeGreaterThan(0);
    expect(w.census().releases).toBeGreaterThan(20);
  });

  it('at 0.5 both sorts of error occur', () => {
    const { made } = run({ planDup: 0.5 });
    expect(made.length).toBeGreaterThan(20);
    for (const c of made) {
      expect(c.at.length, `plan ${c.plan}`).toBe(1);
      expect(c.copied || c.fields === 1, `plan ${c.plan}`).toBe(true);
    }
    // A change of several fields at once can only be a duplication; a new entry the parent did not hold can only be a change of one field.
    expect(made.filter((c) => c.fields > 1).length).toBeGreaterThan(0);
    expect(made.filter((c) => !c.copied).length).toBeGreaterThan(0);
  });

  it('the history does not depend on the slots cells sit in or the scan order', () => {
    for (const planDup of [0.5, 1]) {
      const go = (rev: boolean): number => {
        const { w, made } = run({ planDup }, 400, rev);
        expect(made.length).toBeGreaterThan(10);
        expect(w.census().releases).toBeGreaterThan(10);
        return w.digest();
      };
      expect(go(true), `planDup ${planDup}`).toBe(go(false));
    }
  });
});
