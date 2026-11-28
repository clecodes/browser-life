/**
 * Regression tests for the code review of PR #191 ("cr-core", 2026-11-28), kernel and gate-tool side. Each block names
 * the review thread it covers and was written to fail on the kernel at 8adedb89 (where noted) and pass after the fix.
 * None of these changes a step: they refuse inputs the kernel never produced, or turn a throw into the documented
 * refusal, so every pin stays as it was.
 */
import { describe, expect, it } from 'vitest';
import {
  CELL_FIELDS, defaultRoam3dConfig, foundRoam3d, makeCells, R3_CORE_FIELDS, R3_PLANS, roam3dParams, Roam3dWorld, type Roam3dConfig,
  type Roam3dFounder,
} from '../src/index.ts';
import { parseGateArgs } from '../../../tools/softroam3d.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });
const still = { chase: 0, drive: 0, turn: -512, lift: 0 } as const;

describe('seal: null is refused (thread 17)', () => {
  const hunt = { kinds: true, drain: 4 } as const;
  it('an explicit null seal is refused, not turned into the default 100', () => {
    // At 8adedb89 `cfg.seal ?? 100` made null a 100-step seal.
    expect(() => roam3dParams(small(1, { ...hunt, seal: null as unknown as number }))).toThrow(/invalid seal: null/);
  });
  it('an absent seal is the default 100, and seal 0 is valid and turns it off', () => {
    expect(roam3dParams(small(1, hunt)).seal).toBe(100);
    expect(roam3dParams(small(1, { ...hunt, seal: 0 })).seal).toBe(0);
    expect(roam3dParams(small(1, { ...hunt, seal: 20 })).seal).toBe(20);
  });
});

describe('founder plans are checked at all sixteen indices (thread 18)', () => {
  const cfg = small(1, { startPatches: 0 });
  it('a sixteen-entry plan with a hole is refused before any founder is placed', () => {
    const holed = [...R3_PLANS.line];
    delete holed[0];
    expect(holed.length).toBe(16);
    const w = new Roam3dWorld(cfg);
    const before = w.digest();
    // At 8adedb89 `map` skipped the hole and the pack wrote 0 there (keep a daughter ahead).
    expect(() => w.found([{ ...still, x: 8000, y: 4000, z: 8000, plan: R3_PLANS.line, family: 1 }, { ...still, x: 20000, y: 4000, z: 20000, plan: holed, family: 2 }])).toThrow(/plan entry/);
    expect(w.digest()).toBe(before);
  });
  it('a dense plan packs exactly as before (a plain array copy founds the same world)', () => {
    const a = new Roam3dWorld(cfg);
    const b = new Roam3dWorld(cfg);
    const f = (plan: readonly number[]): Roam3dFounder => ({ ...still, x: 8000, y: 4000, z: 8000, plan, family: 1 });
    a.found([f(R3_PLANS.line)]);
    b.found([f(Array.from(R3_PLANS.line))]);
    expect(b.digest()).toBe(a.digest());
  });
});

describe('the default founder store goes through the reservoir test (thread 19)', () => {
  const poor = small(1, { matter: 128, patchFood: 128, startPatches: 0 });
  it('a world too poor for the default store refuses the founder (-1) instead of throwing', () => {
    const w = new Roam3dWorld(poor);
    // At 8adedb89 whole(199, 'store', minStore, matter 128) threw before the reservoir test.
    expect(w.found([{ ...still, x: 8000, y: 4000, z: 8000, plan: R3_PLANS.line, family: 1 }])).toEqual([-1]);
    expect(w.liveSlots().length).toBe(0);
    expect(w.residual()).toBe(0);
  });
  it("the review's case: foundRoam3d at matter 128 founds a world (every founder refused) instead of throwing", () => {
    // At 8adedb89 this threw from `found` (store 199 over matter 128). Now every founder is refused, as for any world too
    // poor to pay them: foundRoam3d ignores refusals, so the world has no cells.
    const w = foundRoam3d({ ...defaultRoam3dConfig(), matter: 128, patchFood: 128, startPatches: 0 });
    expect(w.liveSlots().length).toBe(0);
    expect(w.reservoir).toBe(128);
    expect(w.residual()).toBe(0);
  });
  it('an explicit store is still checked against the matter', () => {
    const w = new Roam3dWorld(poor);
    expect(() => w.found([{ ...still, x: 8000, y: 4000, z: 8000, plan: R3_PLANS.line, family: 1, store: 199 }])).toThrow(/invalid store/);
    expect(() => w.found([{ ...still, x: 8000, y: 4000, z: 8000, plan: R3_PLANS.line, family: 1, store: null as unknown as number }])).toThrow(/invalid store/);
  });
  it('a world that can pay places the founder with the full default store', () => {
    const w = new Roam3dWorld(small(1, { matter: 199, patchFood: 128, startPatches: 0 }));
    const [s] = w.found([{ ...still, x: 8000, y: 4000, z: 8000, plan: R3_PLANS.line, family: 1 }]);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(w.cells.store[s]).toBe(2 * w.params.birthStore - 1);
    expect(w.reservoir).toBe(0);
  });
});

describe('makeCells holds to its type (thread 22)', () => {
  it('a field list missing a core field throws instead of returning a record without it', () => {
    // At 8adedb89 makeCells(['alive'], 256) returned a "Roam3dCells" with no x; packRenderCells then threw on cells.x[0].
    expect(() => makeCells(['alive'], 256)).toThrow(/missing cid, x, y, z/);
  });
  it('CELL_FIELDS and R3_CORE_FIELDS give every field asked for', () => {
    const all = makeCells(CELL_FIELDS, 8);
    for (const f of CELL_FIELDS) expect(all[f]).toEqual(new Int32Array(8));
    const core = makeCells(R3_CORE_FIELDS, 8);
    expect(Object.keys(core)).toEqual([...R3_CORE_FIELDS]);
  });
});

describe('gate --thrust takes true and false as well as on and off (thread 29)', () => {
  const base = ['gate', '--seed', '11', '--steps', '1'];
  it('false and off turn thrust off; true and on leave the default', () => {
    // At 8adedb89 the thrust branch sent every value to onOff, so true and false threw.
    expect(parseGateArgs([...base, '--thrust', 'false']).overrides).toEqual({ thrust: false });
    expect(parseGateArgs([...base, '--thrust', 'off']).overrides).toEqual({ thrust: false });
    expect(parseGateArgs([...base, '--thrust', 'true']).overrides).toEqual({});
    expect(parseGateArgs([...base, '--thrust', 'on']).overrides).toEqual({});
    expect(() => parseGateArgs([...base, '--thrust', 'yes'])).toThrow(/--thrust takes on, off, true or false/);
  });

  it('a later switch overrides an earlier one (PR #191 thread 45)', () => {
    // At 9f479c39 an enabling operand left an earlier off in place: --thrust false --thrust true ran without thrust.
    const o = (...a: string[]) => parseGateArgs([...base, ...a]).overrides;
    expect(o('--thrust', 'false', '--thrust', 'true')).toEqual({});
    expect(o('--thrust', 'off', '--thrust', 'on')).toEqual({});
    expect(o('--thrust', 'on', '--thrust', 'off')).toEqual({ thrust: false });
    expect(o('--thrust', 'false', '--thrust', 'on', '--thrust', 'off')).toEqual({ thrust: false });
    // Buoyancy: on undoes an earlier off and gives back the lift before it; an explicit --lift later wins.
    expect(o('--buoyancy', 'off', '--buoyancy', 'on')).toEqual({});
    expect(o('--buoyancy', 'on')).toEqual({});
    expect(o('--lift', '3', '--buoyancy', 'on')).toEqual({ lift: 3 });
    expect(o('--lift', '3', '--buoyancy', 'off')).toEqual({ lift: 0 });
    expect(o('--lift', '3', '--buoyancy', 'off', '--buoyancy', 'on')).toEqual({ lift: 3 });
    expect(o('--buoyancy', 'off', '--lift', '3')).toEqual({ lift: 3 });
    expect(o('--buoyancy', 'off', '--lift', '3', '--buoyancy', 'on')).toEqual({ lift: 3 });
    expect(o('--buoyancy', 'off', '--buoyancy', 'off', '--buoyancy', 'on')).toEqual({});
    expect(o('--kinds', 'true', '--kinds', 'false')).toEqual({ kinds: false });
  });
});

describe('review: founder count and gate overrides', () => {
  it('foundRoam3d refuses a founder count that is not a whole number from 0 to cap, and takes 0', async () => {
    const { foundRoam3d, defaultRoam3dConfig } = await import('../src/index.ts');
    const cfg = { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6 };
    for (const bad of [Infinity, NaN, -1, 1.5, 1025]) expect(() => foundRoam3d(cfg, { founders: bad }), String(bad)).toThrow(RangeError);
    expect(foundRoam3d(cfg, { founders: 0 }).census().cells).toBe(0);
  });

  it('a gate result keeps the overrides it ran with when the caller changes its object afterwards', async () => {
    const { runGate } = await import('../../../tools/softroam3d.ts');
    const controls: Record<string, number> = { size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, lift: 0 };
    const r = runGate({ seed: 3, steps: 5, overrides: controls });
    delete controls.lift;
    expect(r.overrides).toMatchObject({ lift: 0 });
  });
});
