import { beforeAll, describe, expect, it } from 'vitest';
import { copyPlan, Dice, founder, grow, outline, type Plan } from '../src/grapple/plan.ts';
import { Body, GrappleWorld, ready } from '../src/grapple/world.ts';

const wire = (from: number, to: number, w: number) => ({ from, to, w });
const quiet = { matter: 40_000, rainEvery: 1e9, upkeep: 0, work: 0, hold: 0, mutate: 0 };
/** Crawls by a rhythm of stretch and tiredness, and bites what its mouth touches. */
const biter: Plan = { size: 3, kinds: [
  { kids: [1, -1, -1], wires: [wire(3, 0, 3.4), wire(7, 1, 0.4), wire(8, 1, -1.3), wire(2, 2, 4)] },
  { kids: [2, -1, -1], wires: [wire(3, 0, 3.4), wire(7, 1, 0.4)] },
  { kids: [1, -1, -1], wires: [wire(3, 0, 3.4), wire(7, 1, 0.4), wire(8, 1, -1.3)] }] };
const long: Plan = { size: 7, kinds: [{ kids: [1, -1, -1], wires: [] }, { kids: [1, -1, -1], wires: [] }] };

beforeAll(ready);

describe('grapple', () => {
  it('grows plans that branch, and calls turned and mirrored bodies the same shape', () => {
    const p: Plan = { size: 5, kinds: [{ kids: [1, 1, -1], wires: [] }, { kids: [1, -1, -1], wires: [] }] };
    const s = grow(p);
    expect(s).toHaveLength(5);
    expect(outline(s)).toBe(outline(s.map(({ x, y }) => ({ x: y, y: -x }))));
    expect(outline(s)).toBe(outline(s.map(({ x, y }) => ({ x: -x, y }))));
    const d = new Dice(3); let q = founder();
    for (let i = 0; i < 500; i++) { q = copyPlan(q, 1, d); const n = grow(q).length; expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(16); }
  });

  it('cannot move itself by pulling on itself', () => {
    const w = new GrappleWorld({ ...quiet, gravity: 0, width: 30 }, [{ size: 4, kinds: [{ kids: [1, -1, -1], wires: [wire(0, 0, 3)] }, { kids: [1, 1, -1], wires: [wire(5, 1, 3), wire(9, 0, -4), wire(0, 0, 1)] }] }]);
    const b = w.bodies[0], a = b.soft.centerOfMass(); let most = 0;
    for (let i = 0; i < 900; i++) { w.stepOnce(); most = Math.max(most, ...b.pull.map(Math.abs)); }
    const z = b.soft.centerOfMass();
    expect(most).toBeGreaterThan(30);
    expect(Math.hypot(z.x - a.x, z.y - a.y)).toBeLessThan(1e-2);
    w.free();
  });

  it('crawls on the ground, and not with its muscles cut or without grip on the ground', () => {
    const far = (more: object) => { const w = new GrappleWorld({ ...quiet, width: 60, ...more }, [biter]); const b = w.bodies[0]; for (let i = 0; i < 300; i++) w.stepOnce(); const x = b.middle(); for (let i = 0; i < 900; i++) w.stepOnce(); const d = Math.abs(b.middle() - x); w.free(); return d; };
    expect(far({})).toBeGreaterThan(1);
    expect(far({ cut: true })).toBeLessThan(0.05);
    expect(far({ friction: 0 })).toBeLessThan(0.2);
  });

  it('tears pieces off with its jaw, which fall as food at the wound, and loses no matter', () => {
    const w = new GrappleWorld({ ...quiet, width: 6 }, [long, biter]);
    const prey = w.bodies[0]; let dropped = false;
    for (let i = 0; i < 2000; i++) {
      const had = prey.triangles(), crumbs = w.crumbs.length;
      w.stepOnce();
      expect(w.residual()).toBe(0);
      if (prey.triangles() < had) dropped ||= w.crumbs.length > crumbs;
      // Every triangle a body still has is one its soft body still has.
      for (const b of w.bodies) expect(b.triangles()).toBe(b.soft.numCells());
    }
    expect(prey.lost).toBeGreaterThan(0);
    expect(dropped).toBe(true);
    w.free();
    const off = new GrappleWorld({ ...quiet, width: 6, noGrip: true }, [long, biter]);
    for (let i = 0; i < 2000; i++) off.stepOnce();
    expect(off.bodies[0].lost).toBe(0);
    off.free();
  });

  it('runs the same twice, through births, deaths and tears, and never loses matter', () => {
    const run = () => {
      const w = new GrappleWorld({ seed: 5, width: 24, matter: 30_000 }, [long, biter, founder(), biter, long, founder(), biter]);
      for (let i = 0; i < 4000; i++) { w.stepOnce(); if (i % 50 === 0) expect(w.residual()).toBe(0); }
      const out = [w.digest(), w.births, w.deaths, w.torn]; w.free(); return out;
    };
    const a = run();
    expect(a[1]).toBeGreaterThan(7); expect(a[2]).toBeGreaterThan(0); expect(a[3]).toBeGreaterThan(0);
    expect(run()).toEqual(a);
  });

  it.each([{ work: 0.04 }, { hold: 0.0002 }])('charges for the bite that tears, in the same step: %o', (charge) => {
    const w = new GrappleWorld({ ...quiet, ...charge, width: 6 }, [long, biter]);
    const [prey, b] = w.bodies; let paid = -1;
    for (let i = 0; i < 2000 && paid < 0; i++) {
      const had = prey.lost, before = b.stock - b.debt, ate = w.crumbs.reduce((n, f) => n + f.units, 0);
      w.stepOnce();
      if (prey.lost > had && !ate) paid = before - (b.stock - b.debt) + Math.max(0, (prey.lost - had) * 100 - w.crumbs.reduce((n, f) => n + f.units, 0));
    }
    expect(paid).toBeGreaterThan(0.05);
    w.free();
  });

  it('refuses settings that would make matter', () => {
    expect(() => new GrappleWorld({ heap: 1.5 })).toThrow(/heap/);
    expect(() => new GrappleWorld({ matter: 2 ** 54 })).toThrow(/matter/);
    expect(() => new GrappleWorld({ age: 0 })).toThrow(/age/);
    expect(() => new GrappleWorld({ age: Number.MIN_VALUE })).toThrow(/age/);
    expect(() => new GrappleWorld({ upkeep: NaN })).toThrow(/upkeep/);
    // Settings also come in as JSON, typed by hand.
    expect(() => new GrappleWorld(JSON.parse('{"upkeep":"bad"}'))).toThrow(/upkeep/);
    expect(() => new GrappleWorld(JSON.parse('{"upkep":0}'))).toThrow(/upkep is not a setting/);
    expect(() => new GrappleWorld({ upkep: undefined } as object)).toThrow(/upkep is not a setting/);
  });

  it('stops rather than charge a cost that is not a number', () => {
    const w = new GrappleWorld({ ...quiet, width: 6 }, [long]);
    w.bodies[0].debt = NaN;
    expect(() => w.stepOnce()).toThrow(/owes NaN/);
    w.free();
  });

  it('takes a body laid out another way', () => {
    const b = new Body(long, grow(long).map((s, i) => ({ ...s, x: 0, y: i, heading: 1 })));
    expect(b.squares[3].y).toBe(3);
  });
});
