import { describe, expect, it } from 'vitest';
import { apart, bandOf, MIN_INK, StyleReader, styleOf } from '../../../experiments/scrawl/style.ts';

const W = 16;
/** Rows from pictures, lowest row first: '#' is ink. */
const rows = (...pictures: string[]) => pictures.map((p) => Uint8Array.from(p.padEnd(W, '.'), (c) => (c === '#' ? 1 : 0)));
const read = (pictures: string[], bandRows = 100, bandCount = Infinity) => {
  const r = new StyleReader(W, bandRows, bandCount);
  rows(...pictures).forEach((row, y) => r.push(y, row));
  return r.finish();
};

describe('scrawl style: reading ink', () => {
  it('tells a straight run, a diagonal run, a bend, an end and a meeting apart', () => {
    // A column three high: two ends and one straight square.
    const column = read(['..#', '..#', '..#'])[0];
    expect([column.ink, column.ends, column.straight, column.diagonal, column.bends, column.meets]).toEqual([3, 667, 333, 0, 0, 0]);
    const slant = read(['#', '.#', '..#'])[0];
    expect([slant.ends, slant.straight, slant.diagonal]).toEqual([667, 0, 333]);
    const elbow = read(['###', '..#', '..#'])[0];
    expect(elbow.bends).toBe(200); // the corner square, of five
    const tee = read(['.#.', '###', '...'])[0];
    expect(tee.meets).toBeGreaterThan(0);
  });

  it('reads across the sideways wrap, and pads below the first row and above the last with blank paper', () => {
    const wrapped = read(['#' + '.'.repeat(W - 2) + '#'])[0];
    expect(wrapped.ends).toBe(1000); // the two squares are neighbours round the edge
    const lone = read(['.#.'])[0];
    expect(lone.hist[0]).toBe(1); // no neighbours at all
  });

  it('puts each row in its own band, and rows past the last band are neighbours only', () => {
    const bands = read(['#', '#', '#', '#', '#', '#'], 2, 2);
    expect(bands.length).toBe(2);
    expect(bands.map((b) => b.ink)).toEqual([2, 2]);
    expect(bands[1].rows).toEqual([2, 4]);
    expect(bands[1].straight).toBe(1000); // row 3 sees row 4 above it, though row 4 is in no band
  });

  it('refuses rows out of order', () => {
    const r = new StyleReader(W, 10);
    r.push(0, new Uint8Array(W));
    expect(() => r.push(2, new Uint8Array(W))).toThrow();
  });
});

describe('scrawl style: comparing stretches of carpet', () => {
  const hist = (pattern: number, n: number) => { const h = new Array<number>(256).fill(0); h[pattern] = n; return h; };
  const band = (i: number, h: number[]) => ({ rows: [i * 600, (i + 1) * 600] as [number, number], hist: h });

  it('is 0 for the same mix and 1 for nothing in common', () => {
    expect(apart(hist(17, 10), hist(17, 400))).toBe(0);
    expect(apart(hist(17, 10), hist(68, 10))).toBe(1);
  });

  it('says a steady carpet did not change and a changed one did', () => {
    const steady = Array.from({ length: 50 }, (_, i) => band(i, hist(17, 1000)));
    expect(styleOf(steady, 512)).toMatchObject({ change: 0, wobble: 0, second: 0 });
    const turned = Array.from({ length: 50 }, (_, i) => band(i, hist(i < 30 ? 17 : 68, 1000)));
    expect(styleOf(turned, 512)).toMatchObject({ change: 1, wobble: 0, second: 1 });
  });

  it('a carpet that died out has no style: the distance is null, not 1', () => {
    const died = Array.from({ length: 50 }, (_, i) => band(i, hist(17, i < 20 ? 1000 : 0)));
    expect(styleOf(died, 512)).toMatchObject({ change: null, wobble: null, second: null });
    const thin = Array.from({ length: 50 }, (_, i) => band(i, hist(17, i < 45 ? 1000 : Math.floor(MIN_INK / 5) - 1)));
    expect(styleOf(thin, 512).change).toBe(null);
  });

  it('leaves out the founding sheet, and a run too short to have the windows has no reading', () => {
    // Band 0 begins inside the founding sheet and is wildly different: it must not count as early carpet.
    const bands = Array.from({ length: 50 }, (_, i) => band(i, hist(i === 0 ? 68 : 17, 1000)));
    expect(styleOf(bands, 512).change).toBe(0);
    expect(styleOf(bands.slice(0, 12), 512).change).toBe(null);
  });

  it('bandOf counts shares of inked squares', () => {
    const b = bandOf(hist(0b00010001, 50), 0, 10, 100); // up and down neighbours: a straight run
    expect([b.ink, b.density, b.straight]).toEqual([50, 50, 1000]);
  });
});
