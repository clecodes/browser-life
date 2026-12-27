import { describe, expect, it } from 'vitest';
import { defaultJigsawConfig, ENTRIES, JigsawWorld, type Snapshot } from '../src/jigsaw/kernel.ts';
import { edges, strength } from '../src/jigsaw/readout.ts';

/** A quarter-size sheet: the same rules and cell size, a sixteenth of the work. */
const small = { size: 128, cells: 36 };
/** The table planted in the assay: push out where a pixel has 2 or 3 of the cell round it, draw in at 5 or 6. */
const WAVY = Array.from({ length: ENTRIES }, (_, e) => ((e >> 1) === 2 || (e >> 1) === 3 ? 1 : (e >> 1) === 5 || (e >> 1) === 6 ? -1 : 0));
const run = (w: JigsawWorld, steps: number) => { for (let t = 0; t < steps; t++) w.stepOnce(); return w; };

describe('jigsaw accounting', () => {
  it('every pixel has one owner and flesh plus store is constant, at every step for 2,000 steps on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      const w = new JigsawWorld({ ...small, seed });
      for (let t = 0; t < 2000; t++) {
        w.stepOnce();
        const c = w.census();
        if (c.residual !== 0 || c.total !== 128 * 128 || c.gap !== c.store) throw new Error(`seed ${seed} step ${t}: ${JSON.stringify(c)}`);
      }
      expect(w.opened).toBeGreaterThan(10); // or this shows nothing: tears, deaths, divisions and copy errors all happened
      expect(w.deaths).toBeGreaterThan(50);
      expect(w.births).toBeGreaterThan(50);
      expect(w.ids().some((id) => w.tableOf(id).some((v) => v !== 0))).toBe(true);
      expect(w.whole()).toBe(true);
    }
  });

  it('holds on the full-size sheet, with the knock-out and with a sheet of pushing tables', () => {
    for (const w of [new JigsawWorld({ seed: 4 }), new JigsawWorld({ seed: 4, control: true }), new JigsawWorld({ seed: 4, pullLo: 400, pullHi: 400 }, WAVY)]) {
      for (let t = 0; t < 160; t++) { w.stepOnce(); expect(w.census().residual).toBe(0); }
      expect(w.census().total).toBe(256 * 256);
      expect(w.deaths).toBeGreaterThan(0);
      expect(w.whole()).toBe(true);
    }
  });

  it('no cell is ever cut in two or squeezed out, even with tables that make long thin edges', () => {
    const w = new JigsawWorld({ ...small, seed: 7, mut: 1024 }, WAVY);
    for (let t = 0; t < 600; t++) { w.stepOnce(); if (t % 20 === 0) expect(w.whole()).toBe(true); }
    expect(w.whole()).toBe(true);
    expect(w.census().residual).toBe(0);
  });
});

describe('jigsaw determinism', () => {
  it('the same seed gives the same history and another seed another', () => {
    const a = run(new JigsawWorld({ ...small, seed: 1 }), 300), b = run(new JigsawWorld({ ...small, seed: 1 }), 300), c = run(new JigsawWorld({ ...small, seed: 2 }), 300);
    expect(a.digest()).toBe(b.digest());
    expect(a.digest()).not.toBe(c.digest());
  });

  it('snapshot, then restore, then run equals run', () => {
    const a = run(new JigsawWorld({ ...small, seed: 3 }), 230);
    const saved = JSON.parse(JSON.stringify(a.snapshot())) as Snapshot;
    const b = JigsawWorld.restore(saved);
    expect(b.digest()).toBe(a.digest());
    expect(b.census()).toEqual(a.census());
    run(a, 270); run(b, 270);
    expect(b.digest()).toBe(a.digest());
    expect(b.deaths).toBeGreaterThan(saved.counts[2]); // tears and divisions happened after the restore
    expect(JSON.stringify(b.snapshot())).toBe(JSON.stringify(a.snapshot()));
  });

  it('a snapshot that does not add up is refused, and so is a sheet with a side that is not a whole power of two', () => {
    const good = run(new JigsawWorld({ ...small, seed: 3 }), 60).snapshot();
    expect(() => JigsawWorld.restore(good)).not.toThrow();
    expect(() => JigsawWorld.restore({ ...good, store: good.store + 1 })).toThrow();
    expect(() => JigsawWorld.restore({ ...good, own: good.own.slice(0, -4) })).toThrow();
    expect(() => JigsawWorld.restore({ ...good, cells: good.cells.slice(1) })).toThrow();
    expect(() => JigsawWorld.restore({ ...good, cells: good.cells.map((c, i) => (i ? c : { ...c, size: c.size + 1 })) })).toThrow();
    // Two cells swapped in the picture: every count still agrees, but one of them is now in two pieces.
    const torn = JigsawWorld.restore(good), [p, q] = torn.ids();
    const one = torn.own.indexOf(p), other = torn.own.indexOf(q);
    torn.own[one] = q; torn.own[other] = p;
    expect(torn.census().residual).toBe(0);
    expect(() => JigsawWorld.restore(torn.snapshot())).toThrow();
    expect(() => new JigsawWorld({ size: 16.5, cells: 1 })).toThrow();
    expect(() => new JigsawWorld({ size: 48 })).toThrow();
    expect(() => new JigsawWorld({ ...small, pullHi: 260 + 2 ** 32 })).toThrow();
  });
});

describe('jigsaw rules', () => {
  it('the knock-out is one setting, off by default, and the default run does not notice it', () => {
    expect(defaultJigsawConfig().control).toBe(false);
    const a = run(new JigsawWorld({ ...small, seed: 1 }), 200), b = run(new JigsawWorld({ ...small, seed: 1, control: false }), 200);
    expect(a.digest()).toBe(b.digest());
  });

  it('the knock-out changes only who dies: the same route, the same pull, the same number of deaths', () => {
    const base = run(new JigsawWorld({ ...small, seed: 2, pullLo: 400, pullHi: 400 }), 49).snapshot();
    const real = JigsawWorld.restore(base), knocked = JigsawWorld.restore({ ...base, cfg: { ...base.cfg, control: true } });
    real.stepOnce(); knocked.stepOnce();
    const r = real.last!, k = knocked.last!;
    expect(r.opened).toBe(true);
    expect([k.dir, k.seam, k.pull, k.cost, k.opened, k.path, k.beside]).toEqual([r.dir, r.seam, r.pull, r.cost, r.opened, r.path, r.beside]);
    expect(k.dead.length).toBe(r.dead.length);
    expect(r.dead.length).toBe(base.cfg.kill);
    // With tearing, the dead are the cells with the most border on the route. With the knock-out they are not.
    expect(r.dead).toEqual(r.beside.slice(0, r.dead.length).map((e) => e[0]));
    expect([...k.dead].sort()).not.toEqual([...r.dead].sort());
    expect(knocked.census().residual).toBe(0);
    expect(knocked.census().gap).toBeGreaterThan(0);
  });

  it('with nobody dying, the knock-out changes nothing at all: not the sweep, not a division, not a copy error', () => {
    const set = { ...small, seed: 3, kill: 0, pullLo: 400, pullHi: 400, divSize: 470, mut: 1024 };
    const a = run(new JigsawWorld(set), 400).snapshot(), b = run(new JigsawWorld({ ...set, control: true }), 400).snapshot();
    expect(a.counts[1]).toBe(8); // every pull opened
    expect(a.counts[3]).toBeGreaterThan(0); // and cells did divide, with copy errors
    expect(a.cells.some((c) => c.table.some((v) => v !== 0))).toBe(true);
    expect({ ...b, cfg: null }).toEqual({ ...a, cfg: null });
  });

  it('a route that costs as much as the pull or more does not open, and nobody dies', () => {
    const w = run(new JigsawWorld({ ...small, seed: 2, pullLo: 100, pullHi: 100 }), 200);
    expect(w.tears).toBe(4);
    expect(w.opened).toBe(0);
    expect(w.deaths).toBe(0);
    expect(w.last!.cost).toBeGreaterThanOrEqual(w.last!.pull);
  });

  it('the route is the shortest way along borders: a straight border costs the side, and a knob of depth k costs 2k more', () => {
    const w = new JigsawWorld({ size: 32, cells: 1, pullLo: 0, pullHi: 0 });
    const S = 32;
    for (let y = 0; y < S; y++) for (let x = 16; x < S; x++) w.own[y * S + x] = 2;
    w.alive[2] = 1; w.size[2] = S * 16; w.size[1] = S * 16;
    expect(w.census().residual).toBe(0);
    // Two upright borders, at x = 0 and x = 16. A route down the picture runs straight along one. There is none across.
    const straight = w.route(0, 5);
    expect(straight.cost).toBe(S);
    expect([...straight.contact].sort((p, q) => p[0] - q[0])).toEqual([[1, S], [2, S]]);
    expect(w.route(1, 5).cost).toBe(-1);
    // Both borders get a knob six deep and four tall: every route must go round one.
    for (let y = 10; y < 14; y++) { for (let x = 16; x < 22; x++) w.own[y * S + x] = 1; for (let x = 0; x < 6; x++) w.own[y * S + x] = 2; }
    expect(w.route(0, 0).cost).toBe(S + 12);
    expect(w.route(0, 12).cost).toBe(S + 12); // and it does not matter where the seam is
    expect(w.route(0, 0).path.length).toBe(2 * (S + 12 + 1));
    // The same sheet turned on its side: now the only routes run across the picture.
    const t = new JigsawWorld({ size: 32, cells: 1, pullLo: 0, pullHi: 0 });
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) t.own[y * S + x] = w.own[x * S + y];
    t.alive[2] = 1; t.size[2] = S * 16; t.size[1] = S * 16;
    expect(t.census().residual).toBe(0);
    expect(t.route(1, 0).cost).toBe(S + 12);
    expect(t.route(0, 0).cost).toBe(-1);
    const across = t.route(1, 7).path;
    expect(across[across.length - 2] - across[0]).toBe(S); // it ends a whole side further along
    for (let k = 2; k < across.length; k += 2) expect(Math.abs(across[k] - across[k - 2]) + Math.abs(across[k + 1] - across[k - 1])).toBe(1);
  });

  it('the founder table is all hold and does nothing: with no copy errors the grip setting changes no pixel', () => {
    const a = run(new JigsawWorld({ ...small, seed: 5, mut: 0 }), 150), b = run(new JigsawWorld({ ...small, seed: 5, mut: 0, grip: 0 }), 150);
    expect(a.ids().every((id) => a.tableOf(id).every((v) => v === 0))).toBe(true);
    expect(Array.from(a.own)).toEqual(Array.from(b.own));
    expect(a.deaths).toBeGreaterThan(0);
  });

  it('a table changes the borders: a sheet of the planted table has longer edges and a longer cheapest route', () => {
    const quiet = { ...small, seed: 5, pullLo: 0, pullHi: 0, divSize: 100_000 };
    const plain = run(new JigsawWorld(quiet), 120), wavy = run(new JigsawWorld(quiet, WAVY), 120);
    expect(plain.deaths + plain.births + wavy.deaths + wavy.births).toBe(0);
    expect(edges(plain).middle).toBeLessThan(1.4);
    expect(edges(wavy).middle).toBeGreaterThan(1.8);
    expect(strength(wavy).mean).toBeGreaterThan(strength(plain).mean * 1.3);
  });

  it('planting changes tables and nothing else', () => {
    const w = new JigsawWorld({ ...small, seed: 6 });
    const before = Array.from(w.own);
    w.plant([3, 4], WAVY);
    expect(w.tableOf(3)).toEqual(WAVY);
    expect(w.tableOf(5).every((v) => v === 0)).toBe(true);
    expect(Array.from(w.own)).toEqual(before);
    expect(w.census().residual).toBe(0);
  });
});
