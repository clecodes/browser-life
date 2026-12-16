import { describe, expect, it } from 'vitest';
import { bandTable, bodiesOf, inlet, JAR_TILE, planOf, pourOutlet, tapBodies } from '../src/jars/pipe.ts';
import { ARRIVAL_FAMILY, foundJar, OUTLET_AMOUNT } from '../src/jars/setup.ts';

describe('jars: a pipe between two sealed jars', () => {
  it('takes whole bodies and founds their heredity, with both jars conserved and still steppable', () => {
    const a = foundJar('rich', 3);
    const b = foundJar('lean', 4);
    a.advance(300);
    b.advance(300);
    const before = a.snapshot();
    const cellsBefore = a.census().cells;
    const out = tapBodies(a, { yLo: 0, yHi: 32 * JAR_TILE, max: 3, minCells: 2 });
    expect(out.length).toBe(3);
    // Every cell of each taken body is gone, and nothing else is.
    const taken = out.reduce((n, p) => n + p.cells, 0);
    expect(a.census().cells).toBe(cellsBefore - taken);
    expect(a.residual()).toBe(0);
    // Their stores went to the reservoir.
    expect(a.reservoir - before.reservoir).toBe(out.reduce((n, p) => n + p.matter, 0));
    // No body was cut: what is left is whole bodies of the state before.
    const sizes = (snap: typeof before): number[] => bodiesOf(snap).map((s) => s.length).sort((x, y) => x - y);
    const left = sizes(a.snapshot());
    const all = sizes(before);
    for (const p of out) all.splice(all.indexOf(p.cells), 1);
    expect(left).toEqual(all);

    const bCells = b.census().cells;
    const slots = out.map((p, k) => inlet(b, p, { familyOffset: ARRIVAL_FAMILY, salt: k }));
    expect(slots.every((s) => s >= 0)).toBe(true);
    expect(b.census().cells).toBe(bCells + out.length);
    expect(b.residual()).toBe(0);
    for (const [k, s] of slots.entries()) {
      expect(b.cells.fam[s]).toBe(out[k].family + ARRIVAL_FAMILY);
      expect(b.cells.gLift[s]).toBe(out[k].lift);
      expect(b.cells.gChase[s]).toBe(out[k].chase);
      expect(b.cells.gDrive[s]).toBe(out[k].drive);
      expect(b.cells.gTurn[s]).toBe(out[k].turn);
      expect(planOf(b.snapshot(), s)).toEqual(out[k].plan);
    }
    // Both jars load their own edited state and keep stepping with nothing lost.
    a.restore(a.snapshot());
    b.restore(b.snapshot());
    a.advance(50);
    b.advance(50);
    expect(a.residual()).toBe(0);
    expect(b.residual()).toBe(0);
    expect(b.census().ccUnconverged).toBe(0);
  });

  it('takes a body whose slot other bodies still name as their cached root', () => {
    const a = foundJar('rich', 3);
    a.advance(300);
    const snap = a.snapshot();
    const bodies = bodiesOf(snap);
    // Every other cell names the first body's cell as its root, as a stale label can.
    const first = bodies[0];
    for (const slots of bodies.slice(1, 4)) for (const s of slots) snap.cells.root[s] = first[0];
    a.restore(snap);
    const meanY = Math.floor(first.reduce((n, s) => n + snap.cells.y[s], 0) / first.length);
    // Take every body at exactly that mean height: the first body is one of them, the relabelled ones need not be.
    tapBodies(a, { yLo: meanY, yHi: meanY + 1, max: bodies.length });
    expect(a.cells.alive[first[0]]).toBe(0);
    expect(a.residual()).toBe(0);
    a.advance(5);
    expect(a.residual()).toBe(0);
  });

  it('takes bodies resting at the very top when the band reaches the top', () => {
    const a = foundJar('rich', 3);
    a.advance(100);
    const top = a.dims.spanY;
    const n = a.census().bodies;
    expect(tapBodies(a, { yLo: 0, yHi: top, max: n + 1 }).length).toBe(n);
    expect(a.census().cells).toBe(0);
    expect(a.residual()).toBe(0);
  });

  it('is a fixed function of the state', () => {
    const run = (): string => {
      const a = foundJar('rich', 5);
      a.advance(200);
      tapBodies(a, { yLo: 0, yHi: 32 * JAR_TILE, max: 4 });
      a.advance(20);
      return a.digest();
    };
    expect(run()).toBe(run());
  });

  it('takes nothing from an empty band and counts every cell once in the depth table', () => {
    const a = foundJar('rich', 3);
    a.advance(100);
    const digest = a.digest();
    expect(tapBodies(a, { yLo: 0, yHi: 0, max: 5 })).toEqual([]);
    expect(a.digest()).toBe(digest);
    const rows = bandTable(a.snapshot(), 4);
    expect(rows.reduce((n, r) => n + r.cells, 0)).toBe(a.census().cells);
    expect(rows.reduce((n, r) => n + r.bodies, 0)).toBe(a.census().bodies);
  });

  it('pours an outlet from the jar\'s own reservoir, and an empty jar only comes alive through a pipe', () => {
    const c = foundJar('empty', 5);
    expect(c.census().cells).toBe(0);
    expect(c.census().waterFood).toBe(0);
    const before = c.reservoir;
    expect(pourOutlet(c, 64 * JAR_TILE, 24 * JAR_TILE, OUTLET_AMOUNT)).toBe(true);
    expect(c.reservoir).toBe(before - OUTLET_AMOUNT);
    expect(c.census().waterFood).toBe(OUTLET_AMOUNT);
    expect(c.residual()).toBe(0);
    // More than the reservoir holds: refused, nothing changes.
    const digest = c.digest();
    expect(pourOutlet(c, 0, 0, c.reservoir + 1)).toBe(false);
    expect(c.digest()).toBe(digest);
    c.advance(200);
    expect(c.census().cells).toBe(0);
    const a = foundJar('rich', 3);
    a.advance(200);
    const [p] = tapBodies(a, { yLo: 0, yHi: 32 * JAR_TILE, max: 1 });
    expect(inlet(c, p, { familyOffset: ARRIVAL_FAMILY })).toBeGreaterThanOrEqual(0);
    c.restore(c.snapshot());
    c.advance(50);
    expect(c.census().cells).toBeGreaterThan(0);
    expect(c.residual()).toBe(0);
  });
});
