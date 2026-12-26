import { describe, expect, it } from 'vitest';
import { cellAt, CellFamilies, describeCell, jobColour, paintCells } from '../src/softroam/cells.ts';
import { SoftRoamWorld, SOFT_U } from '../src/softroam/kernel.ts';
import { foundSoftRoam, ROAM_PLANS, SoftRoamSession, softRoamConfig } from '../src/softroam/view.ts';

const GENES = [256, 128, 0, 0, 0];
/** Fixed here, so that tuning the start does not change what these tests set up. */
const STEADY = { birthStore: 60, minStore: 15, leakSide: 0.01, leakCell: 0.02, day: 400, foodSpread: 0.05, scentGain: 1, jobFeed: 24, jobLight: 1, lightFull: 1, jobRecover: 0.9, jobSwim: 4, room: 2, kinApart: false };
/** The economy the busy tests were written with: swallowing and release are common within a thousand steps. */
const BUSY = { life: 500, birthStore: 30, minStore: 8, leakSide: 0.15, patchFood: 4000, jobMix: 0.5, jobFeed: 24, jobLight: 6, jobRecover: 1, jobSwim: 16, lightFull: 8000, jobMut: 0.1, swallowMut: undefined, jobSwitch: undefined, digestYield: undefined, gulpRate: 0.004 };
/** An empty dish with one food-less world of its own, for cells placed by hand. */
function bare(over: Record<string, unknown> = {}): { w: SoftRoamWorld; plan: number } {
  const w = new SoftRoamWorld(softRoamConfig({ seed: 5, size: 32, start: 'cells', overrides: { startPatches: 0, patchEvery: 1_000_000, life: undefined, digestRate: 0, jobMut: 0, gulpRate: 0, ...STEADY, ...over } }));
  return { w, plan: w.addPlan(ROAM_PLANS.speck) };
}

describe('soft roam: cells inside cells', () => {
  it('matter is exact and every link holds at every step, with swallowing, release and host division', () => {
    let born = 0;
    for (const over of [{ gulpRate: 0.05, digestRate: 0.02 }, { gulpRate: 0.06, digestRate: 0, room: 4, jobLight: 3, jobIdle: true, jobCost: 0.002 }, { gulpRate: 0.06, digestRate: 0, room: 3, jobLight: 3, guestSwap: true }]) {
      const w = foundSoftRoam({ seed: 1, size: 64, start: 'cells', overrides: { ...BUSY, patchEvery: 80, ...over } });
      for (let s = 0; s < 900; s++) { w.stepOnce(); w.checkInvariants(); }
      expect(w.swallowedN).toBeGreaterThan(20);
      expect(w.freedN).toBeGreaterThan(5);
      born += w.innerBirths;
      expect(w.census().largest).toBe(1);
    }
    expect(born).toBeGreaterThan(0);
  });
  it('the world the page runs keeps its books, and swallowing gets going in it', () => {
    const w = foundSoftRoam({ seed: 1, size: 64, start: 'cells' });
    for (let s = 0; s < 5000; s++) { w.stepOnce(); if (s % 50 === 0) w.checkInvariants(); }
    w.checkInvariants();
    expect(w.swallowedN).toBeGreaterThan(20);
    expect(w.census().largest).toBe(1);
  });
  it('swallowMut sets how often the swallowing numbers change, and jobMut 0 stops them too', () => {
    const run = (over: Record<string, unknown>) => {
      const w = foundSoftRoam({ seed: 1, size: 64, start: 'cells', overrides: { gulpRate: 0, jobSwitch: 0, ...over } });
      w.advance(1500);
      let jobs = 0; let swallow = 0;
      for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
        if ([0, 1, 2, 3].some((k) => w.jobs[c * 4 + k] !== 4)) jobs++;
        if ([1, 15, 0, 0].some((v, k) => w.swallow[c * 4 + k] !== v)) swallow++;
      }
      return { jobs, swallow };
    };
    const still = run({ swallowMut: 0 });
    expect(still.jobs).toBeGreaterThan(20);
    expect(still.swallow).toBe(0);
    expect(run({ swallowMut: 0.5 }).swallow).toBeGreaterThan(20);
    expect(run({ jobMut: 0, swallowMut: 0.5 })).toEqual({ jobs: 0, swallow: 0 });
    // Absent, it is `jobMut`.
    const digest = (over: Record<string, unknown>) => { const w = foundSoftRoam({ seed: 2, size: 64, start: 'cells', overrides: { jobMut: 0.2, ...over } }); w.advance(800); return w.digest(); };
    expect(digest({ swallowMut: undefined })).toBe(digest({ swallowMut: 0.2 }));
  });
  it('a bigger arena gets the same food per step and area', () => {
    const rate = (size: number) => { const c = softRoamConfig({ seed: 1, size, start: 'cells' }); return c.patchFood / c.patchEvery / (size * size); };
    for (const size of [64, 256, 512]) expect(rate(size) / rate(128)).toBeCloseTo(1, 2);
  });
  it('the same seed gives the same digest, whatever slots the cells sit in', () => {
    const over = { gulpRate: 0.05, digestRate: 0.01, room: 3 };
    const run = (order?: number[]) => {
      const { w, plan } = bare({ ...BUSY, ...STEADY, ...over, startPatches: 5, patchEvery: 40 });
      if (order) w._testSlotOrder(order);
      for (let i = 0; i < 40; i++) w.found((i % 8) * 4 * SOFT_U, Math.floor(i / 8) * 6 * SOFT_U, GENES, 10, undefined, plan);
      w.advance(1200);
      expect(w.swallowedN).toBeGreaterThan(3);
      return w.digest();
    };
    const a = run();
    expect(run()).toBe(a);
    expect(run(Array.from({ length: 700 }, (_, i) => 700 - i))).toBe(a);
  });
  it('a guest divides, is shared out at division, and is freed at death', () => {
    const { w, plan } = bare({ room: 4 });
    const h = w.found(5000, 5000, GENES, 10, 60, plan);
    const g = w.foundInside(h, GENES, 10, 130, plan);
    const line = w.cid[g];
    w.stepOnce(); w.checkInvariants();
    expect(w.guestN[h]).toBe(2);
    expect(w.innerBirths).toBe(1);
    const kids = () => [...Array(w.cap).keys()].filter((c) => w.alive[c] && w.inHost[c] >= 0);
    expect(kids().every((c) => w.line[c] === line)).toBe(true);
    // Feed the host by hand, out of the reservoir, until it divides.
    w.store[h] += 80; w.reservoir -= 80;
    w.stepOnce(); w.checkInvariants();
    expect(w.census().bodies).toBe(2);
    expect(kids().every((c) => w.passed[c] === 1)).toBe(true);
    // Many divisions: guests go to both sides.
    let both = 0;
    for (let s = 1; s <= 30; s++) {
      const t = bare({ room: 4, seed: s });
      const a = t.w.found(5000, 5000, GENES, 10, 200, t.plan);
      for (let i = 0; i < 4; i++) t.w.foundInside(a, GENES, 10, 40, t.plan);
      t.w.stepOnce(); t.w.checkInvariants();
      if (t.w.guestN[a] > 0 && t.w.guestN[a] < 4) both++;
    }
    expect(both).toBeGreaterThan(15);
    // Starve the host: its guests are outside, alive, where it stood.
    const host = kids().map((c) => w.inHost[c])[0];
    const held = kids().filter((c) => w.inHost[c] === host);
    w.reservoir += w.store[host]; w.store[host] = 0;
    w.stepOnce(); w.checkInvariants();
    expect(w.alive[host]).toBe(0);
    for (const c of held) { expect(w.alive[c]).toBe(1); expect(w.inHost[c]).toBe(-1); expect(w.line[c]).toBe(0); }
    expect(w.freedN).toBe(held.length);
  });
  it('with kinApart, the guests of one line go to the two sides by turns, whatever their jobs', () => {
    for (let s = 1; s <= 20; s++) {
      const { w, plan } = bare({ room: 8, kinApart: true, seed: s });
      const h = w.found(5000, 5000, GENES, 10, 60, plan);
      const lines = [0, 1].map(() => w.foundInside(h, GENES, 10, 130, plan)).map((g) => w.cid[g]);
      w.stepOnce(); w.checkInvariants(); // each guest divides: two of each line
      expect(w.guestN[h]).toBe(4);
      w.store[h] += 80; w.reservoir -= 80;
      w.stepOnce(); w.checkInvariants();
      const where = lines.map((l) => [...Array(w.cap).keys()].filter((c) => w.alive[c] && w.inHost[c] >= 0 && w.line[c] === l).map((c) => w.inHost[c]));
      for (const hosts of where) expect(new Set(hosts).size).toBe(2);
    }
  });
  it('a full host makes its guests wait, and a guest is digested to death at the founders\' setting', () => {
    const { w, plan } = bare({ room: 1 });
    const h = w.found(5000, 5000, GENES, 10, 60, plan);
    w.foundInside(h, GENES, 10, 200, plan);
    w.advance(20);
    expect(w.guestN[h]).toBe(1);
    const d = bare({ room: 1, digestRate: 0.125 });
    const h2 = d.w.found(5000, 5000, GENES, 10, 60, d.plan);
    d.w.foundInside(h2, GENES, 10, 60, d.plan);
    d.w.advance(60); d.w.checkInvariants();
    expect(d.w.innerDeaths).toBe(1);
    expect(d.w.digested).toBeGreaterThan(40);
  });
  it('interference: half the points give half the yield at 0 and a quarter at 1', () => {
    const fed = (jobMix: number, feed: number) => {
      const { w, plan } = bare({ jobMix, jobFeed: 4 });
      const c = w.found(5000, 5000, [0, 0, 0, 0, 0], 10, 30, plan);
      w.setCell(c, [feed, 0, 16 - feed, 0], [0, 15, 0, 0]);
      w.food[4 * 32 + 4] += 1000; w.reservoir -= 1000;
      w.advance(10);
      return w.fedIncome;
    };
    expect(fed(0, 16)).toBe(40);
    expect(fed(0, 8)).toBe(20);
    expect(fed(1, 8)).toBe(10);
  });
  it('digestYield: of what is digested that share reaches the host, the rest the reservoir, and nothing is lost', () => {
    const got = (digestYield: number) => {
      const { w, plan } = bare({ digestRate: 0.125, digestYield, leakSide: 0, leakCell: 0, jobLight: 0, room: 4, life: undefined });
      for (let i = 0; i < 25; i++) {
        const h = w.found((i % 5) * 6 * SOFT_U, Math.floor(i / 5) * 6 * SOFT_U, GENES, 10, 20, plan);
        w.foundInside(h, GENES, 10, 60, plan);
      }
      const before = w.reservoir;
      for (let i = 0; i < 20; i++) { w.stepOnce(); w.checkInvariants(); }
      return { digested: w.digested, lost: w.reservoir - before };
    };
    const all = got(1);
    const some = got(0.3);
    expect(all.digested).toBeGreaterThan(400);
    // Whatever else reaches the reservoir (moving, deaths) does so in both.
    expect((some.lost - all.lost) / some.digested).toBeGreaterThan(0.6);
    expect((some.lost - all.lost) / some.digested).toBeLessThan(0.8);
  });
  it('jobSwitch: a daughter has her mother\'s points with two jobs changed over, and none without it', () => {
    const daughters = (jobSwitch: number, jobMut = 1 / 65536) => {
      const out: number[][] = [];
      for (let seed = 1; seed <= 20; seed++) {
        const { w, plan } = bare({ jobSwitch, jobMut, seed });
        w.setCell(w.found(5000, 5000, GENES, 10, 200, plan), [9, 4, 2, 1], [1, 15, 0, 0]);
        w.stepOnce(); w.checkInvariants();
        for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.parCid[c] > 0) out.push([...w.jobs.subarray(c * 4, c * 4 + 4)]);
      }
      return out;
    };
    const same = daughters(0);
    expect(same.length).toBeGreaterThan(10);
    for (const j of same) expect(j).toEqual([9, 4, 2, 1]);
    // `jobMut` 0 stops every change of jobs, this one too (the side dish of the score relies on it).
    for (const j of daughters(1, 0)) expect(j).toEqual([9, 4, 2, 1]);
    const changed = daughters(1);
    expect(changed.length).toBe(same.length);
    for (const j of changed) {
      expect([...j].sort((a, b) => b - a)).toEqual([9, 4, 2, 1]);
      expect(j.filter((v, k) => v !== [9, 4, 2, 1][k]).length).toBe(2);
    }
  });
  it('lightFull: light falls in proportion when the reservoir holds less than that', () => {
    const income = (times: number) => {
      const probe = bare().w.reservoir;
      const { w, plan } = bare({ jobLight: 8, lightCap: 64, lightFull: Math.max(1, Math.round(probe * times)) });
      for (let i = 0; i < 25; i++) w.setCell(w.found((i % 5) * 6 * SOFT_U, Math.floor(i / 5) * 6 * SOFT_U, GENES, 10, 30, plan), [0, 16, 0, 0], [0, 0, 0, 0]);
      for (let i = 0; i < 10; i++) w.stepOnce();
      return w.lightIncome;
    };
    const full = income(0);
    expect(full).toBeGreaterThan(200);
    expect(income(4) / full).toBeGreaterThan(0.2);
    expect(income(4) / full).toBeLessThan(0.3);
  });
  it('a key needs jobs, and jobs refuses kinds', () => {
    expect(() => new SoftRoamWorld({ ...softRoamConfig({ seed: 1, start: 'grown-specks' }), room: 2 })).toThrow('room needs jobs');
    expect(() => new SoftRoamWorld({ ...softRoamConfig({ seed: 1, start: 'cells' }), kinds: true })).toThrow('jobs does not go with');
  });
  it('the picture shows inner cells, a click finds them, and the family runs back to a founder', () => {
    const { w, plan } = bare({ room: 4 });
    const h = w.found(5 * SOFT_U, 5 * SOFT_U, GENES, 10, 60, plan);
    w.setCell(h, [16, 0, 0, 0], [0, 0, 0, 0]);
    const g = w.foundInside(h, GENES, 10, 60, plan);
    w.setCell(g, [0, 16, 0, 0], [0, 0, 0, 0]);
    const px = new Uint8ClampedArray((10 * 24) ** 2 * 4);
    paintCells(w, 24, 1, px, 0, 0, 10);
    const mid = (120 * 240 + 120) * 4;
    expect([...px.slice(mid, mid + 3)]).toEqual(jobColour([0, 16, 0, 0]).map(Math.round));
    expect(cellAt(w, 5, 5)).toBe(g);
    const s = new SoftRoamSession({ seed: 1, size: 64, start: 'cells', overrides: { gulpRate: 0.06, digestRate: 0, room: 4 } }, 2);
    s.advance(1500, 60_000);
    const inner = [...Array(s.world.cap).keys()].filter((c) => s.world.alive[c] && s.world.inHost[c] >= 0);
    expect(inner.length).toBeGreaterThan(0);
    const p = s.pick({ cid: s.world.cid[inner[0]] })!;
    expect(p.inside).toBe(s.world.cid[s.world.inHost[inner[0]]]);
    expect(p.descent.at(-1)!.words).toContain('a founder');
    // Every living cell's record is kept; dead ends are dropped.
    const f = new CellFamilies(w);
    expect(describeCell(w, f, 999)).toBeNull();
    expect(s.families!.size).toBeLessThan(s.world.nextCid);
  });
});
