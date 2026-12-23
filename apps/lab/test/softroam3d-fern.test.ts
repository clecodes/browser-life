import { describe, expect, it } from 'vitest';
import { Fern3dWorld, layFern3dFood, type Fern3dSettings } from '../src/softroam3d/fern3d.ts';

const base: Fern3dSettings = { seed: 1, plan: 'frond', rich: 12, thin: 4, every: 10, mutate: true, life: 400 };

/** Food in the water, on the left and the right half. */
function sides(w: Fern3dWorld): [number, number] {
  const out: [number, number] = [0, 0];
  w.fields.waterFood.forEach((n, v) => { out[v % w.dims.fx < w.dims.fx / 2 ? 0 : 1] += n; });
  return out;
}

describe('3D fern: food laid from outside the kernel', () => {
  it('keeps matter exactly while bodies grow, age and die', () => {
    const w = new Fern3dWorld(base);
    expect(w.residual()).toBe(0);
    for (let k = 0; k < 6; k++) { w.advance(100); expect(w.residual()).toBe(0); }
    expect(w.census().deaths).toBeGreaterThan(0);
    expect(w.census().cells).toBeGreaterThan(2);
  });

  it('lays the asked amounts and touches no cell', () => {
    const w = new Fern3dWorld(base);
    w.advance(45);
    const before = Array.from(w.cells.store);
    layFern3dFood(w, 12, 4);
    expect(Array.from(w.cells.store)).toEqual(before);
    const half = w.dims.fieldCount / 2;
    expect(sides(w)).toEqual([12 * half, 4 * half]);
    expect(w.fields.floorFood.every((n) => n === 0)).toBe(true);
  });

  it('cuts both sides by the same share when food is short, and loses none', () => {
    const w = new Fern3dWorld({ ...base, matter: 200_000 });
    expect(w.residual()).toBe(0);
    const [rich, thin] = sides(w);
    expect(rich / thin).toBeGreaterThan(2.8);
    expect(rich / thin).toBeLessThan(3.2);
    expect(w.reservoir).toBeLessThan(2_000);
  });

  it('takes no food, or none left to lay, and refuses less than none', () => {
    const w = new Fern3dWorld(base);
    layFern3dFood(w, 0, 0);
    expect(w.residual()).toBe(0);
    w.reservoir = 0;
    layFern3dFood(w, 0, 0);
    expect(w.reservoir).toBe(0);
    expect(() => layFern3dFood(w, -1, 4)).toThrow(RangeError);
  });

  it('is the same world twice from one seed', () => {
    const run = (): string => { const w = new Fern3dWorld(base); w.advance(200); return w.digest(); };
    expect(run()).toBe(run());
  });
});
