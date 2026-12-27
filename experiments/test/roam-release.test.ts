import { describe, expect, it } from 'vitest';
import { ROAM_PLANS } from '../../apps/lab/src/roam/view.ts';
import { invade, type Setting } from '../roam/climb/spread.ts';
import { cellsOf, draw, pot } from '../roam/outlines/lot.ts';
import { release } from '../roam/outlines/release.ts';

const BRICK = '##/##/##/##';

describe('releasing a drawn body', () => {
  it('takes the same steps as the climb spreading test, in a small arena', () => {
    const s: Setting = { start: 'grown-blocks', drain: 2, size: 48, overrides: { patchRadius: 3, patchFood: 1500, maxBody: 32, ahead: true, openBite: 0.5 } };
    const resident = [...ROAM_PLANS.block], guest = [...ROAM_PLANS.line];
    const a = release(s, resident, guest, cellsOf('########'), 5, 1);
    const b = invade(s, resident, guest, 5, 1);
    expect(a.cells).toBeGreaterThan(0);
    expect(a.given).toBeGreaterThan(0);
    expect({ share: a.share, start: a.start, given: a.given, cells: a.cells }).toEqual(b);
  }, 120_000);

  it('draws only allowed bodies, of different kinds, the same ones every time', () => {
    const entry = (art: string, over = {}) => ({ art, fertile: true, capped: false, settled: true, steady: true, plan: [], size: 0, ...over });
    const list = [entry(BRICK), entry('####/#..#/#..#/####'), entry('#./#./##'), entry('.#./###/.#.'), entry('######', { capped: true }), entry('#####', { fertile: false }), entry('#./##')];
    const p = pot(list, BRICK, ['#./##']);
    expect(p.map((o) => o.art)).toEqual(['####/#..#/#..#/####', '#./#./##', '.#./###/.#.']);
    const six = draw([...p, entry('##/#./#.')], 6, 1);
    expect(six).toHaveLength(3);
    expect(draw([...p, entry('##/#./#.')].reverse(), 6, 1).map((o) => o.art)).toEqual(six.map((o) => o.art));
  });
});
