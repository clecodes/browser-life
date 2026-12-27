import { describe, expect, it } from 'vitest';
import {
  AX, AY, CELLS, CHOOSER, crestError, crestOf, defaultSuitorConfig, draw, FRAME, grow, liking, MAX_PROGRAM, NONE, OPS, pixels,
  score, SCRAP, SCRAPS, STAND, SUITOR, SuitorWorld, tasteError,
} from '../src/suitor/kernel.ts';

const c = defaultSuitorConfig();
const plain = grow([], c.flesh, c.core);
/** Reproducible programs and tastes for the tests, from the kernel's own hash. */
const program = (n: number, len: number) => Array.from({ length: len }, (_, i) => draw(77, n, i, 40) % OPS);
const taste = (n: number, errors: number) => {
  let t = new Array<number>(SCRAPS * CELLS).fill(0);
  for (let k = 0; k < errors; k++) t = tasteError(t, draw(78, n, k, 41), draw(78, n, k, 42), draw(78, n, k, 43));
  return t;
};
const joined = (rows: Int32Array) => {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < FRAME && y < FRAME && ((rows[y] >> x) & 1) === 1;
  const seen = new Set<number>([AY * FRAME + AX]);
  const todo = [[AX, AY]];
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = (y + dy) * FRAME + x + dx;
      if (on(x + dx, y + dy) && !seen.has(k)) { seen.add(k); todo.push([x + dx, y + dy]); }
    }
  }
  return on(AX, AY) && seen.size === pixels(rows);
};

describe('suitor outlines', () => {
  it('the founder is a plain round body with no crest', () => {
    expect(pixels(plain)).toBe(c.flesh);
    expect(crestOf(plain, plain)).toBe(0);
    expect(joined(plain)).toBe(true);
  });

  it('every outline has exactly the same flesh, in one piece, whatever the program', () => {
    let crested = 0, biggest = 0;
    for (let n = 0; n < 400; n++) {
      const rows = grow(program(n, 1 + (n % MAX_PROGRAM)), c.flesh, c.core);
      expect(pixels(rows)).toBe(c.flesh);
      expect(joined(rows)).toBe(true);
      const crest = crestOf(rows, plain);
      expect(crest).toBeLessThanOrEqual(c.flesh - c.core);
      if (crest) crested++;
      biggest = Math.max(biggest, crest);
    }
    expect(crested).toBeGreaterThan(200); // or this shows nothing
    expect(biggest).toBeGreaterThan(20);
  });

  it('one grow instruction on the founder shows, and a turn alone does not', () => {
    for (let v = 0; v < 4; v++) expect(crestOf(grow([v], c.flesh, c.core), plain)).toBe(v + 1);
    for (let v = 4; v < OPS; v++) expect(Array.from(grow([v], c.flesh, c.core))).toEqual(Array.from(plain));
  });

  it('copy errors keep a program in bounds', () => {
    let p: number[] = [];
    let longest = 0;
    for (let k = 0; k < 3000; k++) {
      p = crestError(p, draw(5, k, 0, 50), draw(5, k, 0, 51), draw(5, k, 0, 52));
      expect(p.length).toBeLessThanOrEqual(MAX_PROGRAM);
      for (const v of p) expect(v >= 0 && v < OPS && Number.isInteger(v)).toBe(true);
      longest = Math.max(longest, p.length);
    }
    expect(longest).toBeGreaterThan(8);
  });
});

describe('suitor taste', () => {
  it('every scrap adds to zero after any number of copy errors', () => {
    let marked = 0;
    for (let n = 0; n < 60; n++) {
      const t = taste(n, 1 + n * 3);
      for (let k = 0; k < SCRAPS; k++) {
        let sum = 0;
        for (let i = 0; i < CELLS; i++) { const v = t[k * CELLS + i]; expect(v === -1 || v === 0 || v === 1).toBe(true); sum += v; if (v) marked++; }
        expect(sum).toBe(0);
      }
    }
    expect(marked).toBeGreaterThan(500);
  });

  it('a blank taste likes nothing, and no taste likes a bare or a full frame', () => {
    const empty = new Int32Array(FRAME), full = new Int32Array(FRAME).fill((1 << FRAME) - 1);
    expect(score(liking(taste(0, 0)), grow(program(3, 20), c.flesh, c.core))).toBe(0);
    for (let n = 1; n < 40; n++) {
      const l = liking(taste(n, 30));
      expect(score(l, empty)).toBe(0);
      expect(score(l, full)).toBe(0);
    }
  });

  it('the fast score equals the scrap slid over the picture cell by cell', () => {
    for (let n = 1; n < 25; n++) {
      const t = taste(n, 25), rows = grow(program(n, 24), c.flesh, c.core);
      let total = 0;
      for (let k = 0; k < SCRAPS; k++) {
        if (!t.slice(k * CELLS, (k + 1) * CELLS).some((v) => v)) continue;
        let best = -Infinity;
        for (let y = 0; y <= FRAME - SCRAP; y++) for (let x = 0; x <= FRAME - SCRAP; x++) {
          let m = 0;
          for (let i = 0; i < SCRAP; i++) for (let j = 0; j < SCRAP; j++) m += t[k * CELLS + i * SCRAP + j] * ((rows[y + i] >> (x + j)) & 1);
          best = Math.max(best, m);
        }
        total += best;
      }
      expect(score(liking(t), rows)).toBe(total);
    }
  });
});

describe('suitor world', () => {
  it('loses and makes no flesh, at every step for 2,000 steps on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      const w = new SuitorWorld({ seed });
      expect(w.census()).toMatchObject({ animals: 160, choosers: 80, suitors: 80, store: 0, residual: 0, misdrawn: 0 });
      for (let t = 0; t < 2000; t++) {
        w.stepOnce();
        const s = w.census();
        if (s.residual !== 0 || s.misdrawn !== 0 || s.flesh + s.store !== c.animals * c.flesh || s.animals * c.flesh + s.store !== w.total) throw new Error(`flesh lost at step ${t}, seed ${seed}`);
        if (s.animals > c.animals) throw new Error('more animals than flesh for them');
      }
      // Or the count was never tested: animals died, were born, and some pairs found the store empty.
      expect(w.deaths).toBeGreaterThan(100);
      expect(w.births).toBeGreaterThan(100);
      expect(w.barren).toBeGreaterThan(0);
      expect(w.pairings).toBe(w.births + w.barren);
      expect(w.animals.some((a) => a.sex === SUITOR && a.crest > 0)).toBe(true);
      expect(w.animals.some((a) => a.sex === CHOOSER && a.taste.some((v) => v))).toBe(true);
      for (const a of w.animals) {
        let sum = 0;
        for (const v of a.taste) sum += v;
        expect(sum).toBe(0);
      }
      // Standing suitors keep clear of each other.
      const standing = w.animals.filter((a) => a.sex === SUITOR && a.mode === STAND);
      expect(standing.length).toBeGreaterThan(40);
      const gap = (d: number) => { d = ((d % c.size) + c.size) % c.size; return d > c.size / 2 ? d - c.size : d; };
      for (const a of standing) for (const b of standing) if (a.id < b.id) expect(gap(a.x - b.x) ** 2 + gap(a.y - b.y) ** 2).toBeGreaterThanOrEqual(c.space ** 2);
    }
  });

  it('the same seed gives the same history, and another seed another', () => {
    const run = (seed: number) => { const w = new SuitorWorld({ seed }); for (let t = 0; t < 1500; t++) w.stepOnce(); return w.digest(); };
    expect(run(4)).toBe(run(4));
    expect(run(4)).not.toBe(run(5));
  });

  it('the founders are the same animals in every world', () => {
    const a = new SuitorWorld({ seed: 1 }), b = new SuitorWorld({ seed: 2 });
    expect(a.animals.map((x) => [x.sex, x.program, x.taste])).toEqual(b.animals.map((x) => [x.sex, x.program, x.taste]));
    expect(a.animals.every((x) => x.program.length === 0 && x.taste.every((v) => v === 0))).toBe(true);
  });

  it('save, restore and run equals run', () => {
    for (const settings of [{ seed: 6 }, { seed: 6, habituation: 2 }, { seed: 6, randomMate: true }]) {
      const w = new SuitorWorld(settings);
      for (let t = 0; t < 900; t++) w.stepOnce();
      const copy = SuitorWorld.restore(JSON.parse(JSON.stringify(w.snapshot())));
      expect(copy.digest()).toBe(w.digest());
      for (let t = 0; t < 900; t++) { w.stepOnce(); copy.stepOnce(); }
      expect(copy.digest()).toBe(w.digest());
      expect(copy.census()).toEqual(w.census());
    }
  });

  it('the control and the repair are settings, and the default run does not change for their being there', () => {
    const run = (settings: object, steps = 1500) => { const w = new SuitorWorld({ seed: 7, ...settings }); for (let t = 0; t < steps; t++) w.stepOnce(); return w; };
    const plainRun = run({});
    expect(c.randomMate).toBe(false);
    expect(c.habituation).toBe(0);
    expect(run({ randomMate: false, habituation: 0 }).digest()).toBe(plainRun.digest());
    expect(run({ memory: 3 }).animals.every((a) => a.memory.length === 0)).toBe(true);
    // The control differs only in the setting and in what follows from the pick.
    const control = run({ randomMate: true });
    expect(control.digest()).not.toBe(plainRun.digest());
    expect(control.census().residual).toBe(0);
    expect(control.picks).toBeGreaterThan(100);
  });

  it('the control changes the pick and nothing else: where every suitor scores the same, both arms have one history', () => {
    // No copy errors, so every suitor stays plain and every score ties. A tie and the control use the same draw.
    const run = (randomMate: boolean) => {
      const w = new SuitorWorld({ seed: 8, crestErr: 0, tasteErr: 0, randomMate });
      for (let t = 0; t < 1500; t++) w.stepOnce();
      const s = w.snapshot();
      return JSON.stringify({ ...s, cfg: null });
    };
    expect(run(true)).toBe(run(false));
  });

  it('a chooser pairs with the suitor it scores highest, and in the control with any of them', () => {
    // Half the suitors are given a spike, and every chooser a taste for exactly that spike.
    const spike = [3, 2];
    const likes = new Array<number>(SCRAPS * CELLS).fill(0);
    for (let i = 1; i <= 4; i++) { likes[i * SCRAP + 2] = 1; likes[i * SCRAP + (i < 3 ? 1 : 3)] = -1; }
    const share = (randomMate: boolean) => {
      const w = new SuitorWorld({ seed: 9, crestErr: 0, tasteErr: 0, randomMate, toll: 0 });
      for (const a of w.animals) { a.taste = likes.slice(); if (a.sex === SUITOR && a.id % 4 === 1) a.program = spike.slice(); w.express(a); }
      expect(score(w.animals[0].liking!, w.animals.find((a) => a.crest > 0)!.rows)).toBeGreaterThan(score(w.animals[0].liking!, w.plain));
      // Of the picks made from a four that held both kinds: how often the spiked one, and how often by a blind pick.
      let spiked = 0, blind = 0, mixed = 0;
      w.onPick = (chooser, seen, picked) => {
        const n = seen.filter((j) => w.get(chooser.targets[j])!.crest > 0).length;
        if (n === 0 || n === seen.length) return;
        mixed++;
        blind += n / seen.length;
        if (w.get(chooser.targets[picked])!.crest > 0) spiked++;
      };
      for (let t = 0; t < 700; t++) w.stepOnce();
      expect(mixed).toBeGreaterThan(100);
      return { spiked: spiked / mixed, blind: blind / mixed };
    };
    expect(share(false).spiked).toBe(1);
    const control = share(true);
    expect(Math.abs(control.spiked - control.blind)).toBeLessThan(0.1);
  });

  it('habituation takes points off a look seen before, and only when it is on', () => {
    const w = new SuitorWorld({ seed: 10, habituation: 3, crestErr: 0, tasteErr: 0 });
    const scores: number[] = [];
    w.onPick = (chooser, seen) => { for (const j of seen) scores.push(chooser.scores[j]); };
    for (let t = 0; t < 600; t++) w.stepOnce();
    expect(w.animals.some((a) => a.memory.length > 0)).toBe(true);
    expect(w.animals.every((a) => a.memory.length <= w.cfg.memory)).toBe(true);
    // Every suitor is plain and scores 0, so any score below 0 is a look seen before.
    expect(scores.some((v) => v < 0)).toBe(true);
    expect(scores.every((v) => v <= 0 && v % 3 === 0 && v >= -3 * w.cfg.memory)).toBe(true);
    const off = new SuitorWorld({ seed: 10, crestErr: 0, tasteErr: 0 });
    const plainScores: number[] = [];
    off.onPick = (chooser, seen) => { for (const j of seen) plainScores.push(chooser.scores[j]); };
    for (let t = 0; t < 600; t++) off.stepOnce();
    expect(plainScores.length).toBeGreaterThan(100);
    expect(plainScores.every((v) => v === 0)).toBe(true);
  });

  it('the strongest habituation allowed cannot make a looked-at suitor count as not looked at', () => {
    // Found in review: with the old marker for "not looked at", a score could reach it and the pick could be nobody.
    // A long life, so that a chooser sees enough looks to fill her memory.
    const w = new SuitorWorld({ seed: 11, habituation: 1024, memory: 64, life: 8192, crestErr: 0, tasteErr: 0 });
    let least = 0;
    w.onPick = (chooser, seen, picked) => {
      expect(seen.length).toBeGreaterThan(0);
      expect(seen).toContain(picked);
      for (const j of seen) least = Math.min(least, chooser.scores[j]);
    };
    for (let t = 0; t < 8000; t++) w.stepOnce();
    expect(least).toBeLessThan(-32768);
    expect(least).toBeGreaterThan(NONE);
    expect(w.picks).toBeGreaterThan(500);
    const copy = SuitorWorld.restore(JSON.parse(JSON.stringify(w.snapshot())));
    expect(copy.digest()).toBe(w.digest());
    expect(JSON.stringify(w.snapshot())).not.toContain('null');
  });

  it('the readout hooks change nothing', () => {
    const run = (watch: boolean) => {
      const w = new SuitorWorld({ seed: 12 });
      if (watch) { w.onPick = () => {}; w.onBirth = () => {}; }
      for (let t = 0; t < 1200; t++) w.stepOnce();
      return w.digest();
    };
    expect(run(true)).toBe(run(false));
  });

  it('a pixel moved from one animal to another is caught, though the total is right', () => {
    const w = new SuitorWorld({ seed: 13 });
    const [a, b] = w.animals.filter((x) => x.sex === SUITOR);
    a.rows = Int32Array.from(a.rows); b.rows = Int32Array.from(b.rows);
    a.rows[0] |= 1; // one more pixel, in a corner the body does not reach
    b.rows[AY] &= ~(1 << AX); // one fewer, at the centre
    expect(w.census()).toMatchObject({ residual: 0, misdrawn: 2 });
  });
});
