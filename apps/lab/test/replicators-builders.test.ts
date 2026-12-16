import { describe, expect, it } from 'vitest';
import { fnv } from '../src/replicators/rng.ts';
import def, { FOUNDER_TAPE, PHYSICS, World } from '../src/replicators/builders/model.ts';

/** Digest of everything except the hidden origin tag. */
const physical = (w: World) => fnv(w.hs, fnv(w.bond, fnv(w.sym, fnv(w.kind))));

describe('builders: own rules', () => {
  it('no rule reads the origin tag: swapping the tags leaves the run unchanged', () => {
    const tapes = [FOUNDER_TAPE, [...FOUNDER_TAPE.slice(0, 3), 7, ...FOUNDER_TAPE.slice(4)]];
    const fa = Array.from({ length: 20 }, (_, i) => ({ tape: tapes[i % 2], org: 1 + (i % 2) }));
    const fb = fa.map((f) => ({ ...f, org: 3 - f.org }));
    const a = new World(9, PHYSICS.evolve, fa), b = new World(9, PHYSICS.evolve, fb);
    for (let i = 0; i < 1500; i++) { a.step(); b.step(); }
    expect(physical(a)).toBe(physical(b));
    expect(fnv(a.org)).not.toBe(fnv(b.org));
  });

  it('neutral is exactly neutral: with copying exact, what the tapes say changes nothing but the stamps', () => {
    // Occupancy by class (core / body / tape), bonds and head states; body kinds and tape symbols left out.
    const shape = (w: World) => fnv(w.hs, fnv(w.bond, fnv(Array.from(w.kind, (k) => (k === 1 || k === 5 ? k : k ? 9 : 0)))));
    const grips = [...Array(11).fill(2), 6], gaps = [...Array(11).fill(7), 6];
    const run = (tape: number[]) => {
      const w = new World(4, { ...PHYSICS.neutral, mutate: false }, Array.from({ length: 30 }, () => ({ tape, org: 1 })));
      for (let i = 0; i < 2000; i++) w.step();
      return [shape(w), w.births];
    };
    const [a, b, c] = [run(grips), run(gaps), run(FOUNDER_TAPE)];
    expect(a).toEqual(b); expect(a).toEqual(c);
    expect(a[1]).toBeGreaterThan(0);
  });

  it('neutral is exactly neutral with copy slips on, too: the tapes vary, the physics does not', () => {
    const shape = (w: World) => fnv(w.hs, fnv(w.bond, fnv(Array.from(w.kind, (k) => (k === 1 || k === 5 ? k : k ? 9 : 0)))));
    const run = (tape: number[]) => {
      const w = new World(6, PHYSICS.neutral, Array.from({ length: 30 }, () => ({ tape, org: 1 })));
      for (let i = 0; i < 4000; i++) w.step();
      return { shape: shape(w), births: w.births, tapes: fnv(w.sym) };
    };
    const a = run([...Array(11).fill(2), 6]), b = run([...Array(11).fill(3), 6]);
    expect(a.shape).toBe(b.shape); expect(a.births).toBe(b.births);
    expect(a.tapes).not.toBe(b.tapes);
    expect(a.births).toBeGreaterThan(50);
  });

  it('founders are identical across conditions', () => {
    const ws = (['evolve', 'nomut', 'neutral'] as const).map((c) => def.create(5, c) as World);
    expect(new Set(ws.map(physical)).size).toBe(1);
  });

  it('nomut copies tapes exactly; offspring are born over many steps', () => {
    const w = def.create(2, 'nomut') as World;
    for (let i = 0; i < 2000; i++) w.step();
    expect(w.births).toBeGreaterThan(0);
    for (const c of w.liveCores()) expect(w.tapeOf(c)).toEqual(FOUNDER_TAPE);
  });
});
