/**
 * Regression tests for the third adversarial review of Soft Roam 3D (2026-11-28, "review3-core"), kernel side, one block
 * per finding key. Each was written to fail on the kernel at 1f45c7b6 and pass after the fix.
 *
 * lattice-wrap: the contract takes any i32 lattice place (gx, gy), and the WGSL twin's i32 arithmetic wraps. At
 * 1f45c7b6 the CPU formed `gx + 1` and `GX[o] - gx` in doubles, so a body straddling the i32 seam was judged differently
 * on the two twins (a held place not seen as held, a lattice neighbour not seen, a brace not offered).
 */
import { describe, expect, it } from 'vitest';
import {
  CELL_FIELDS, checkRoam3dState, defaultRoam3dConfig, foundRoam3d, R3_CID_MAX, roam3dParams, roam3dPlan, Roam3dWorld,
  validateRoam3dConfig, type Roam3dConfig, type Roam3dSnapshot,
} from '../src/index.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });
const HUNT: Partial<Roam3dConfig> = { kinds: true, drain: 4, sight: 5, shellBite: 0.5 };
const still = { chase: 0, drive: 0, turn: -512, lift: 0 } as const;
const I32_MAX = 0x7fffffff;
const I32_MIN = -0x80000000;

/** Set a live cell's store, paying the difference to or from the reservoir so matter stays exact. */
function setStore(w: Roam3dWorld, s: number, v: number): void {
  w.reservoir += w.cells.store[s] - v;
  w.cells.store[s] = v;
}

/** Private stages and helpers, for the seam tests. */
type Inner = { exposed(s: number): number };
const inner = (w: Roam3dWorld): Inner => w as unknown as Inner;

describe('lattice-wrap', () => {
  const cfg = small(3, { startPatches: 0, life: undefined });

  it('a keep act at gx = i32 max sees the place gx + 1 = i32 min as held (the review\'s two-cell case)', () => {
    const w = new Roam3dWorld(cfg);
    // Mode 0 keeps a daughter in front (act 0, her mode 2) and moves on to mode 1; mode 1 rests.
    const plan = roam3dPlan({ 0: [0, 2, 1] });
    const [a, b] = w.found([
      { ...still, x: 10000, y: 8000, z: 10000, plan, family: 1 },
      { ...still, x: 11024, y: 8000, z: 10000, plan, family: 1 },
    ]);
    const c = w.cells;
    c.mother[b] = a;
    c.gx[a] = I32_MAX; c.gy[a] = 0;
    c.gx[b] = I32_MIN; c.gy[b] = 0;
    c.orient[a] = 0; c.orient[b] = 0;
    setStore(w, a, 2 * w.params.birthStore + 40);
    w.stepOnce();
    // Held: the keep counts as done, the mother moves to mode 1 and nothing is born.
    expect(w.divisions).toBe(0);
    expect(c.mode[a]).toBe(1);
    expect(w.liveSlots().length).toBe(2);
  });

  it('lattice neighbours across the seam cover a side, in x and in y', () => {
    const w = new Roam3dWorld(cfg);
    const [a, b, e, f] = w.found([
      { ...still, x: 10000, y: 8000, z: 10000, plan: roam3dPlan({}), family: 1 },
      { ...still, x: 11024, y: 8000, z: 10000, plan: roam3dPlan({}), family: 1 },
      { ...still, x: 20000, y: 8000, z: 20000, plan: roam3dPlan({}), family: 2 },
      { ...still, x: 20000, y: 8000, z: 21024, plan: roam3dPlan({}), family: 2 },
    ]);
    const c = w.cells;
    c.mother[b] = a; c.gx[a] = I32_MAX; c.gx[b] = I32_MIN;
    c.mother[f] = e; c.gy[e] = I32_MIN; c.gy[f] = I32_MAX; c.gx[e] = 5; c.gx[f] = 5;
    w.labelBodies();
    w.bodyStats();
    w.buildHash();
    for (const s of [a, b, e, f]) expect(inner(w).exposed(s), `slot ${s}`).toBe(3);
  });

  it('a kept daughter born across the seam is offered the diagonal brace (rest 1448) to her mother\'s mother', () => {
    const w = new Roam3dWorld(cfg);
    const plan = roam3dPlan({ 0: [0, 2, 1] });
    // P is M's mother, one tile +z of M. M (lattice (max, 0)) keeps a daughter in front: (max + 1, 0) = (min, 0), and
    // P at (max, 1) is at offset (-1, 1) from her, wrapped.
    const [p, m] = w.found([
      { ...still, x: 10000, y: 8000, z: 11024, plan: roam3dPlan({}), family: 1 },
      { ...still, x: 10000, y: 8000, z: 10000, plan, family: 1 },
    ]);
    const c = w.cells;
    c.mother[m] = p;
    c.gx[p] = I32_MAX; c.gy[p] = 1;
    c.gx[m] = I32_MAX; c.gy[m] = 0;
    c.orient[m] = 0;
    setStore(w, m, 2 * w.params.birthStore + 40);
    w.stepOnce();
    expect(w.divisions).toBe(1);
    const d = w.liveSlots().find((s) => s !== p && s !== m)!;
    expect(c.mother[d]).toBe(m);
    expect(c.gx[d]).toBe(I32_MIN);
    const braces = [0, 1, 2, 3].map((k) => [c[`brace${k}` as 'brace0'][d], c[`braceRest${k}` as 'braceRest0'][d]]);
    expect(braces).toContainEqual([p, 1448]);
  });

  /**
   * Shifting every lattice place by a constant (mod 2^32) must not change anything else: the step only reads lattice
   * differences and equalities. The shift puts the founders' bodies across both ends of i32 in x and in y.
   */
  for (const [name, c0, warm] of [['small seed 1', small(1), 250], ['HUNT seed 1', small(1, HUNT), 250]] as const) {
    it(`${name}: a world with every lattice place shifted across the seam steps exactly as the unshifted one`, () => {
      const base = foundRoam3d(c0);
      base.advance(warm);
      const snap = base.snapshot();
      const shifted: Roam3dSnapshot = { ...snap, cells: { ...snap.cells } };
      const gx = snap.cells.gx.slice(), gy = snap.cells.gy.slice();
      let multi = 0;
      for (const s of base.liveSlots()) {
        gx[s] = (gx[s] + (I32_MAX - 1)) | 0;
        gy[s] = (gy[s] + I32_MIN + 1) | 0;
        if (base.cells.root[s] !== s) multi++;
      }
      expect(multi).toBeGreaterThan(15);
      shifted.cells.gx = gx;
      shifted.cells.gy = gy;
      const a = new Roam3dWorld(c0);
      a.restore(snap);
      const b = new Roam3dWorld(c0);
      b.restore(shifted);
      for (let t = 0; t < 120; t++) {
        a.stepOnce();
        b.stepOnce();
        expect(b.step).toBe(a.step);
        expect(b.reservoir, `reservoir at step ${a.step}`).toBe(a.reservoir);
        expect(b.nextCid, `nextCid at step ${a.step}`).toBe(a.nextCid);
        for (const f of CELL_FIELDS) {
          if (f === 'gx' || f === 'gy') continue;
          const x = a.cells[f], y = b.cells[f];
          for (let s = 0; s < a.dims.cap; s++) if (x[s] !== y[s]) expect.fail(`step ${a.step}: ${f}[${s}] ${x[s]} vs ${y[s]}`);
        }
        expect(Array.from(b.fields.waterFood)).toEqual(Array.from(a.fields.waterFood));
        expect(Array.from(b.fields.floorFood)).toEqual(Array.from(a.fields.floorFood));
      }
    }, 60_000);
  }

  it('cids stop below 2^31: nextCid past R3_CID_MAX + 1 is refused, and a world at the top stops giving serials', () => {
    const w = foundRoam3d(small(1));
    w.advance(20);
    const snap = w.snapshot();
    const b = new Roam3dWorld(small(1));
    expect(() => b.restore({ ...snap, nextCid: R3_CID_MAX + 2 })).toThrow(/nextCid/);
    // Every cid moved to the top of the range, order kept, with one exactly R3_CID_MAX and nextCid = 2^31: no birth can
    // happen, and the world still steps (the labelling's INT_MAX sentinel is a real cid here).
    const live = w.liveSlots();
    const cells = { ...snap.cells, cid: snap.cells.cid.slice() };
    live.forEach((s, i) => { cells.cid[s] = R3_CID_MAX - (live.length - 1 - i); });
    const top: Roam3dSnapshot = { ...snap, cells, nextCid: R3_CID_MAX + 1 };
    checkRoam3dState(top, b.dims, b.params, b.paramsKey);
    b.restore(top);
    const before = b.divisions;
    b.advance(60);
    expect(b.divisions).toBe(before);
    expect(b.nextCid).toBe(R3_CID_MAX + 1);
    expect(b.ccUnconverged).toBe(0);
    expect(b.residual()).toBe(0);
  });
});

describe('unknown-keys', () => {
  it('a config key the kernel does not know is refused (a misspelt control is not silently ignored)', () => {
    const bad = { ...defaultRoam3dConfig(), thruts: false } as unknown as Roam3dConfig;
    expect(() => validateRoam3dConfig(bad)).toThrow(/unknown config key thruts/);
    expect(() => roam3dParams(bad)).toThrow(/unknown config key thruts/);
    expect(() => new Roam3dWorld(bad)).toThrow(/unknown config key/);
    // Known optional keys, present or present-but-undefined, are fine.
    expect(() => validateRoam3dConfig({ ...defaultRoam3dConfig(), life: undefined, thrust: false })).not.toThrow();
    expect(() => validateRoam3dConfig(small(1, HUNT))).not.toThrow();
  });
});
