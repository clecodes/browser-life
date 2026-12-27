import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dialDefaults, dialOptions, fixDial, ROAM_DIALS, type RoamSwitches } from '../src/roam/dials.ts';
import { foundRoam, roamConfig } from '../src/roam/view.ts';

const sw: RoamSwitches = { seed: 2, size: 64, start: 'grown-all', compost: true, kinds: true, toughness: false };

describe('roam page dials', () => {
  it('at their defaults give the same world as the page before dials (half-bite shells, crack 2,000)', () => {
    const before = { seed: 2, size: 64, start: 'grown-all' as const, mut: 0.02, drain: 2, flow: 0.015625, life: 2000, compost: true, kinds: true, crack: 2000, toughness: false, shellBite: 0.5 };
    const a = foundRoam(dialOptions(sw, dialDefaults()));
    const b = foundRoam(before);
    for (let s = 0; s < 400; s++) { a.stepOnce(); b.stepOnce(); }
    expect(a.digest()).toBe(b.digest());
    expect(dialOptions(sw, dialDefaults()).overrides).toBeUndefined();
  });
  it('every dial at its lowest and highest makes a valid world, and the value reaches the config', () => {
    for (const d of ROAM_DIALS) {
      for (const v of [d.min, d.max]) {
        const vals = { ...dialDefaults(), [d.id]: v };
        if (d.id === 'minStore') vals.birthStore = Math.max(vals.birthStore, v);
        if (d.id === 'birthStore') vals.minStore = Math.min(vals.minStore, v);
        const w = foundRoam(dialOptions(sw, vals));
        expect(w.census().cells, `${d.id} = ${v}`).toBeGreaterThan(0);
        for (let s = 0; s < 20; s++) w.stepOnce();
        expect(w.census().residual).toBe(0);
      }
    }
    const cfg = roamConfig(dialOptions(sw, { ...dialDefaults(), crack: 750, shellBite: 0.3, bite: 5, leakSide: 20, patchEvery: 40 }));
    expect(cfg.crack).toBe(750);
    expect(cfg.shellBite).toBe(0.3);
    expect(cfg.bite).toBe(5);
    expect(cfg.leakSide).toBe(0.02);
    expect(cfg.patchEvery).toBe(160); // 40 in a 128 arena is 160 in a 64 one (a quarter of the area)
  });
  it('any value typed or linked becomes one the world accepts, and store limits that cross are held apart', () => {
    for (const d of ROAM_DIALS) {
      for (const v of [Number.NaN, -1e9, 1e9, d.min + 1e-6, (d.min + d.max) / 3, d.max - 1e-6, 1e-7, 1.5]) {
        const vals = { ...dialDefaults(), [d.id]: fixDial(d, v) };
        const w = foundRoam(dialOptions(sw, vals));
        w.stepOnce();
        expect(w.census().residual).toBe(0);
      }
    }
    const crossed = roamConfig(dialOptions(sw, { ...dialDefaults(), birthStore: 10, minStore: 16 }));
    expect(crossed.minStore).toBe(10);
    expect(() => foundRoam(dialOptions(sw, { ...dialDefaults(), birthStore: 10 }))).not.toThrow();
    expect(() => foundRoam(dialOptions(sw, { ...dialDefaults(), minStore: 150 }))).not.toThrow();
  });
  it('turns off what its switches turn off', () => {
    const cfg = roamConfig(dialOptions(sw, { ...dialDefaults(), flow: 0 }));
    expect(cfg.flow).toBeUndefined();
    expect(cfg.kinds).toBeUndefined();
    expect(cfg.crack).toBeUndefined();
    expect(cfg.shellBite).toBeUndefined();
    const noTouch = roamConfig(dialOptions(sw, { ...dialDefaults(), drain: 0, seal: 300 }));
    expect(noTouch.drain).toBeUndefined();
    expect(noTouch.seal).toBeUndefined();
    expect(noTouch.crack).toBeUndefined();
  });
  it('the links on the page give exactly the scored settings', () => {
    const html = readFileSync(new URL('../roam/index.html', import.meta.url), 'utf8');
    const links = [...html.matchAll(/href="#(seed=[^"]*)"/g)].map((m) => new URLSearchParams(m[1].replaceAll('&amp;', '&')));
    const scored = [
      { seed: 6, start: 'grown-blocks' as const, drain: 2, planMut: 0.2, overrides: { leakSide: 0.03125, leakCell: 0.00390625, moveCost: 0.125, patchRadius: 3, patchFood: 4000, patchEvery: 10, maxBody: 64, planDup: 0.5 } },
      { seed: 3, start: 'grown-blocks' as const, drain: 2, planMut: 0.2, overrides: { leakSide: 0.0078125, leakCell: 0.001953125, moveCost: 0.03125, patchRadius: 3, patchFood: 4000, patchEvery: 20, ahead: true, openBite: 0.5 } },
    ];
    expect(links).toHaveLength(scored.length);
    links.forEach((q, k) => {
      const dials = dialDefaults();
      for (const d of ROAM_DIALS) if (q.has(d.id)) dials[d.id] = fixDial(d, Number(q.get(d.id)));
      const linked: RoamSwitches = { seed: Number(q.get('seed')), size: Number(q.get('size')), start: q.get('start') as RoamSwitches['start'], compost: q.get('compost') === '1', kinds: q.get('kinds') === '1', toughness: q.get('toughness') === '1', ahead: q.get('ahead') === '1' };
      const a = foundRoam(dialOptions(linked, dials));
      const b = foundRoam(scored[k]);
      expect(a.cfg).toEqual(b.cfg);
      for (let s = 0; s < 400; s++) { a.stepOnce(); b.stepOnce(); }
      expect(a.digest()).toBe(b.digest());
    });
  });
  it('leaves facing out where the world cannot have it', () => {
    const on = { ...sw, ahead: true };
    expect(roamConfig(dialOptions(on, dialDefaults())).ahead).toBeUndefined(); // kinds are on
    expect(roamConfig(dialOptions({ ...on, kinds: false }, { ...dialDefaults(), drain: 0 })).ahead).toBeUndefined();
    expect(roamConfig(dialOptions({ ...on, kinds: false, start: 'chasers' }, dialDefaults())).ahead).toBeUndefined();
    expect(roamConfig(dialOptions({ ...on, kinds: false }, { ...dialDefaults(), openBite: 0.25 }))).toMatchObject({ ahead: true, openBite: 0.25 });
  });
});
