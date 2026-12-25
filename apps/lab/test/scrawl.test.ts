import { describe, expect, it } from 'vitest';
import { defaultScrawlConfig, ScrawlWorld, tapeFrom, tapeText } from '../src/scrawl/kernel.ts';

const straight = () => new Int8Array(96);
/** A world with no pens in it, and no forking unless asked for. */
const empty = (over = {}) => new ScrawlWorld({ seed: 7, pens: 0, forkAbove: 60_001, ...over });
const run = (w: ScrawlWorld, steps: number) => { for (let t = 0; t < steps; t++) w.stepOnce(); return w; };

describe('scrawl: ink', () => {
  it('is neither made nor lost, counted square by square at every step, on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      // Bent founders too, so that pens swerve, stop, fork, run off the bottom and are carried away.
      const w = new ScrawlWorld({ seed, founderTurns: seed === 3 ? 6 : 0 });
      expect(w.census().residual).toBe(0);
      for (let t = 0; t < 2000; t++) {
        w.stepOnce();
        const c = w.census();
        if (c.residual !== 0) throw new Error(`seed ${seed} step ${w.step}: residual ${c.residual}`);
      }
      const c = w.census();
      expect(c.onSheet).toBeGreaterThan(0);
      expect(c.swerves).toBeGreaterThan(0);
      expect(c.stops).toBeGreaterThan(0);
      expect(c.forks).toBeGreaterThan(0);
      expect(c.onSheet + c.bottle).toBe(defaultScrawlConfig().ink);
    }
  });

  it('all comes back to the bottle once the drawing has left the sheet', () => {
    const w = empty();
    w.addPen(10, 10, 2, straight()); // sideways: it is carried off with its row
    run(w, 600);
    expect(w.pens.length).toBe(0);
    expect(w.census().onSheet).toBe(0);
    expect(w.bottle).toBe(w.cfg.ink);
    expect(w.tally.moves).toBeGreaterThan(0);
  });

  it('is never put on an inked square', () => {
    const w = empty();
    w.addPen(10, 10, 0, straight());
    expect(() => w.addPen(10, 10, 0, straight())).toThrow(/already inked/);
  });

  it('a pen waits when the bottle is empty and goes on when a row gives ink back', () => {
    const w = empty({ ink: 30, forkAbove: 31 });
    w.addPen(10, 0, 1, straight()); // up and across, from the bottom row
    run(w, 40);
    expect(w.tally.dry).toBeGreaterThan(0);
    expect(w.census().residual).toBe(0);
    expect(w.bottle).toBeGreaterThanOrEqual(0);
    const moved = w.tally.moves;
    run(w, 40); // rows leaving give ink back, one square each
    expect(w.tally.moves).toBeGreaterThan(moved);
    expect(w.census().residual).toBe(0);
  });
});

describe('scrawl: guards the review asked for', () => {
  it('with the bottle empty a pen does nothing at all, not even leave', () => {
    const w = empty({ ink: 1, forkAbove: 2 });
    w.addPen(10, 0, 4, straight()); // on the bottom row, facing off the sheet, having used the only ink
    w.stepOnce();
    expect(w.pens.length).toBe(1);
    expect(w.tally.left).toBe(0);
    expect(w.tally.dry).toBe(1);
    expect(w.census().residual).toBe(0);
  });

  it('a row handed to a watcher is a copy: scribbling on it makes no ink', () => {
    const w = new ScrawlWorld({ seed: 2 });
    let seen = 0;
    w.onRow = (_y, row) => { seen++; row.fill(1); };
    run(w, 400);
    expect(seen).toBe(100);
    expect(w.census().residual).toBe(0);
    const plain = run(new ScrawlWorld({ seed: 2 }), 400);
    expect(w.digest()).toBe(plain.digest());
    const copy = w.rowAt(w.base + 5);
    copy.fill(1);
    expect(w.census().residual).toBe(0);
  });

  it('restore refuses a snapshot whose ink does not add up, and a forged tally cannot hide it', () => {
    const w = run(new ScrawlWorld({ seed: 2 }), 300);
    const good = () => JSON.parse(JSON.stringify(w.snapshot()));
    expect(ScrawlWorld.restore(good()).digest()).toBe(w.digest());
    const short = good(); short.bottle -= 1; short.tally.residual = 0;
    expect(() => ScrawlWorld.restore(short)).toThrow(/does not add up/);
    const hex = good(); hex.sheet = 'z' + hex.sheet.slice(1);
    expect(() => ScrawlWorld.restore(hex)).toThrow(/bad sheet/);
    const blot = good(); blot.sheet = (blot.sheet[0] === '0' ? '8' : '0') + blot.sheet.slice(1);
    expect(() => ScrawlWorld.restore(blot)).toThrow();
    const twice = good(); twice.pens.push(twice.pens[0]);
    expect(() => ScrawlWorld.restore(twice)).toThrow(/bad pen/);
    const extra = good(); extra.tally.residual = 5;
    expect(ScrawlWorld.restore(extra).census().residual).toBe(0);
  });

  it('refuses a turn that is not a turn, and numbers too big to fingerprint', () => {
    const w = empty();
    const bad = straight(); bad[3] = 2;
    expect(() => w.addPen(5, 5, 0, bad)).toThrow(/not a turn/);
    expect(() => new ScrawlWorld({ scrollEvery: 4294967297 })).toThrow();
    expect(new ScrawlWorld({ seed: 1, scrollEvery: 1 }).digest()).not.toBe(new ScrawlWorld({ seed: 1, scrollEvery: 2 }).digest());
  });

  it('a hand-made stretch can be planted only before the first step', () => {
    const w = new ScrawlWorld({ seed: 2 });
    const tape = tapeFrom('+' + '0'.repeat(47) + '-' + '0'.repeat(47));
    w.replant(w.pens[0].id, tape, 1);
    expect(tapeText(w.pens[0].tape)).toBe(tapeText(tape));
    expect(w.pens[0].mark).toBe(1);
    w.stepOnce();
    expect(() => w.replant(w.pens[0].id, tape, 1)).toThrow(/before the first step/);
  });
});

describe('scrawl: same seed, same history', () => {
  it('gives the same digest for the same seed and another for another', () => {
    const a = run(new ScrawlWorld({ seed: 4 }), 1500), b = run(new ScrawlWorld({ seed: 4 }), 1500), c = run(new ScrawlWorld({ seed: 5 }), 1500);
    expect(a.digest()).toBe(b.digest());
    expect(a.digest()).not.toBe(c.digest());
  });

  it('snapshot, restore and run equals run, through JSON', () => {
    for (const over of [{}, { founderTurns: 5 }, { remember: false }]) {
      const a = run(new ScrawlWorld({ seed: 9, ...over }), 700);
      const b = ScrawlWorld.restore(JSON.parse(JSON.stringify(a.snapshot())));
      expect(b.digest()).toBe(a.digest());
      run(a, 900); run(b, 900);
      expect(b.digest()).toBe(a.digest());
      expect(b.census()).toEqual(a.census());
    }
  });

  it('the grain of the paper is fair and fixed', () => {
    const w = empty();
    let ones = 0;
    for (let x = 0; x < 100; x++) for (let y = 0; y < 100; y++) if (w.grain(x, y, 1)) ones++;
    expect(ones).toBeGreaterThan(4700);
    expect(ones).toBeLessThan(5300);
    expect(w.grain(3, 4, 1)).toBe(empty().grain(3, 4, 1));
  });
});

describe('scrawl: the control', () => {
  it('is one setting, and the default run does not change when it is spelled out', () => {
    expect(defaultScrawlConfig().remember).toBe(true);
    expect(run(new ScrawlWorld({ seed: 3 }), 1200).digest()).toBe(run(new ScrawlWorld({ seed: 3, remember: true }), 1200).digest());
  });

  it('changes nothing but the storing of a swerve', () => {
    const a = new ScrawlWorld({ seed: 3 }), b = new ScrawlWorld({ seed: 3, remember: false });
    // In step until the first swerve: the same pens in the same places on the same ink, and only a stretch differs.
    while (a.tally.swerves === 0) { a.stepOnce(); b.stepOnce(); }
    expect(b.tally).toEqual(a.tally);
    expect(b.snapshot().sheet).toBe(a.snapshot().sheet);
    expect(b.pens.map((p) => [p.id, p.x, p.y, p.h, p.phase, p.clean])).toEqual(a.pens.map((p) => [p.id, p.x, p.y, p.h, p.phase, p.clean]));
    expect(a.pens.filter((p) => tapeText(p.tape) !== '0'.repeat(96)).length).toBe(a.tally.swerves);
    expect(b.pens.every((p) => tapeText(p.tape) === '0'.repeat(96))).toBe(true);
    // And for ever after no stretch in the control differs from the founder's, though pens go on swerving.
    run(b, 3000);
    expect(b.tally.swerves).toBeGreaterThan(10);
    expect(b.pens.length).toBeGreaterThan(0);
    expect(b.pens.every((p) => tapeText(p.tape) === '0'.repeat(96))).toBe(true);
  });
});

describe('scrawl: one pen', () => {
  it('replays its stretch for ever', () => {
    const tape = straight();
    tape[0] = 1; tape[48] = -1; // a zigzag
    const w = empty();
    const p = w.addPen(50, 0, 7, tape);
    const heads: number[] = [];
    for (let t = 0; t < 192; t++) { w.stepOnce(); heads.push(p.h); }
    expect(heads.slice(0, 48).every((h) => h === 0)).toBe(true);
    expect(heads.slice(48, 96).every((h) => h === 7)).toBe(true);
    expect(heads.slice(96, 144).every((h) => h === 0)).toBe(true);
    expect(tapeText(p.tape)).toBe(tapeText(tape));
  });

  it('waits for paper at the top and is not stopped by it', () => {
    const w = empty();
    const p = w.addPen(100, 200, 0, straight());
    run(w, 6001); // one step after a fresh row arrived: the pen has taken it
    expect(w.pens).toEqual([p]);
    expect(p.y).toBe(w.base + w.cfg.rows - 1);
    expect(w.tally.waits).toBeGreaterThan(0);
    expect(w.tally.swerves).toBe(0);
  });

  it('is stopped at the top when unarrived paper is a wall', () => {
    const w = empty({ edge: 'wall' });
    w.addPen(100, 200, 0, straight());
    run(w, 600);
    expect(w.pens.length).toBe(0);
    expect(w.tally.stops).toBe(1);
  });

  it('that runs off the bottom has left, and one that falls behind is carried off', () => {
    const down = empty();
    down.addPen(10, 5, 4, straight());
    run(down, 10);
    expect(down.tally.left).toBe(1);
    const across = empty();
    across.addPen(10, 5, 2, straight());
    run(across, 40);
    expect(across.tally.carried).toBe(1);
    expect(across.pens.length).toBe(0);
  });

  it('swerves round ink the nearest way and stores the swerve; the control swerves and stores nothing', () => {
    for (const remember of [true, false]) {
      const w = empty({ remember });
      // A wall of ink across row 20, drawn by a pen that is then taken away.
      const wall = w.addPen(0, 20, 2, straight());
      run(w, 60);
      w.clearPens();
      expect(wall.x).toBe(60);
      // A pen coming up at a slant meets it: straight on (up and across) is shut, straight up is shut, across is open.
      const p = w.addPen(10, 15, 1, straight());
      run(w, 4);
      expect([p.x, p.y, p.h]).toEqual([14, 19, 1]);
      w.stepOnce();
      expect([p.x, p.y, p.h]).toEqual([15, 19, 2]);
      expect(w.tally.swerves).toBe(1);
      expect(p.clean).toBe(false);
      expect(p.tape[4]).toBe(remember ? 1 : 0);
      expect(p.tape.filter((t) => t !== 0).length).toBe(remember ? 1 : 0);
    }
  });

  it('stops when no turn is open', () => {
    const w = empty();
    w.addPen(0, 20, 2, straight());
    run(w, 60);
    w.clearPens();
    w.addPen(10, 15, 0, straight()); // straight at the wall: all three ways are ink
    run(w, 10);
    expect(w.pens.length).toBe(0);
    expect(w.tally.stops).toBe(1);
    expect(w.inked(10, 19)).toBe(true);
    expect(w.inked(10, 21)).toBe(false);
  });

  it('may not slip between two inked squares on a slant', () => {
    const w = empty();
    const a = w.addPen(11, 10, 7, straight()); // goes up and to the left: (11,10) then (10,11)
    const b = w.addPen(10, 10, 1, straight()); // wants (11,11), between them
    w.stepOnce();
    expect([a.x, a.y]).toEqual([10, 11]);
    expect(w.pens).toEqual([a]);
    expect(b.gone).toBe(true);
    expect(w.inked(11, 11)).toBe(false);
  });

  it('forks at a right angle after a clean stretch, with the same stretch, and not after a swerve', () => {
    const tape = tapeFrom('+' + '0'.repeat(47) + '-' + '0'.repeat(47));
    const w = empty({ forkAbove: 1 });
    const p = w.addPen(50, 100, 0, tape, 3);
    run(w, 96);
    expect(w.pens.length).toBe(2);
    const child = w.pens[1];
    expect([child.x, child.y]).toEqual([p.x, p.y]);
    expect([(p.h + 2) & 7, (p.h + 6) & 7]).toContain(child.h);
    expect(tapeText(child.tape)).toBe(tapeText(tape));
    expect([child.mark, child.gen, child.phase]).toEqual([3, 1, 0]);
    expect(w.tally.forks).toBe(1);
    expect(w.census().residual).toBe(0);

    // The same pen, made to swerve once in its stretch, does not fork at the end of it.
    const v = empty({ forkAbove: 1 });
    v.addPen(0, 120, 2, straight());
    run(v, 60);
    v.clearPens();
    const q = v.addPen(10, 115, 1, straight());
    run(v, 96 - q.phase);
    expect(v.tally.swerves).toBeGreaterThan(0);
    expect(v.tally.forks).toBe(0);
  });

  it('does not fork while the bottle is below the mark', () => {
    const w = empty({ ink: 1000, forkAbove: 950 });
    w.addPen(50, 100, 0, straight());
    run(w, 96);
    expect(w.tally.forks).toBe(0);
    expect(w.pens.length).toBe(1);
  });
});

describe('scrawl: settings', () => {
  it('refuses numbers that are not whole', () => {
    expect(() => new ScrawlWorld({ forkAbove: 0.5 })).toThrow();
    expect(() => new ScrawlWorld({ pens: -1 })).toThrow();
    expect(() => new ScrawlWorld({ edge: 'soft' as 'wait' })).toThrow();
  });

  it('straight founders are the default, and bent ones are set by the seed', () => {
    expect(new ScrawlWorld({ seed: 2 }).pens.every((p) => p.tape.every((t) => t === 0))).toBe(true);
    const a = new ScrawlWorld({ seed: 2, founderTurns: 4 }), b = new ScrawlWorld({ seed: 2, founderTurns: 4 });
    expect(a.pens.every((p) => p.tape.filter((t) => t !== 0).length === 4)).toBe(true);
    expect(a.digest()).toBe(b.digest());
  });
});
