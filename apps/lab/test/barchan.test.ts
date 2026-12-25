import { describe, expect, it } from 'vitest';
import { BARE, BarchanWorld, CAP, defaultBarchanConfig, FOUNDER, gripFit, hopOf, liftFit, packSnapshot, slopeOf, unpackSnapshot } from '../src/barchan/kernel.ts';
import { between, buildOf, findHeaps, Tracker } from '../src/barchan/observe.ts';

/** A small desert, so that a few hundred thousand steps are many sweeps and dunes, slides and burial all happen. */
const small = { width: 64, height: 32, depth100: 250 };
const same = (a: BarchanWorld, b: BarchanWorld) => {
  expect(Array.from(a.h)).toEqual(Array.from(b.h));
  for (let i = 0; i < a.cells; i++) for (let z = 0; z < a.h[i]!; z++) if (a.g[i * CAP + z] !== b.g[i * CAP + z]) throw new Error(`grain ${i}/${z} differs`);
};

describe('barchan accounting', () => {
  it('no grain is made or lost: the residual is 0 at every step for 2,000 steps on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      const w = new BarchanWorld({ seed });
      for (let t = 0; t < 2000; t++) { w.stepOnce(); expect(w.census().residual).toBe(0); }
      expect(w.census().grains).toBe(w.start);
    }
  });

  it('nor in a small desert with dunes, slides and burial under way, in either arm', () => {
    for (const copyFrom of ['touching', 'elsewhere'] as const) for (const seed of [1, 2, 3]) {
      const w = new BarchanWorld({ ...small, seed, copyFrom, slip: 2000 });
      w.run(150_000);
      expect(w.slides).toBeGreaterThan(1000);
      expect(w.copies).toBeGreaterThan(1000);
      for (let t = 0; t < 2000; t++) { w.stepOnce(); expect(w.census().residual).toBe(0); }
    }
  });

  it('no stack is left standing too steep, at any of forty moments, with many crusts about', () => {
    const w = new BarchanWorld({ ...small, seed: 4, slip: 6000 });
    const W = w.cfg.width, H = w.cfg.height;
    for (let k = 0; k < 40; k++) for (let i = (w.run(5000), 0); i < w.cells; i++) {
      const n = w.h[i]!;
      if (n < 2) continue;
      const limit = slopeOf(w.cfg, w.g[i * CAP + n - 1]!, w.g[i * CAP + n - 2]!);
      const x = i % W, y = (i - x) / W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(n - w.h[((y + dy! + H) % H) * W + ((x + dx! + W) % W)]!).toBeLessThanOrEqual(limit);
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) expect((n - w.h[((y + dy! + H) % H) * W + ((x + dx! + W) % W)]!) * 5).toBeLessThanOrEqual(limit * 7);
    }
  });
});

describe('barchan determinism', () => {
  it('the same seed gives the same digest and another seed another', () => {
    const run = (seed: number) => { const w = new BarchanWorld({ ...small, seed }); w.run(60_000); return w; };
    expect(run(7).digest()).toBe(run(7).digest());
    expect(run(7).digest()).not.toBe(run(8).digest());
    // The digest covers the settings, so also compare the sand itself.
    expect(Array.from(run(7).h)).not.toEqual(Array.from(run(8).h));
  });

  it('snapshot, restore, run equals run; through JSON too', () => {
    for (const copyFrom of ['touching', 'elsewhere'] as const) {
      const a = new BarchanWorld({ ...small, seed: 5, copyFrom, slip: 500 });
      a.run(70_001);
      const b = BarchanWorld.restore(unpackSnapshot(JSON.parse(JSON.stringify(packSnapshot(a.snapshot())))));
      expect(b.digest()).toBe(a.digest());
      a.run(50_000); b.run(50_000);
      expect(b.digest()).toBe(a.digest());
      expect(b.census()).toEqual(a.census());
    }
  });

  it('the bound on stack height only saves looking', () => {
    const a = new BarchanWorld({ ...small, seed: 6 }), b = new BarchanWorld({ ...small, seed: 6 });
    for (let t = 0; t < 80_000; t++) { a.stepOnce(); b.ceiling = CAP; b.stepOnce(); }
    same(a, b);
  });
});

describe('barchan crusts', () => {
  const c = defaultBarchanConfig();

  it('the founder behaves as plain sand, and a desert of it has the heights of a desert with no crust', () => {
    expect(hopOf(c, FOUNDER, FOUNDER)).toBe(c.hop);
    expect(slopeOf(c, FOUNDER, FOUNDER)).toBe(c.slope);
    expect(hopOf(c, FOUNDER, BARE)).toBe(c.hop);
    expect(slopeOf(c, BARE, FOUNDER)).toBe(c.slope);
    const a = new BarchanWorld({ ...small, seed: 3, slip: 0 }), b = new BarchanWorld({ ...small, seed: 3, founder: -1 });
    a.run(120_000); b.run(120_000);
    expect(Array.from(a.h)).toEqual(Array.from(b.h));
    expect(b.census().crusted).toBe(0);
  });

  it('each of the twelve one-bit slips of the founder moves one fit by one', () => {
    let lift = 0, grip = 0;
    for (let bit = 0; bit < 12; bit++) {
      const m = FOUNDER ^ (1 << bit);
      const dl = liftFit(m, m) - liftFit(FOUNDER, FOUNDER), dg = gripFit(m, m) - gripFit(FOUNDER, FOUNDER);
      expect(Math.abs(dl) + Math.abs(dg)).toBe(1);
      lift += Math.abs(dl); grip += Math.abs(dg);
    }
    expect([lift, grip]).toEqual([8, 4]);
    expect(hopOf(c, 0x00f, 0x0f0)).toBe(c.hop - 2);
    expect(hopOf(c, 0x00f, 0x000)).toBe(c.hop + 2);
    expect(slopeOf(c, 0x300, 0xc00)).toBe(c.slope + 1);
    expect(slopeOf(c, 0x300, 0x000)).toBe(c.slope - 1);
  });

  it('a crust spreads only by copying, and without burial it only wears away', () => {
    const w = new BarchanWorld({ ...small, seed: 2, bury: 0 });
    let last = w.census().crusted;
    for (let k = 0; k < 20; k++) { w.run(5000); const now = w.census().crusted; expect(now).toBeLessThanOrEqual(last); last = now; }
    expect(last).toBeLessThan(w.start);
    expect(w.copies).toBe(0);
    const bare = new BarchanWorld({ ...small, seed: 2, founder: -1 });
    bare.run(100_000);
    expect(bare.census().crusted).toBe(0);
  });

  it('with no slips, no crust appears that was not there', () => {
    const w = new BarchanWorld({ ...small, seed: 9, slip: 0 });
    w.run(150_000);
    for (let i = 0; i < w.cells; i++) for (let z = 0; z < w.h[i]!; z++) expect([FOUNDER, BARE]).toContain(w.g[i * CAP + z]);
    expect(w.slips).toBe(0);
  });
});

describe('barchan knock-out', () => {
  it('the setting exists and the default run is unchanged by its presence', () => {
    expect(defaultBarchanConfig().copyFrom).toBe('touching');
    const a = new BarchanWorld({ ...small, seed: 11 }), b = new BarchanWorld({ ...small, seed: 11, copyFrom: 'touching' });
    a.run(60_000); b.run(60_000);
    expect(a.digest()).toBe(b.digest());
    expect(a.misses).toBe(0);
    expect(() => new BarchanWorld({ copyFrom: 'nowhere' as 'touching' })).toThrow();
  });

  it('with one crust and no slips the knock-out changes nothing: it only changes where a crust is copied from', () => {
    const a = new BarchanWorld({ ...small, seed: 12, slip: 0 }), b = new BarchanWorld({ ...small, seed: 12, slip: 0, copyFrom: 'elsewhere' });
    a.run(150_000); b.run(150_000);
    same(a, b);
    expect([b.hops, b.slides, b.rubs, b.copies, b.misses]).toEqual([a.hops, a.slides, a.rubs, a.copies, 0]);
  });

  it('with slips the knock-out gives another history, with copies on the same kind of occasion', () => {
    const a = new BarchanWorld({ ...small, seed: 13, slip: 3000 }), b = new BarchanWorld({ ...small, seed: 13, slip: 3000, copyFrom: 'elsewhere' });
    a.run(150_000); b.run(150_000);
    expect(a.digest()).not.toBe(b.digest());
    expect(() => same(a, b)).toThrow();
    expect(b.census().residual).toBe(0);
    expect(b.misses).toBe(0);
    expect(Math.abs(a.copies - b.copies) / a.copies).toBeLessThan(0.1);
  });

  it('the knock-out copies on the same occasion even when it finds no crusted grain elsewhere', () => {
    // One crusted grain lying on bare sand in a bare desert. Whenever the grain under it looks up, it takes a crust in
    // both arms; with no slips the two arms stay the same grain for grain.
    const make = (copyFrom: 'touching' | 'elsewhere') => {
      const w = new BarchanWorld({ width: 16, height: 16, shadowReach: 8, depth100: 300, seed: 30, founder: -1, slip: 0, rub: 0, bury: 65536 * 8, copyFrom });
      const s = w.snapshot();
      let p = 0;
      for (let i = 0; i < 40; i++) p += s.h[i]!;
      s.g[p + s.h[40]! - 1] = FOUNDER; // the top grain of square 40
      return BarchanWorld.restore(s);
    };
    const a = make('touching'), b = make('elsewhere');
    a.run(400); b.run(400);
    expect(a.copies).toBeGreaterThan(0);
    expect(b.copies).toBe(a.copies);
    same(a, b);
  });

  it('the knock-out draws its grain evenly from all grains, not from all squares', () => {
    // 16 deep stacks of one crust and 400 thin stacks topped with another hold about as many crusted grains each.
    // The bare grains under the thin tops should take the deep crust about half the time. Drawn by square it would be 1 in 26.
    const cfg = { ...defaultBarchanConfig(), width: 32, height: 16, shadowReach: 8, seed: 31, slip: 0, rub: 0, bury: 65536 * 16, copyFrom: 'elsewhere' as const };
    const X = FOUNDER ^ 1, Y = FOUNDER ^ 2;
    const h = new Uint8Array(512), grains: number[] = [];
    for (let i = 0; i < 512; i++) {
      const deep = i % 32 === 0;
      h[i] = deep ? 26 : i % 32 >= 20 ? 0 : 2;
      if (deep) for (let z = 0; z < 26; z++) grains.push(X);
      else if (h[i]) grains.push(BARE, Y);
    }
    const w = BarchanWorld.restore({ cfg, step: 0, start: grains.length, tallies: [0, 0, 0, 0, 0, 0], h, g: Uint16Array.from(grains) });
    w.run(60);
    let x = 0, y = 0;
    for (let i = 0; i < 512; i++) if (i % 32 !== 0 && w.h[i]! >= 2) { const c = w.g[i * CAP]!; if (c === X) x++; else if (c === Y) y++; }
    expect(x + y).toBeGreaterThan(60);
    expect(x / (x + y)).toBeGreaterThan(0.3);
    expect(x / (x + y)).toBeLessThan(0.7);
    expect(w.census().residual).toBe(0);
  });

  it('restore refuses a snapshot whose counts do not add up', () => {
    const w = new BarchanWorld({ ...small, seed: 3 });
    w.run(1000);
    const bad = (change: (s: ReturnType<BarchanWorld['snapshot']>) => void) => { const s = w.snapshot(); change(s); return () => BarchanWorld.restore(s); };
    expect(bad((s) => { s.step = 0.5; })).toThrow();
    expect(bad((s) => { s.start++; })).toThrow();
    expect(bad((s) => { s.g[0] = BARE + 1; })).toThrow();
    expect(bad((s) => { s.cfg.depth100 = 2.25; })).toThrow();
    expect(bad((s) => { s.tallies.pop(); })).toThrow();
    expect(bad(() => {})).not.toThrow();
  });

  it('touching copies stay near where they arose; copies from elsewhere do not', () => {
    // Slips are the only source of new crusts here. Of the grains with a new crust, how many lie on or under a grain
    // with the same crust?
    const paired = (copyFrom: 'touching' | 'elsewhere') => {
      const w = new BarchanWorld({ ...small, seed: 14, slip: 600, copyFrom });
      w.run(250_000);
      let fresh = 0, pairs = 0;
      for (let i = 0; i < w.cells; i++) for (let z = 0; z < w.h[i]!; z++) {
        const crust = w.g[i * CAP + z]!;
        if (crust === FOUNDER || crust === BARE) continue;
        fresh++;
        if ((z > 0 && w.g[i * CAP + z - 1] === crust) || (z + 1 < w.h[i]! && w.g[i * CAP + z + 1] === crust)) pairs++;
      }
      expect(fresh).toBeGreaterThan(200);
      return pairs / fresh;
    };
    expect(paired('touching')).toBeGreaterThan(paired('elsewhere') + 0.1);
  });

  it('the share of crust variety that lies between heaps is 1 for pure heaps that differ and 0 for heaps all alike', () => {
    // Four heaps built by hand on a thin bed. The world is not run, so this breaks no rule of it.
    const w = new BarchanWorld({ ...small, seed: 16, depth100: 100 });
    for (const [x0, y0] of [[4, 4], [20, 4], [36, 20], [52, 20]]) for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 5; dx++) {
      const i = (y0! + dy) * w.cfg.width + x0! + dx;
      w.h[i] = 4;
      for (let z = 0; z < 4; z++) w.g[i * CAP + z] = FOUNDER;
    }
    const f = findHeaps(w, 3, 6);
    expect(f.heaps.map((d) => d.squares)).toEqual([25, 25, 25, 25]);
    expect(between(f.heaps)).toBeNull();
    // Paint every other heap with another crust, by hand.
    for (let i = 0; i < w.cells; i++) if (f.label[i]! >= 0 && f.label[i]! % 2) for (let z = 0; z < w.h[i]!; z++) w.g[i * CAP + z] = FOUNDER ^ 1;
    expect(between(findHeaps(w, 3, 6).heaps)).toBeCloseTo(1, 9);
    // Paint every other grain of every heap instead.
    for (let i = 0; i < w.cells; i++) for (let z = 0; z < w.h[i]!; z++) w.g[i * CAP + z] = z % 2 ? FOUNDER : FOUNDER ^ 1;
    expect(between(findHeaps(w, 3, 6).heaps)!).toBeLessThan(0.05);
  });
});

describe('barchan observer', () => {
  it('finds a heap, follows it downwind and changes nothing', () => {
    const w = new BarchanWorld({ ...small, seed: 15 });
    w.run(250_000);
    const before = w.digest();
    const t = new Tracker(3, 6, 0);
    const f = t.look(w);
    expect(w.digest()).toBe(before);
    expect(f.heaps.length).toBeGreaterThan(0);
    let squares = 0;
    for (let i = 0; i < w.cells; i++) if (f.label[i]! >= 0) { squares++; expect(w.h[i]).toBeGreaterThanOrEqual(3); }
    expect(squares).toBe(f.heaps.reduce((p, d) => p + d.squares, 0));
    for (const d of f.heaps) expect(d.build).toBe(buildOf(FOUNDER));
    for (let k = 0; k < 10; k++) { w.run(2 * w.cells); t.look(w); }
    expect(t.followed).toBeGreaterThan(0);
    expect(t.moved).toBeGreaterThan(0);
  });

  it('a bridge of sand that flickers between two heaps is not counted as a meeting or a calving', () => {
    const w = new BarchanWorld({ ...small, seed: 17, depth100: 100, founder: -1 });
    w.h.fill(0);
    const put = (x: number, y: number, n: number) => { w.h[y * w.cfg.width + x] = n; };
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 3; dx++) { put(10 + dx, 10 + dy, 4); put(14 + dx, 10 + dy, 4); }
    const t = new Tracker(3, 6, 0);
    for (let k = 0; k < 12; k++) { put(13, 11, k % 2 ? 3 : 2); expect(t.look(w).heaps.length).toBe(k % 2 ? 1 : 2); }
    expect([t.calvings, t.collisions]).toEqual([0, 0]);
    // A heap that splits and stays split is counted once, three looks later.
    put(13, 11, 3);
    for (let k = 0; k < 4; k++) t.look(w);
    put(13, 11, 0);
    for (let k = 0; k < 5; k++) t.look(w);
    expect(t.calvings).toBe(1);
  });
});
