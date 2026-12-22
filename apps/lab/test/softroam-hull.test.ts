import { describe, expect, it } from 'vitest';
import { dialDefaults, dialOptions, linkSwitches, type SoftSwitches } from '../src/softroam/dials.ts';
import { defaultSoftRoamConfig, planEntry, SOFT_U, type SoftRoamConfig, softRoamCos, softRoamSin, SoftRoamWorld } from '../src/softroam/kernel.ts';
import { foundSoftRoam, HULL_DEFAULTS, softRoamConfig } from '../src/softroam/view.ts';

/** Soft Roam hull drag (NOTE-7): a cell pays for the part of its motion that points into open water, not toward a touching cell of its own body. */

const U = SOFT_U;
const still = (over: Partial<SoftRoamConfig> = {}): SoftRoamConfig => ({
  ...defaultSoftRoamConfig(), size: 64, matter: 100_000, maxCells: 64, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0,
  leakSide: 0, leakCell: 0, moveCost: 0, life: undefined, turnMax: 0, ...over,
});
type Priv = {
  labelHi: number; allocate(): number; place(c: number, x: number, y: number, g: readonly number[], f: number, s: number, p: number): void;
  braceNew(c: number, m: number): void; buildOffsets(): void; rebuildLive(): void; labelBodies(): void; findMates(): void;
  openWater(c: number, vx: number, vy: number): Int32Array; _reverseScan: boolean;
};
const priv = (w: SoftRoamWorld): Priv => w as unknown as Priv;

/** A planted body `across` cells wide and `along` long, its length at `tilt` (1024 a turn) from its heading (due east). */
function plant(over: Partial<SoftRoamConfig>, along: number, across: number, tilt = 0, reverse = false): { w: SoftRoamWorld; cells: number[] } {
  const w = new SoftRoamWorld(still(over));
  if (reverse) { w._testSlotOrder([...Array(64).keys()].reverse()); priv(w)._reverseScan = true; }
  const p = priv(w);
  const rest = w.addPlan(Array.from({ length: 16 }, (_, m) => planEntry(8, 0, m)));
  const cells: number[] = [];
  const cs = softRoamCos(tilt) / 16384, sn = softRoamSin(tilt) / 16384;
  for (let c = 0; c < across; c++) for (let r = 0; r < along; r++) {
    const lx = r - (along - 1) / 2, ly = c - (across - 1) / 2;
    const s = p.allocate();
    p.place(s, Math.round((32 + lx * cs - ly * sn) * U), Math.round((32 + lx * sn + ly * cs) * U), [0, 128, 0, 0, 0], 1, 100, rest);
    w.reservoir -= 100;
    w.heading[s] = 0; w.gx[s] = r; w.gy[s] = c; w.body[s] = 1;
    w.mother[s] = r > 0 ? cells[cells.length - 1] : c > 0 ? cells[(c - 1) * along] : -1;
    cells.push(s);
  }
  p.rebuildLive(); p.labelBodies(); p.buildOffsets();
  for (const s of cells) if (w.mother[s] >= 0) p.braceNew(s, w.mother[s]);
  return { w, cells };
}

/** How far the body's middle goes in the last 100 of 300 steps, in tiles east and south, and the direction of its length at the end in degrees. */
function swim(over: Partial<SoftRoamConfig>, along: number, across: number, tilt = 0): { x: number; y: number; length: number } {
  const { w, cells } = plant(over, along, across, tilt);
  w.advance(200);
  const x0 = cells.map((c) => w.x[c]), y0 = cells.map((c) => w.y[c]);
  w.advance(100);
  expect(w.census().residual).toBe(0);
  const a = cells[0], b = cells[along - 1];
  return {
    x: cells.reduce((s, c, i) => s + w.dlt(x0[i], w.x[c]), 0) / cells.length / U,
    y: cells.reduce((s, c, i) => s + w.dlt(y0[i], w.y[c]), 0) / cells.length / U,
    length: (Math.atan2(w.dlt(w.y[a], w.y[b]), w.dlt(w.x[a], w.x[b])) * 180) / Math.PI,
  };
}

describe('soft roam hull: planted bodies', () => {
  it('a file outswims a plate of the same cell count, and with the key off they match', () => {
    // Eight cells: a file end on, a 2 by 4 plate across the heading, and the file sideways.
    const file = swim({ hull: 0.5 }, 8, 1).x, plate = swim({ hull: 0.5 }, 2, 4).x, side = swim({ hull: 0.5 }, 1, 8).x;
    expect(file).toBeGreaterThan(1.4 * plate);
    expect(plate).toBeGreaterThan(1.3 * side);
    const off = [swim({}, 8, 1).x, swim({}, 2, 4).x, swim({}, 1, 8).x];
    expect(Math.max(...off) - Math.min(...off)).toBeLessThan(0.01);
    expect(off[0]).toBeGreaterThan(file);
  });

  it('a file at an angle to its heading slides toward its own length and is not turned by the drag; with the key off it goes straight along the heading', () => {
    const on = swim({ hull: 0.5 }, 8, 1, 71); // 25 degrees
    const off = swim({}, 8, 1, 71);
    expect(Math.abs(off.y)).toBeLessThan(0.05);
    expect(on.y / on.x).toBeGreaterThan(0.15);
    expect(Math.abs(on.length - 25)).toBeLessThan(6);
    expect(Math.abs(off.length - 25)).toBeLessThan(2);
  });

  it('a lone cell is always in open water: it settles at keep\'s speed less the drag', () => {
    const on = swim({ hull: 0.5 }, 1, 1).x, off = swim({}, 1, 1).x;
    // Steady speed is thrust / (1 - keep + hull): a quarter against three quarters.
    expect(off / on).toBeGreaterThan(2.8);
    expect(off / on).toBeLessThan(3.2);
  });
});

describe('soft roam hull: the open-water part of a velocity', () => {
  it('takes out what points at a mate, whatever the order of the mates, and never adds to the motion', () => {
    const { w, cells } = plant({ hull: 0.5 }, 3, 3);
    const p = priv(w);
    p.findMates();
    const at = (i: number, vx: number, vy: number) => [...p.openWater(cells[i], vx, vy)];
    // cells[3 c + r]: r along x, c along y. The middle one is sheltered every way, the front middle one everywhere but ahead.
    expect(at(4, 300, 0)).toEqual([0, 0]);
    expect(at(4, -200, 170)).toEqual([0, 0]);
    expect(at(5, 300, 0)).toEqual([300, 0]);
    expect(at(5, 300, 200)).toEqual([300, 0]);
    expect(at(5, -300, 0)).toEqual([0, 0]);
    // A corner: open ahead and to its outer side.
    expect(at(8, 300, 200)).toEqual([300, 200]);
    expect(at(8, -300, 200)).toEqual([0, 200]);
    for (let i = 0; i < 9; i++) for (let k = 0; k < 32; k++) {
      const vx = Math.trunc((2000 * softRoamCos(k * 32 + 5)) / 16384), vy = Math.trunc((2000 * softRoamSin(k * 32 + 5)) / 16384);
      const [x, y] = at(i, vx, vy);
      expect(x * vx + y * vy).toBeGreaterThanOrEqual(0);
      expect(x * x + y * y).toBeLessThanOrEqual(vx * vx + vy * vy);
    }
  });

  it('a mate shelters only the motion toward it: a bent file moving toward its hollow side is dragged at every cell', () => {
    const { w, cells } = plant({ hull: 0.5 }, 3, 1);
    // The two ends moved a little toward +y: the middle cell has a mate on each side, each about 6 degrees ahead of square to its motion.
    w.y[cells[0]] += 100; w.y[cells[2]] += 100;
    const p = priv(w);
    p.findMates();
    const [x, y] = p.openWater(cells[1], 0, 700);
    expect(Math.abs(x)).toBeLessThan(5);
    expect(y).toBeGreaterThan(670);
  });

  it('drag never speeds a cell up, and never jumps, however its mates crowd it', () => {
    const { w, cells } = plant({ hull: 0.5 }, 3, 1);
    const p = priv(w);
    const at = (a: number[], b: number[], v: number[]): number[] => {
      for (const [k, d] of [[0, a], [2, b]] as const) { w.x[cells[k]] = w.x[cells[1]] + d[0]; w.y[cells[k]] = w.y[cells[1]] + d[1]; }
      p.findMates();
      return [...p.openWater(cells[1], v[0], v[1])];
    };
    // Two mates where a plain sum adds speed, and one unit further, where a cutoff would jump.
    const near = at([1200, 400], [402, 1200], [1000, 0]), next = at([1200, 400], [403, 1200], [1000, 0]);
    expect(Math.hypot(near[0] - next[0], near[1] - next[1])).toBeLessThan(5);
    for (let k = 0; k < 2000; k++) {
      const r = (i: number) => (Math.imul(k * 7 + i + 1, 0x9e3779b1) >>> 8) & 1023;
      const pt = (i: number) => { const d = 1 + r(i) * 1.2; return [Math.round((d * softRoamCos(r(i + 1))) / 16384), Math.round((d * softRoamSin(r(i + 1))) / 16384)]; };
      const v = [r(4) * 2 - 1023, r(5) * 2 - 1023];
      const o = at(pt(0), pt(2), v);
      for (const h of [0.25, 0.5, 0.75]) expect(Math.hypot(v[0] - h * o[0], v[1] - h * o[1])).toBeLessThanOrEqual(Math.hypot(v[0], v[1]) + 2);
    }
  });
});

describe('soft roam hull: the key', () => {
  it('refuses a share a cell cannot lose', () => {
    expect(() => new SoftRoamWorld(still({ hull: 0.8 }))).toThrow(/Invalid hull/);
    expect(() => new SoftRoamWorld(still({ hull: -0.1 }))).toThrow(/Invalid hull/);
    expect(() => new SoftRoamWorld(still({ hull: Number.NaN }))).toThrow(/Invalid hull/);
    expect(() => new SoftRoamWorld(still({ hull: 0.75 }))).not.toThrow();
  });

  it('0 is the world without the key', () => {
    const a = foundSoftRoam({ seed: 3, size: 48, start: 'garden' }), b = foundSoftRoam({ seed: 3, size: 48, start: 'garden', overrides: { hull: 0 } });
    a.advance(200); b.advance(200);
    expect(b.digest()).toBe(a.digest());
  });

  it('gives one history whatever slots the cells sit in and whatever order they are scanned in, with the matter exact', () => {
    const run = (rev: boolean, over: Partial<SoftRoamConfig>): number => {
      const w = new SoftRoamWorld({ ...softRoamConfig({ seed: 5, size: 32, start: 'hull', overrides: over }), maxCells: 512 });
      if (rev) { w._testSlotOrder([...Array(512).keys()].reverse()); priv(w)._reverseScan = true; }
      const from = foundSoftRoam({ seed: 5, size: 32, start: 'hull' });
      const plan = w.addPlan([...from.plans[1]]);
      for (let k = 0; k < 12; k++) w.found((3 + 8 * (k % 4)) * U, (3 + 9 * Math.floor(k / 4)) * U, [160, 128, 0, 0, 0], 1, undefined, plan);
      for (let s = 0; s < 1500; s++) { w.stepOnce(); if (s % 100 === 0) expect(w.census().residual).toBe(0); }
      w.checkInvariants();
      expect(w.census().largest).toBeGreaterThan(5);
      return w.digest();
    };
    const on = run(false, {});
    expect(run(true, {})).toBe(on);
    expect(run(false, { hull: 0 })).not.toBe(on);
  });
});

describe('soft roam hull: the start and its dials', () => {
  const sw: SoftSwitches = { seed: 2, size: 64, start: 'hull', kinds: false, toughness: false };
  it('starts every body from one plan, and the default dials are the start', () => {
    const w = foundSoftRoam({ seed: 2, size: 64, start: 'hull' });
    const pids = new Set<number>();
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) pids.add(w.pid[c]);
    expect(pids.size).toBe(1);
    expect(w.cfg).toMatchObject(HULL_DEFAULTS);
    expect(w.cfg.kinds).toBeUndefined();
    const o = dialOptions(sw, dialDefaults('hull'));
    expect(o.overrides).toBeUndefined();
    expect(softRoamConfig(o)).toEqual(softRoamConfig({ seed: 2, size: 64, start: 'hull' }));
  });
  it('each of the start\'s own keys can be turned off by its dial, and the hull dial reaches any other start', () => {
    for (const k of ['hull', 'heal', 'releaseMin', 'releaseGap']) {
      const cfg = softRoamConfig(dialOptions(sw, { ...dialDefaults('hull'), [k]: 0 })) as unknown as Record<string, unknown>;
      expect(cfg[k], k).toBeUndefined();
    }
    for (const start of ['bodies', 'garden', 'grown-lines'] as const) {
      const s: SoftSwitches = { ...sw, start, kinds: start !== 'grown-lines' };
      expect(softRoamConfig(dialOptions(s, dialDefaults(start))).hull, start).toBeUndefined();
      expect(softRoamConfig(dialOptions(s, { ...dialDefaults(start), hull: 0.25 })).hull, start).toBe(0.25);
    }
  });
  it('a link to the start has every cell alike; where the page does not offer the start, the link opens the garden', () => {
    const defaults = { seed: '1', start: 'bodies', kinds: '1', toughness: '0' };
    expect(linkSwitches('#start=hull&seed=1', defaults)).toMatchObject({ start: 'hull', kinds: '0' });
    expect(linkSwitches('#start=hull&kinds=1', defaults).kinds).toBe('1');
    expect(linkSwitches('#start=hull', defaults, (id, v) => !(id === 'start' && v === 'hull')).start).toBe('garden');
  });
});
