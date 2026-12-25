import { describe, expect, it } from 'vitest';
import { defaultSoftRoamConfig, planEntry, SOFT_U, softRoamCos, softRoamSin, type SoftRoamConfig, SoftRoamWorld } from '../src/softroam/kernel.ts';

/**
 * Soft Roam blocked tile probe (2026-12-25): with `planBlock` every plan also holds, per mode, the mode a cell goes to when the daughter
 * that mode asks for is blocked. 'on' reads it; 'carried' copies and changes it the same way and never reads it. Small hand-built worlds:
 * a founder whose first daughter's spot is held by another body's cell, and the duplicate and diverge tests' budding world with plan
 * errors at their highest (0.5) and gene errors off, on seed 1 (the seed the tests below were looked at on).
 */

const U = SOFT_U;
const SEED = 1;
const REST = 8;
const SITTER: number[] = [0, 0, -512, 0, 0];
/** Smells food and swims to it. */
const MOVER: number[] = [256, 128, -512, 0, 0];
type Block = SoftRoamConfig['planBlock'];
const ARMS: readonly Block[] = [undefined, 'carried', 'on'];
const IDENTITY: readonly number[] = [...Array(16).keys()];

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

/** A still world with no food, no upkeep and no death, for the hand-placed fixture. */
const still = (planBlock: Block): SoftRoamConfig => {
  const cfg = world({ matter: 400_000, startPatches: 0, patchEvery: 1_000_000, planMut: 0, leakCell: 0, life: undefined, turnMax: 0 });
  if (planBlock !== undefined) cfg.planBlock = planBlock;
  return cfg;
};

/** A plan that keeps a daughter in front and one to the right (who rest), then lets daughters go behind for ever. `alike`: its 13 resting entries are one and the same entry. */
const budder = (w: SoftRoamWorld, alike = false): number =>
  w.addPlan(Array.from({ length: 16 }, (_, m) => (m === 0 ? planEntry(0, 15, 1) : m === 1 ? planEntry(1, 15, 2) : m === 2 ? planEntry(6, 0, 2) : planEntry(REST, 0, alike ? 0 : m))));

/** Twelve founders that swim to food, with the plan that lets daughters go, in a world with food patches and short lives. */
function budding(over: Partial<SoftRoamConfig>, rev = false, alike = false): SoftRoamWorld {
  const w = new SoftRoamWorld(world(over));
  if (rev) w._testSlotOrder([...Array(w.cap).keys()].reverse());
  (w as unknown as { _reverseScan: boolean })._reverseScan = rev;
  const plan = budder(w, alike);
  for (let k = 0; k < 12; k++) expect(w.found(((k * 7) % 24) * U + 300, ((k * 11) % 24) * U + 300, MOVER, 1 + (k % 3), 79, plan)).toBeGreaterThanOrEqual(0);
  return w;
}

const liveCells = (w: SoftRoamWorld): number[] => [...Array(w.cap).keys()].filter((c) => w.alive[c] === 1);
/** Every live cell by its serial number: where it is, what it holds, its mode, its plan, its body's lattice place. */
const cellsBySerial = (w: SoftRoamWorld): Map<number, number[]> =>
  new Map(liveCells(w).map((c) => [w.cid[c], [w.x[c], w.y[c], w.store[c], w.mode[c], w.pid[c], w.gx[c], w.gy[c], w.kind[c], w.mother[c] < 0 ? -1 : w.cid[w.mother[c]]]]));

/**
 * The fixture. Founder A (a big store, so ready to divide at once) sits in the middle; its mode 0 keeps a daughter in front. Founder B,
 * another body whose plan only rests, is put exactly where that daughter would be born (one cell width in front of A: the kernel's spot
 * is A's heading turned by the act, 1024 units off, and a spot is blocked when any cell is within 717 units of it). A's mode 1 keeps a
 * daughter behind and then rests. `answer` is A's blocked mode for mode 0.
 */
function facing(planBlock: Block, answer?: number): { w: SoftRoamWorld; a: number; b: number; ux: number; uy: number } {
  const w = new SoftRoamWorld(still(planBlock));
  const entries = Array.from({ length: 16 }, (_, m) => (m === 0 ? planEntry(0, 15, 15) : m === 1 ? planEntry(2, 15, 15) : planEntry(REST, 0, m)));
  const plan = answer === undefined ? w.addPlan(entries) : w.addPlan(entries, 0, IDENTITY.map((m) => (m === 0 ? answer : m)));
  const rest = w.addPlan(Array.from({ length: 16 }, (_, m) => planEntry(REST, 0, m)));
  const a = w.found(12 * U, 12 * U, SITTER, 1, 40_000, plan);
  expect(a).toBeGreaterThanOrEqual(0);
  const ux = Math.trunc(softRoamCos(w.heading[a]) / 16), uy = Math.trunc(softRoamSin(w.heading[a]) / 16);
  const b = w.found(12 * U + ux, 12 * U + uy, SITTER, 2, 40, rest);
  expect(b).toBeGreaterThanOrEqual(0);
  return { w, a, b, ux, uy };
}

/** Step the world, checking the books and the kernel's own invariants at every step. */
function stepChecked(w: SoftRoamWorld, steps: number): void {
  for (let t = 0; t < steps; t++) {
    w.stepOnce();
    expect(w.census().residual, `step ${w.step}`).toBe(0);
    w.checkInvariants();
  }
}

describe('soft roam blocked tile: the key', () => {
  it("is 'on' or 'carried'", () => {
    for (const bad of [true, 'yes', 1, false, 0, null, 'off']) expect(() => new SoftRoamWorld(world({ planBlock: bad as unknown as Block })), String(bad)).toThrow(/planBlock is 'on' or 'carried'/);
    for (const ok of ['on', 'carried'] as const) expect(() => new SoftRoamWorld(world({ planBlock: ok }))).not.toThrow();
    expect(() => new SoftRoamWorld(world({}))).not.toThrow();
  });

  it('a blocked table needs the key, one mode per plan mode, and modes from 0 to 15', () => {
    const entries = Array.from({ length: 16 }, (_, m) => planEntry(REST, 0, m));
    const plain = new SoftRoamWorld(world({}));
    expect(() => plain.addPlan(entries, 0, IDENTITY)).toThrow(/a blocked table needs planBlock/);
    expect(plain.plans.length).toBe(1);
    for (const arm of ['on', 'carried'] as const) {
      const w = new SoftRoamWorld(world({ planBlock: arm }));
      expect(() => w.addPlan(entries, 0, IDENTITY.slice(0, 15)), arm).toThrow(/a blocked table needs planBlock and has one mode per plan mode/);
      for (const bad of [16, -1, 1.5, Number.NaN]) expect(() => w.addPlan(entries, 0, IDENTITY.map((m) => (m === 3 ? bad : m))), `${arm} ${bad}`).toThrow(/blocked mode/);
      // A refused plan adds nothing, and the two lists stay in step.
      expect([w.plans.length, w.planBlocked.length, w.planParent.length], arm).toEqual([1, 1, 1]);
      const given = w.addPlan(entries, 0, IDENTITY.map((m) => 15 - m));
      expect([...w.planBlocked[given]], arm).toEqual(IDENTITY.map((m) => 15 - m));
      // A plan added without a table has each mode's own number: the old wait.
      expect([...w.planBlocked[w.addPlan(entries)]], arm).toEqual(IDENTITY);
      expect(w.planBlocked.length, arm).toBe(w.plans.length);
    }
  });

  it('with no plan errors the three worlds are one, cell for cell and step by step', () => {
    // The digests cannot be set against the world without the key (with the key the digest also covers the tables), so the cells are
    // compared instead: every live cell, found by its serial number, has the same place, store, mode, plan, lattice place, kind and
    // mother in all three, and the worlds' counts agree. The two worlds with the key have equal digests too.
    const [absent, carried, on] = ARMS.map((planBlock) => budding(planBlock === undefined ? { planMut: 0 } : { planMut: 0, planBlock }));
    for (let t = 0; t < 400; t++) {
      for (const w of [absent, carried, on]) w.stepOnce();
      const want = cellsBySerial(absent);
      for (const w of [carried, on]) {
        expect(cellsBySerial(w), `step ${t + 1}`).toEqual(want);
        expect(w.census(), `step ${t + 1}`).toEqual(absent.census());
      }
      expect(on.digest(), `step ${t + 1}`).toBe(carried.digest());
    }
    expect(absent.census().divisions).toBeGreaterThan(100);
    expect(absent.census().releases).toBeGreaterThan(20);
    for (const w of [absent, carried, on]) expect(w.plans.length).toBe(2);
  });

  it('with plan errors, reading the answer makes another world than carrying it', () => {
    // The two are one world until a blocked cell first holds a plan whose answer for its mode is not the mode itself (on this seed, step 551).
    const carried = budding({ planBlock: 'carried' }), on = budding({ planBlock: 'on' });
    let first = 0;
    for (let t = 0; t < 1000 && first === 0; t++) {
      carried.stepOnce();
      on.stepOnce();
      if (on.digest() !== carried.digest()) first = t + 1;
    }
    expect(first).toBeGreaterThan(0);
  });
});

describe('soft roam blocked tile: a founder whose first daughter is blocked by another body', () => {
  it('without the key, and with the answer carried, the cell waits in its mode', () => {
    for (const [planBlock, answer] of [[undefined, undefined], ['carried', undefined], ['carried', 1]] as const) {
      const { w, a, b } = facing(planBlock, answer);
      stepChecked(w, 40);
      const at = `${planBlock} ${answer}`;
      expect(w.mode[a], at).toBe(0);
      expect(w.census().divisions, at).toBe(0);
      expect(liveCells(w), at).toEqual([a, b].sort((p, q) => p - q));
      expect(w.store[a], at).toBe(40_000);
    }
  });

  it("with 'on' and a founder plan (every mode answers with itself) the cell waits too", () => {
    const { w, a } = facing('on');
    stepChecked(w, 40);
    expect(w.mode[a]).toBe(0);
    expect(w.census().divisions).toBe(0);
  });

  it("with 'on' and an answer that grows the other way, the cell changes mode on the blocked step and grows behind on the next", () => {
    const { w, a, b, ux, uy } = facing('on', 1);
    stepChecked(w, 1);
    // The blocked step: the mode changes and nothing is made.
    expect(w.mode[a]).toBe(1);
    expect(w.census().divisions).toBe(0);
    expect(w.store[a]).toBe(40_000);
    stepChecked(w, 1);
    expect(w.census().divisions).toBe(1);
    expect(w.mode[a]).toBe(15);
    const kids = liveCells(w).filter((c) => c !== a && c !== b);
    expect(kids.length).toBe(1);
    const kid = kids[0];
    expect(w.mother[kid]).toBe(a);
    expect(w.body[kid]).toBe(w.body[a]);
    expect(w.mode[kid]).toBe(15);
    expect(w.store[kid] + w.store[a]).toBe(40_000);
    // Born behind A: on the far side from B, about one cell width off (one step of springs may have moved the pair a little).
    const dx = w.dlt(w.x[a], w.x[kid]), dy = w.dlt(w.y[a], w.y[kid]);
    expect(dx * ux + dy * uy).toBeLessThan(-900 * 900);
    expect(Math.hypot(dx + ux, dy + uy)).toBeLessThan(64);
    // The body's lattice has her opposite the blocked place.
    expect([w.gx[kid] - w.gx[a], w.gy[kid] - w.gy[a]].map(Math.abs).sort()).toEqual([0, 1]);
    // Both rest from here on.
    stepChecked(w, 40);
    expect(w.census().divisions).toBe(1);
    expect(liveCells(w).length).toBe(3);
  });

  it("with 'on' and an answer that rests, the cell stops dividing", () => {
    const { w, a } = facing('on', 15);
    stepChecked(w, 40);
    expect(w.mode[a]).toBe(15);
    expect(w.census().divisions).toBe(0);
  });

  it('an unblocked founder with the same plan never reads its answer', () => {
    for (const planBlock of ['carried', 'on'] as const) {
      const w = new SoftRoamWorld(still(planBlock));
      const entries = Array.from({ length: 16 }, (_, m) => (m === 0 ? planEntry(0, 15, 15) : m === 1 ? planEntry(2, 15, 15) : planEntry(REST, 0, m)));
      const a = w.found(12 * U, 12 * U, SITTER, 1, 40_000, w.addPlan(entries, 0, IDENTITY.map((m) => (m === 0 ? 1 : m))));
      const ux = softRoamCos(w.heading[a]), uy = softRoamSin(w.heading[a]);
      stepChecked(w, 2);
      expect(w.census().divisions, planBlock).toBe(1);
      expect(w.mode[a], planBlock).toBe(15);
      const kid = liveCells(w).find((c) => c !== a)!;
      // In front this time.
      expect(w.dlt(w.x[a], w.x[kid]) * ux + w.dlt(w.y[a], w.y[kid]) * uy, planBlock).toBeGreaterThan(0);
    }
  });
});

/** How a plan differs from the plan it was copied from. */
interface Change {
  plan: number;
  /** The entries that differ. */
  at: number[];
  /** The blocked modes that differ. */
  blockedAt: number[];
  /** For one differing entry: how many of its fields (act, daughter's mode, next mode, kind, toughness) differ. */
  fields: number;
  /** The parent's other entries that the changed place could be a whole copy of (entry and blocked mode both). */
  sources: number[];
}

const FIELDS: readonly [number, number][] = [[0, 15], [4, 15], [8, 15], [12, 3], [14, 3]];

/** Every plan made by a copy (the founders' plan and the kernel's empty plan 0 are left out), set against its parent. */
function changes(w: SoftRoamWorld, first: number): Change[] {
  const out: Change[] = [];
  expect(w.planBlocked.length).toBe(w.plans.length);
  for (let p = first; p < w.plans.length; p++) {
    const mine = w.plans[p], old = w.plans[w.planParent[p]];
    const blk = w.planBlocked[p], oldBlk = w.planBlocked[w.planParent[p]];
    expect(w.planParent[p], `plan ${p}`).toBeGreaterThan(0);
    expect(w.planParent[p], `plan ${p}`).toBeLessThan(p);
    const at = IDENTITY.filter((m) => mine[m] !== old[m]);
    const blockedAt = IDENTITY.filter((m) => blk[m] !== oldBlk[m]);
    const m = at[0] ?? blockedAt[0] ?? 0;
    out.push({
      plan: p,
      at,
      blockedAt,
      fields: FIELDS.filter(([shift, mask]) => ((mine[m] >>> shift) & mask) !== ((old[m] >>> shift) & mask)).length,
      sources: IDENTITY.filter((k) => k !== m && old[k] === mine[m] && oldBlk[k] === blk[m]),
    });
  }
  return out;
}

/** Run the budding world and return it with every plan change it made. The matter residual and the invariants are checked at every step. */
function run(over: Partial<SoftRoamConfig>, steps = 600, rev = false, alike = false): { w: SoftRoamWorld; made: Change[] } {
  const w = budding(over, rev, alike);
  const first = w.plans.length;
  stepChecked(w, steps);
  return { w, made: changes(w, first) };
}

describe('soft roam blocked tile: what a plan copy error does', () => {
  it('without the key no blocked mode ever changes', () => {
    const { w, made } = run({});
    expect(made.length).toBeGreaterThan(20);
    for (const c of made) expect([c.at.length, c.fields, c.blockedAt.length], `plan ${c.plan}`).toEqual([1, 1, 0]);
    for (const blk of w.planBlocked) expect([...blk]).toEqual(IDENTITY);
  });

  it('with the key every new plan differs from its parent in exactly one place: one field of one entry, or one blocked mode', () => {
    for (const planBlock of ['carried', 'on'] as const) {
      const { w, made } = run({ planBlock });
      expect(made.length, planBlock).toBeGreaterThan(20);
      for (const c of made) {
        expect(c.at.length + c.blockedAt.length, `${planBlock} plan ${c.plan}`).toBe(1);
        if (c.at.length === 1) expect(c.fields, `${planBlock} plan ${c.plan}`).toBe(1);
      }
      // Both sorts occur, and a blocked mode always moves to another of the 16.
      expect(made.filter((c) => c.blockedAt.length === 1).length, planBlock).toBeGreaterThan(0);
      expect(made.filter((c) => c.at.length === 1).length, planBlock).toBeGreaterThan(0);
      for (const blk of w.planBlocked) for (const v of blk) expect(v).toBeLessThan(16);
      expect(w.census().releases, planBlock).toBeGreaterThan(20);
    }
  });

  it('a duplication copies the blocked mode with the entry', () => {
    // At planDup 1 every error is a duplication. Founder plans answer each mode with itself, so every copy of entry k over entry m also
    // makes m's blocked mode k's: no duplication leaves the plan as it was, and every change is at one index.
    const { w, made } = run({ planBlock: 'on', planDup: 1 });
    expect(made.length).toBeGreaterThan(20);
    for (const c of made) {
      const where = [...new Set([...c.at, ...c.blockedAt])];
      expect(where.length, `plan ${c.plan}`).toBe(1);
      expect(c.sources.length, `plan ${c.plan}`).toBeGreaterThan(0);
      expect(c.blockedAt, `plan ${c.plan}`).toEqual(where);
      const m = where[0];
      expect(c.sources, `plan ${c.plan}`).toContain(w.planBlocked[c.plan][m]);
    }
    // The budding plan's 16 entries all differ, so here every duplication changed the entry as well.
    expect(made.filter((c) => c.at.length === 1).length).toBeGreaterThan(0);
  });

  it('a duplication onto an equal entry moves only the blocked mode, and onto an entry equal in both adds no plan', () => {
    // The same world with a founder plan whose 13 resting entries are one entry: most duplications copy an entry onto its equal.
    const { w, made } = run({ planBlock: 'on', planDup: 1 }, 600, false, true);
    expect(made.length).toBeGreaterThan(20);
    for (const c of made) {
      const where = [...new Set([...c.at, ...c.blockedAt])];
      expect(where.length, `plan ${c.plan}`).toBe(1);
      expect(c.sources, `plan ${c.plan}`).not.toEqual([]);
    }
    expect(made.filter((c) => c.at.length === 0 && c.blockedAt.length === 1).length).toBeGreaterThan(0);
    // No plan equals its parent.
    for (const c of made) expect(c.at.length + c.blockedAt.length, `plan ${c.plan}`).toBeGreaterThan(0);
    expect(w.planBlocked.length).toBe(w.plans.length);
  });

  it('at planDup 0.5 with the key, all three sorts of error occur and none mixes with another', () => {
    const { made } = run({ planBlock: 'on', planDup: 0.5 });
    expect(made.length).toBeGreaterThan(20);
    let dups = 0, fields = 0, blocks = 0;
    for (const c of made) {
      const where = [...new Set([...c.at, ...c.blockedAt])];
      expect(where.length, `plan ${c.plan}`).toBe(1);
      if (c.at.length === 1 && c.blockedAt.length === 1) {
        // Entry and blocked mode together: only a duplication does that.
        expect(c.sources.length, `plan ${c.plan}`).toBeGreaterThan(0);
        dups++;
      } else if (c.at.length === 1) {
        expect(c.fields, `plan ${c.plan}`).toBe(1);
        fields++;
      } else blocks++;
    }
    expect([dups > 0, fields > 0, blocks > 0]).toEqual([true, true, true]);
  });

  it('the history does not depend on the slots cells sit in or the scan order', () => {
    for (const over of [{ planBlock: 'carried' }, { planBlock: 'on' }, { planBlock: 'on', planDup: 0.5 }] as const) {
      const go = (rev: boolean): number => {
        const { w, made } = run(over, 400, rev);
        expect(made.length).toBeGreaterThan(10);
        expect(w.census().releases).toBeGreaterThan(10);
        return w.digest();
      };
      expect(go(true), JSON.stringify(over)).toBe(go(false));
    }
  });
});
