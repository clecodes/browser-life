import { describe, expect, it } from 'vitest';
import { CH_DRIFT, CH_GRIP, KIND_MOTOR, OPS, PartsWorld, defaultPartsConfig, hash4, mutateProgram, programFrom, programText, type PartsConfig } from '../src/parts/kernel.ts';
import { HeredityTally, buildSplit, drawShape, hasPocket, livingOf, readout } from '../src/parts/measure.ts';

/** A quiet world: no food arrives, nothing wears out, no births, and a seed holds enough to build its whole body. */
const quiet = (over: Partial<PartsConfig> = {}): PartsConfig => ({ ...defaultPartsConfig(3), size: 32, matter: 20000, emitMax: 0, life: 1 << 30, noBirth: true, birthStore: 400, leakCell: 0, leakSide: 0, motorCost: 0, driftLife: 1 << 30, groundLoss: 0, ...over });
const grown = (w: PartsWorld, steps = 60) => { for (let i = 0; i < steps; i++) w.stepOnce(); };

describe('parts kernel', () => {
  it('keeps matter exact and repeats from a seed', () => {
    const make = (seed: number) => {
      const w = new PartsWorld({ ...defaultPartsConfig(seed), size: 48, matter: 48 * 48 * 6 });
      for (let i = 0; i < 40; i++) w.found(hash4(seed, i, 1, 90) % 48, hash4(seed, i, 2, 90) % 48, programFrom('M'));
      return w;
    };
    const a = make(5), b = make(5), c = make(6);
    for (let s = 0; s < 3000; s++) {
      a.stepOnce(); b.stepOnce(); c.stepOnce();
      if (s % 250 === 0) expect(a.census().residual, `step ${s}`).toBe(0);
    }
    expect(a.census().residual).toBe(0);
    expect(a.census().births).toBeGreaterThan(50);
    expect(a.digest()).toBe(b.digest());
    expect(a.digest()).not.toBe(c.digest());
  });

  it('grows the body its program draws', () => {
    const cases: [string, string[]][] = [
      ['P>P>P<P<P', ['##', '##', '##']],
      ['(>P>P)(<P<P)P', ['#.#', '###', '.#.'].map((r) => r)],
      ['PPPPM', ['#####m']],
    ];
    for (const [program] of cases) {
      const w = new PartsWorld(quiet());
      const b = w.found(10, 10, programFrom(program))!;
      grown(w);
      expect(b.adultShape, program).not.toBeNull();
      expect(b.cells.length).toBe([...program].filter((ch) => 'PMN'.includes(ch)).length + 1);
      expect(w.census().residual).toBe(0);
    }
    const w = new PartsWorld(quiet());
    const cup = w.found(10, 10, programFrom('(>P>P)(<P<P)P'))!;
    grown(w);
    // The current runs left to right: the cup's pocket is on its left, its extra cell on its right.
    expect(drawShape(w.shapeOf(cup))).toEqual(['##.', '.##', '##.']);
    expect(hasPocket(w, cup)).toBe(true);
    const line = w.found(20, 20, programFrom('PPPPM'))!;
    grown(w);
    expect(hasPocket(w, line)).toBe(false);
    expect(line.kinds.at(-1)).toBe(KIND_MOTOR);
  });

  it('a copy error can change, add, drop or repeat instructions, within the length limit', () => {
    const p = programFrom('P>M<');
    const lengths = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const q = mutateProgram(p, 6, (k) => hash4(1, i, k, 7));
      expect(q.length).toBeLessThanOrEqual(6);
      expect(q.length).toBeGreaterThan(0);
      for (const op of q) expect(op).toBeLessThan(OPS);
      lengths.add(q.length);
    }
    expect([...lengths].sort()).toEqual([3, 4, 5, 6]);
    expect(programText(programFrom('PMN><().'))).toBe('PMN><().');
    expect(() => programFrom('x')).toThrow();
  });

  it('with copy errors off, a program is handed down unchanged and daughters grow like their mothers', () => {
    const w = new PartsWorld({ ...defaultPartsConfig(8), mut: 0 });
    const tally = new HeredityTally();
    tally.attach(w);
    for (let i = 0; i < 60; i++) w.found(hash4(8, i, 1, 90) % 64, hash4(8, i, 2, 90) % 64, programFrom('<M>PP'));
    for (let s = 0; s < 6000; s++) w.stepOnce();
    expect(w.bodies.length).toBeGreaterThan(20);
    for (const b of w.bodies) expect(programText(b.program)).toBe('<M>PP');
    // Two generations at least: someone alive has a mother who was not a founder.
    expect(w.bodies.some((b) => b.parent > 60)).toBe(true);
    const all = tally.exactSame + tally.exactDiffer;
    expect(all).toBeGreaterThan(100);
    // Not all: a daughter that starves or is blocked while growing ends with a different outline.
    expect(tally.exactSame / all).toBeGreaterThan(0.6);
    expect(tally.mutantSame + tally.mutantDiffer).toBe(0);
  });
});

describe('parts feeding comes from where the cells are', () => {
  it('a cup keeps a drift packet and eats all of it; a single cell gets one sip', () => {
    const w = new PartsWorld(quiet());
    const cup = w.found(16, 16, programFrom('(>P>P)(<P<P)P'))!;
    const dot = w.found(16, 6, new Uint8Array(0))!;
    grown(w);
    const before = [cup.intake[CH_DRIFT], dot.intake[CH_DRIFT]];
    w.drift[w.tile(8, 16)] = 10; w.reservoir -= 10;
    w.drift[w.tile(8, 6)] = 10; w.reservoir -= 10;
    grown(w, 80);
    expect(cup.intake[CH_DRIFT] - before[0]!).toBe(10);
    expect(dot.intake[CH_DRIFT] - before[1]!).toBe(w.cfg.sip);
    expect(w.census().residual).toBe(0);
  });

  it('a notch one tile wide grips what sits in it, and a flat side does not', () => {
    const build = (noGrip: boolean) => {
      const w = new PartsWorld(quiet({ noGrip }));
      const cup = w.found(16, 16, programFrom('(>P>P)(<P<P)P'))!;
      const flat = w.found(16, 6, programFrom('(>PP)(<PP)P'))!;
      grown(w);
      const inNotch = w.found(15, 16, new Uint8Array(0))!;
      const atWall = w.found(15, 6, new Uint8Array(0))!;
      grown(w, 20);
      return { w, cup, flat, inNotch, atWall };
    };
    const a = build(false);
    expect(a.cup.intake[CH_GRIP]).toBeGreaterThan(0);
    expect(a.inNotch.store).toBeLessThan(a.atWall.store);
    expect(a.flat.intake[CH_GRIP]).toBe(0);
    expect(a.w.census().residual).toBe(0);
    expect(build(true).cup.intake[CH_GRIP]).toBe(0);
  });

  it('a motor pulls the body the way it was laid, more slowly the wider the body', () => {
    const w = new PartsWorld(quiet({ size: 128 }));
    const narrow = w.found(4, 8, programFrom('PPPPM'))!;
    const wide = w.found(4, 20, programFrom('(>PP)(<PP)M'))!;
    grown(w, 20);
    const x0 = [narrow.cells[0]! % 128, wide.cells[0]! % 128];
    grown(w, 60);
    const moved = [(narrow.cells[0]! % 128) - x0[0]!, (wide.cells[0]! % 128) - x0[1]!];
    expect(moved[0]).toBeGreaterThan(moved[1]!);
    expect(moved[1]).toBeGreaterThan(0);
  });
});

describe('parts follow-up rules (off by default)', () => {
  const live = (over: Partial<PartsConfig>, founder: string) => {
    const w = new PartsWorld({ ...defaultPartsConfig(7), size: 48, matter: 48 * 48 * 6, driftShare: 256, ...over });
    for (let i = 0; i < 40; i++) w.found(hash4(7, i, 1, 90) % 48, hash4(7, i, 2, 90) % 48, programFrom(founder));
    let drift = 0;
    w.onDeath = (b) => { drift += b.intake[CH_DRIFT]; };
    for (let s = 0; s < 2000; s++) w.stepOnce();
    for (const b of w.bodies) drift += b.intake[CH_DRIFT];
    return { w, drift };
  };

  it('keep matter exact, and a body that keeps moving eats far less drift than without them', () => {
    const off = live({}, 'M'), on = live({ noSweep: true, still: 12 }, 'M');
    expect(off.w.census().residual).toBe(0);
    expect(on.w.census().residual).toBe(0);
    expect(off.drift).toBeGreaterThan(0);
    expect(on.drift).toBeLessThan(off.drift / 2);
  });

  it('leave a body with no motor able to sip', () => {
    const on = live({ noSweep: true, still: 12 }, '<PPPP');
    expect(on.w.census().residual).toBe(0);
    expect(on.drift).toBeGreaterThan(1000);
  });
});

describe('parts readouts', () => {
  it('names a way of living only once a body has eaten enough, by its main channel', () => {
    const w = new PartsWorld(quiet());
    const b = w.found(5, 5, new Uint8Array(0))!;
    expect(livingOf(b)).toBeNull();
    b.intake = [10, 80, 10];
    expect(livingOf(b)).toBe('drift');
    b.intake = [40, 40, 20];
    expect(livingOf(b)).toBe('mixed');
    grown(w, 2);
    const r = readout(w);
    expect(r.adults).toBe(1);
    expect(r.shapes[0]!.rows).toEqual(['#']);
    expect(r.across).toBe(1);
  });

  it('splits grown bodies by build and tells two programs from one program seen twice', () => {
    const w = new PartsWorld(quiet());
    const wall = w.found(5, 5, programFrom('P'))!, mover = w.found(20, 20, programFrom('M'))!, young = w.found(40, 40, programFrom('PPPPPPPP'))!;
    grown(w, 6);
    expect(wall.adultShape).not.toBeNull();
    expect(mover.adultShape).not.toBeNull();
    expect(young.adultShape).toBeNull();
    wall.intake = [1, 9, 0];
    mover.intake = [8, 2, 0];
    const s = buildSplit(w);
    expect(s.grown).toBe(2);
    expect(s.sessile).toEqual({ n: 1, ground: 1, drift: 9, grip: 0 });
    expect(s.motor).toEqual({ n: 1, ground: 8, drift: 2, grip: 0 });
    expect(s.sessileWithMotorOp).toBe(0);
    expect(s.programs.map((p) => [p.program, p.motorOp, p.withMotor])).toEqual([['M', true, 1], ['P', false, 0]]);
  });
});
