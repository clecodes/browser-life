/** Jaws are heavy (`mouthDrag`, CONTRACT-3D.md section 4.10): a mouth is a blunt weight the rest of its body pushes. */
import { describe, expect, it } from 'vitest';
import {
  defaultRoam3dConfig, foundRoam3d, KIND_MOUTH, planEntry, PLAN_REST, roam3dParams, roam3dParamsKey, Roam3dWorld, type Roam3dConfig,
} from '../src/index.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });
const STACK = { kinds: true, hunters: true, drain: 4, preyHi: 16, seal: 20, sight: 6, steer: true, wearShelter: 3 } as const;
const rest = Array.from({ length: 16 }, (_, m) => planEntry(PLAN_REST, 0, m));
type At = readonly [gx: number, gy: number];
const LINE: At[] = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]];
const PLATE: At[] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]];

/**
 * One body with the cells of `places` (each linked to an earlier neighbour), mouths at the listed indices, driving
 * straight ahead with nothing to eat or chase. Returns the tiles its middle covers in `steps`.
 */
function swim(places: readonly At[], mouths: readonly number[], extra: Partial<Roam3dConfig> = {}, order?: number[]): { far: number; paid: number; w: Roam3dWorld } {
  const w = new Roam3dWorld(small(5, {
    kinds: true, startPatches: 0, patchEvery: 1_000_000, life: undefined, leakSide: 0, leakCell: 0, moveCost: 1 / 32, swimCost: 0, lift: 0, ...extra,
  }));
  const ids = w.found(places.map(([gx, gy]) => ({ chase: 0, drive: 128, turn: -512, lift: 0, x: 8192 + gx * 1024, y: 8192, z: 8192 + gy * 1024, plan: rest, family: 1, store: 190 })), order);
  const c = w.cells;
  places.forEach(([gx, gy], i) => {
    const s = ids[i];
    c.gx[s] = gx; c.gy[s] = gy; c.yaw[s] = 0; c.orient[s] = 0;
    if (mouths.includes(i)) c.kind[s] = KIND_MOUTH;
    if (i > 0) c.mother[s] = ids[places.findIndex(([x, y]) => Math.abs(x - gx) + Math.abs(y - gy) === 1)];
  });
  // The first neighbour in the list is an earlier one for every cell but the root in both shapes.
  const middle = (): number => ids.reduce((a, s) => a + c.x[s], 0) / ids.length;
  const x0 = middle(), r0 = w.reservoir;
  w.advance(40);
  expect(w.residual()).toBe(0);
  expect(w.census()).toMatchObject({ bodies: 1, cells: places.length });
  return { far: (middle() - x0) / 1024, paid: w.reservoir - r0, w };
}

describe('mouthDrag: the key', () => {
  it('is absent from the default key, needs kinds, and is held to keep', () => {
    const base = roam3dParamsKey(roam3dParams(small(1, { kinds: true })));
    expect(base).not.toContain('mouthDrag');
    expect(roam3dParamsKey(roam3dParams(small(1, { kinds: true, mouthDrag: 0 })))).toBe(base);
    expect(roam3dParamsKey(roam3dParams(small(1, { kinds: true, mouthDrag: 64 })))).toBe(`${base},mouthDrag=64`);
    // 0 is off whatever the kinds: the default world with it is the default world.
    expect(roam3dParamsKey(roam3dParams(small(1, { mouthDrag: 0 })))).toBe(roam3dParamsKey(roam3dParams(small(1))));
    expect(() => roam3dParams(small(1, { mouthDrag: 64 }))).toThrow(/mouthDrag needs kinds/);
    expect(() => roam3dParams(small(1, { kinds: true, mouthDrag: 193 }))).toThrow(/mouthDrag/);
    expect(() => roam3dParams(small(1, { kinds: true, mouthDrag: 0.5 }))).toThrow(/mouthDrag/);
  });

  it('tests the springs against the keep a dragging mouth has left', () => {
    // 2 (4 kBond + 4 kBrace + 12 kRep) / 4096 = 2.25: stable at keep 192, not at keep 0.
    const stiff = { kinds: true, kBond: 200, kBrace: 184 };
    expect(() => roam3dParams(small(1, stiff))).not.toThrow();
    expect(() => roam3dParams(small(1, { ...stiff, mouthDrag: 192 }))).toThrow(/springs too stiff for keep 0/);
  });
});

describe('mouthDrag: a mouth is a weight the body pushes', () => {
  it('more mouths swim slower, by the share the drag predicts, and pay the same for it', () => {
    const runs = [[], [5], [4, 5], [3, 4, 5], [0, 1, 2, 3, 4, 5]].map((m) => swim(LINE, m, { mouthDrag: 128 }));
    for (let i = 1; i < runs.length; i++) expect(runs[i].far).toBeLessThan(0.95 * runs[i - 1].far);
    for (const r of runs) expect(r.paid).toBe(runs[0].paid);
    // Terminal speed goes as thrust over summed loss: six cells losing 64, one of them 96 more at its three bare sides.
    expect(runs[1].far / runs[0].far).toBeCloseTo((6 * 64) / (6 * 64 + 96), 1);
  });

  it('a mouth in the middle of its body, covered all round, costs nothing; at a corner it does', () => {
    const none = swim(PLATE, [], { mouthDrag: 128 }).far;
    expect(swim(PLATE, [4], { mouthDrag: 128 }).far).toBe(none);
    expect(swim(PLATE, [0], { mouthDrag: 128 }).far).toBeLessThan(0.97 * none);
  });

  it('a stronger drag is slower; without the key mouths swim as plain cells do, bit for bit', () => {
    const at = (mouthDrag?: number): number => swim(LINE, [4, 5], mouthDrag === undefined ? {} : { mouthDrag }).far;
    expect(at(16)).toBeLessThan(at());
    expect(at(192)).toBeLessThan(at(16));
    expect(at(0)).toBe(at());
    expect(at()).toBe(swim(LINE, []).far);
  });

  it('does not depend on which slots the cells sit in', () => {
    const a = swim(LINE, [4, 5], { mouthDrag: 128 });
    const b = swim(LINE, [4, 5], { mouthDrag: 128 }, [40, 3, 77, 12, 9, 501]);
    expect(b.far).toBe(a.far);
  });
});

describe('mouthDrag: in the whole hunt stack', () => {
  it('at 0 every digest is the one without the key; on, matter is conserved and a restored world steps the same', () => {
    const off = foundRoam3d(small(2, STACK)), zero = foundRoam3d(small(2, { ...STACK, mouthDrag: 0 }));
    const cfg = small(2, { ...STACK, mouthDrag: 128 });
    const on = foundRoam3d(cfg);
    for (let i = 0; i < 6; i++) {
      off.advance(50); zero.advance(50); on.advance(50);
      expect(zero.digest()).toBe(off.digest());
      expect(on.residual()).toBe(0);
    }
    expect(on.census().mouths).toBeGreaterThan(0);
    expect(on.digest()).not.toBe(off.digest());
    const back = new Roam3dWorld(cfg);
    back.restore(on.snapshot());
    on.advance(60); back.advance(60);
    expect(back.digest()).toBe(on.digest());
  });

  it('without sight (no hash built in commands) a restored world still steps the same', () => {
    const cfg = small(3, { ...STACK, sight: undefined, mouthDrag: 128 });
    const a = foundRoam3d(cfg);
    a.advance(200);
    const b = new Roam3dWorld(cfg);
    b.restore(a.snapshot());
    a.advance(40); b.advance(40);
    expect(b.digest()).toBe(a.digest());
  });
});
