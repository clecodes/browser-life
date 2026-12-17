import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { foundRoam3d, roam3dWorldPreset } from '@bl/softroam3d-ref';
import { roam3dPageConfig } from '../../apps/lab/src/softroam3d/worker-protocol.ts';
import { census, config, every, seeds, steps } from '../softroam/super3d-panel.ts';
import { match, peaks, report, score } from '../softroam/super3d-report.ts';

it('replays L5 full and changes only one setting per control', () => {
  for (const seed of seeds) {
    const full = config(seed, 'full');
    expect(full).toEqual(roam3dPageConfig('tank', seed, false, 'hunt', 'drift100'));
    expect(full).toMatchObject({ grounds: 8, groundsHold: 8000, groundsDrift: 100, hunters: true, steer: true,
      sight: 6, kinds: true, wearShelter: 3, drain: 4, seal: 150, preyHi: 16, leakSide: 1 / 16, leakCell: 1 / 64 });
    expect(full).not.toHaveProperty('corpseOut');
    expect({ ...config(seed, 'noSteer'), steer: true }).toEqual(full);
    expect(config(seed, 'noSteer')).not.toHaveProperty('steer');
    expect({ ...config(seed, 'noDrift'), groundsDrift: 100 }).toEqual(full);
    expect(config(seed, 'noDrift')).not.toHaveProperty('groundsDrift');
    expect(config(seed, 'corpseHalf')).toEqual({ ...full, corpseOut: 0.5 });
  }
});

it('matches the original seed 50 L5 census and leaves subsequent evolution unchanged', () => {
  const found = () => foundRoam3d(config(50, 'full'), { founders: roam3dWorldPreset('tank').founders });
  const w = found(), untouched = found();
  for (let i = 0; i < 5; i++) {
    census(w);
    w.advance(100);
  }
  expect(census(w)).toEqual({ step: 500, g: 466, h: 154, residual: 0 });
  w.stepOnce();
  untouched.advance(501);
  expect(w.digest()).toBe(untouched.digest());
});

const trace = (...bins: number[]): number[] => Array.from({ length: steps / every + 1 }, (_, i) =>
  bins.includes(Math.floor((i * every - 6000) / 500)) ? 200 : 100);

it('requires a rise and fall, strict neighbors and distinct, delayed peaks', () => {
  expect(peaks([75, 100, 75])).toEqual([1]);
  expect(peaks([75, 100, 76])).toEqual([]);
  expect(peaks([75, 100, 76], 20)).toEqual([1]);
  expect(peaks([75, 100, 75], 30)).toEqual([]);
  expect(peaks([75, 100, 100, 75])).toEqual([]);
  expect(match([2, 4, 6], [3, 5, 9])).toEqual([{ g: 2, h: 3 }, { g: 6, h: 9 }]);
  expect(match([34], [35], 1)).toEqual([]); // No match across the boundary.
});

it('separates coexistence, a transient, synchronous peaks and repeated late swings', () => {
  expect(score({ g: trace(), h: trace() })).toMatchObject({ coexist: true, swings: false });
  expect(score({ g: trace(4), h: trace(6) }).swings).toBe(false);
  expect(score({ g: trace(4, 11, 17), h: trace(6, 13, 19) }).swings).toBe(false);
  const g = trace(4, 15, 24);
  expect(score({ g, h: g }).pairs).toEqual([]);
  const h = trace(7, 16, 26);
  expect(score({ g, h })).toMatchObject({ coexist: true, swings: true });
  h[h.length - 1] = 0;
  expect(score({ g, h })).toMatchObject({ coexist: false, swings: false });
});

it('reproduces the reported panel and replay from the archived counts', () => {
  const file = new URL('../../docs/softroam-2026-11-25/hunter-panel.jsonl', import.meta.url);
  const runs = readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const { replay, summary, results } = report(runs);
  expect(replay).toBe(23306);
  expect(summary.map(s => [s.arm, s.coexist, s.swings, s.pairs, s.rotationsAtLeastObserved])).toEqual([
    ['full', 6, 0, 7, 0], ['noSteer', 6, 1, 11, 1], ['noDrift', 6, 0, 2, 6], ['corpseHalf', 6, 1, 10, 1],
  ]);
  expect(results.filter(r => r.swings).map(r => [r.seed, r.arm])).toEqual([[23301, 'noSteer'], [23304, 'corpseHalf']]);
  const first = runs[0];
  const cfg = Object.fromEntries(Object.entries(first.cfg).reverse());
  expect(report([{ ...first, cfg }, ...runs.slice(1)]).summary).toEqual(summary);
  const g = [...first.g];
  g[1] = first.cfg.cap - first.h[1] + 1;
  expect(() => report([{ ...first, g }, ...runs.slice(1)])).toThrow(/invalid/);
  expect(() => report(runs.slice(1))).toThrow(/Incomplete/);
  expect(() => report([{ ...runs[0], maxAbsResidual: 1 }, ...runs.slice(1)])).toThrow(/invalid/);
});
