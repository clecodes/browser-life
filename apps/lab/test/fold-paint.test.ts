import { describe, expect, it } from 'vitest';
import { contactSheet, dishView, fitView, paint, shrink, viewTransform, type PaintMode } from '../src/fold/paint.ts';
import { decodeSnapshot, encodeSnapshot } from '../src/fold/snapshot-io.ts';
import { A, B, DEAD, G, G_C0, P, W, type Snapshot } from '../src/fold/types.ts';

/** Seeded uniform [0, 1). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Body { snap: Snapshot; wall: number[]; aGrains: number[]; bGrains: number[]; hairs: number[][] }

/** A 5-lobed wall ring (beads ~l0 apart, genes varying round the ring), A grains in a shell under the wall, B grains
 *  in the core, three hair chains on the outer face, a few dead slots mixed in, and junk past `n`. */
function synthBody(): Body {
  const rand = rng(7), xs: number[] = [], ys: number[] = [], mat: number[] = [], next: number[] = [], prev: number[] = [];
  const side: number[] = [], sideDir: number[] = [], genes: number[] = [];
  const add = (x: number, y: number, m: number, g: number[] = []) => {
    xs.push(x); ys.push(y); mat.push(m); next.push(-1); prev.push(-1); side.push(-1); sideDir.push(0);
    for (let k = 0; k < G; k++) genes.push(g[k] ?? 0);
    return xs.length - 1;
  };
  const cx = 60, cy = 60, R = 20, rr = (th: number) => R * (1 + 0.2 * Math.cos(5 * th));
  const nb = 140, wall: number[] = [], ths: number[] = [];
  for (let b = 0; b < nb; b++) {
    const th = (2 * Math.PI * b) / nb;
    ths.push(th);
    wall.push(add(cx + rr(th) * Math.cos(th), cy - rr(th) * Math.sin(th), W, [b, 2 * b, 255 - b, 9, 9, 100, Math.round(255 * b / nb), b & 7]));
    if (b % 37 === 5) add(-3, -3, DEAD, [1, 2, 3, 4, 5, 6, 7, 8]);
  }
  for (let b = 0; b < nb; b++) { next[wall[b]] = wall[(b + 1) % nb]; prev[wall[(b + 1) % nb]] = wall[b]; }
  const aGrains: number[] = [], bGrains: number[] = [];
  for (let gy = -R * 1.3; gy <= R * 1.3; gy += 1.8) for (let gx = -R * 1.3; gx <= R * 1.3; gx += 2.1) {
    const th = Math.atan2(-gy, gx), f = Math.hypot(gx, gy) / rr(th);
    if (f > 0.9) continue;
    if (f > 0.6) aGrains.push(add(cx + gx + (rand() - 0.5) * 0.4, cy + gy, A));
    else if (f < 0.45) bGrains.push(add(cx + gx + (rand() - 0.5) * 0.4, cy + gy, B));
  }
  const hairs: number[][] = [];
  for (const b of [0, 47, 94]) {
    const chain: number[] = [];
    let px = xs[wall[b]], py = ys[wall[b]], ang = Math.atan2(-Math.sin(ths[b]), Math.cos(ths[b]));
    for (let k = 0; k < 12; k++) {
      ang += (rand() - 0.5) * 0.3;
      px += Math.cos(ang); py += Math.sin(ang);
      const id = add(px, py, P, genes.slice(wall[b] * G, wall[b] * G + G));
      if (k === 0) { side[id] = wall[b]; side[wall[b]] = id; sideDir[id] = 1; }
      else { next[chain[k - 1]] = id; prev[id] = chain[k - 1]; }
      chain.push(id);
    }
    hairs.push(chain);
  }
  const n = xs.length, cap = n + 11, gw = 15, gh = 15;
  const pad = <T extends Float64Array | Int32Array | Int8Array>(a: T, src: number[], junk: number) => { a.fill(junk); a.set(src); return a; };
  const g = new Uint8Array(cap * G).fill(211);
  g.set(genes);
  const food = new Int32Array(gw * gh), waste = new Int32Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) { food[i] = (i * 31) % 17; waste[i] = i % 3 === 0 ? 0 : i; }
  const snap: Snapshot = {
    step: 4_294_967_297, W: 120, H: 120, l0: 1, n,
    x: pad(new Float64Array(cap), xs, Math.PI), y: pad(new Float64Array(cap), ys, -1 / 3), mat: pad(new Int8Array(cap), mat, 3),
    next: pad(new Int32Array(cap), next, 77), prev: pad(new Int32Array(cap), prev, 77), side: pad(new Int32Array(cap), side, 77),
    sideDir: pad(new Int8Array(cap), sideDir, 1), genes: g, cell: 8, gw, gh, food, waste,
  };
  return { snap, wall, aGrains, bGrains, hairs };
}

function empty(like: Snapshot): Snapshot {
  return { ...like, n: 0 };
}

describe('fold snapshot-io', () => {
  it('round-trips the first n slots exactly, genes, fields and dead slots included', () => {
    const { snap } = synthBody();
    snap.x[3] = 0.1 + 0.2; // a value with a long mantissa
    snap.y[4] = -0;
    const bytes = encodeSnapshot(snap);
    const back = decodeSnapshot(bytes);
    const n = snap.n;
    expect(back.n).toBe(n);
    for (const k of ['step', 'W', 'H', 'l0', 'cell', 'gw', 'gh'] as const) expect(back[k]).toBe(snap[k]);
    for (const k of ['x', 'y', 'mat', 'next', 'prev', 'side', 'sideDir'] as const) {
      expect(back[k].length).toBe(n);
      expect(Array.from(back[k])).toEqual(Array.from(snap[k].subarray(0, n)));
    }
    expect(Object.is(back.y[4], -0)).toBe(true);
    expect(Array.from(back.genes)).toEqual(Array.from(snap.genes.subarray(0, n * G)));
    expect(Array.from(back.food)).toEqual(Array.from(snap.food));
    expect(Array.from(back.waste)).toEqual(Array.from(snap.waste));
    const dead = Array.from(snap.mat.subarray(0, n)).map((m, i) => (m === DEAD ? i : -1)).filter((i) => i >= 0);
    expect(dead.length).toBeGreaterThan(0);
    for (const i of dead) expect(Array.from(back.genes.subarray(i * G, i * G + G))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    // Encoding the decoded snapshot gives the same bytes; a subarray view decodes too.
    expect(encodeSnapshot(back)).toEqual(bytes);
    const shifted = new Uint8Array(bytes.length + 3);
    shifted.set(bytes, 3);
    expect(decodeSnapshot(shifted.subarray(3)).x[3]).toBe(0.1 + 0.2);
  });

  it('rejects a bad magic, an unknown version and a wrong length', () => {
    const bytes = encodeSnapshot(synthBody().snap);
    const bad = Uint8Array.from(bytes);
    bad[0] ^= 1;
    expect(() => decodeSnapshot(bad)).toThrow(/magic/);
    const v2 = Uint8Array.from(bytes);
    v2[4] = 2;
    expect(() => decodeSnapshot(v2)).toThrow(/version/);
    expect(() => decodeSnapshot(bytes.subarray(0, bytes.length - 1))).toThrow(/bytes/);
  });

  it('encodes an empty world', () => {
    const s = empty(synthBody().snap);
    const back = decodeSnapshot(encodeSnapshot(s));
    expect(back.n).toBe(0);
    expect(back.x.length).toBe(0);
    expect(Array.from(back.food)).toEqual(Array.from(s.food));
  });
});

describe('fold paint', () => {
  const modes: PaintMode[] = ['micro', 'plain', 'genes'];

  it('returns RGBA of the requested size and is deterministic', () => {
    const { snap } = synthBody();
    for (const mode of modes) {
      const a = paint(snap, { width: 96, height: 64, mode });
      expect(a.length).toBe(96 * 64 * 4);
      expect(a[3]).toBe(255);
      expect(paint(snap, { width: 96, height: 64, mode })).toEqual(a);
    }
    expect(paint(snap, { width: 64, height: 64, mode: 'micro', background: 'dark' })).toEqual(paint(snap, { width: 64, height: 64, mode: 'micro', background: 'dark' }));
  });

  it('marks wall, grain and hair pixels of a synthetic body in every mode', () => {
    const { snap, wall, aGrains, bGrains, hairs } = synthBody();
    const size = 256, view = fitView(snap, 0.1), t = viewTransform(view, size, size);
    const px = (i: number, j = i) => {
      const x = Math.floor(((snap.x[i] + snap.x[j]) / 2) * t.scale + t.ox), y = Math.floor(((snap.y[i] + snap.y[j]) / 2) * t.scale + t.oy);
      return (y * size + x) * 4;
    };
    const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray, o: number) => Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2]);
    for (const mode of [...modes, 'dark' as const]) {
      const opts = mode === 'dark' ? { width: size, height: size, view, mode: 'micro' as const, background: 'dark' as const } : { width: size, height: size, view, mode };
      const img = paint(snap, opts), bg = paint(empty(snap), opts);
      const wallHits = wall.filter((i, k) => diff(img, bg, px(i, wall[(k + 1) % wall.length])) > 40).length;
      expect(wallHits / wall.length, `${mode} wall`).toBeGreaterThan(0.95);
      for (const set of [aGrains, bGrains]) {
        const hits = set.filter((i) => diff(img, bg, px(i)) > 20).length;
        expect(hits / set.length, `${mode} grains`).toBeGreaterThan(0.95);
      }
      const hairBonds = hairs.flatMap((c) => c.slice(1).map((id, k) => [c[k], id]));
      const hairHits = hairBonds.filter(([i, j]) => diff(img, bg, px(i, j)) > 20).length;
      expect(hairHits / hairBonds.length, `${mode} hairs`).toBeGreaterThan(0.8);
    }
    // A and B read as different colours in plain mode.
    const plain = paint(snap, { width: size, height: size, view, mode: 'plain' });
    const a = px(aGrains[0]), b = px(bGrains[0]);
    expect(Math.abs(plain[a] - plain[b]) + Math.abs(plain[a + 2] - plain[b + 2])).toBeGreaterThan(80);
  });

  it('colours walls by the chosen gene', () => {
    const { snap, wall } = synthBody();
    const size = 256, view = fitView(snap, 0.1), t = viewTransform(view, size, size);
    const at = (i: number, j: number) => (Math.floor(((snap.y[i] + snap.y[j]) / 2) * t.scale + t.oy) * size + Math.floor(((snap.x[i] + snap.x[j]) / 2) * t.scale + t.ox)) * 4;
    const g6 = paint(snap, { width: size, height: size, view, mode: 'genes', gene: G_C0 });
    const g3 = paint(snap, { width: size, height: size, view, mode: 'genes', gene: 3 });
    // Gene 3 is constant round the ring, gene 6 a ramp: the first is one colour, the second is not.
    const o1 = at(wall[10], wall[11]), o2 = at(wall[110], wall[111]);
    expect(Array.from(g3.subarray(o1, o1 + 3))).toEqual(Array.from(g3.subarray(o2, o2 + 3)));
    expect(Array.from(g6.subarray(o1, o1 + 3))).not.toEqual(Array.from(g6.subarray(o2, o2 + 3)));
    expect(() => paint(snap, { width: 8, height: 8, mode: 'genes', gene: G })).toThrow(/gene index/);
  });

  it('frames live walls with fitView and the dish without them', () => {
    const { snap, wall } = synthBody();
    const v = fitView(snap, 0);
    const xs = wall.map((i) => snap.x[i]), ys = wall.map((i) => snap.y[i]);
    expect(v.cx).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 9);
    expect(v.cy).toBeCloseTo((Math.min(...ys) + Math.max(...ys)) / 2, 9);
    expect(v.span).toBeCloseTo(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), 9);
    expect(fitView(snap, 0.1).span).toBeCloseTo(v.span * 1.2, 9);
    expect(fitView(empty(snap))).toEqual(dishView(snap));
    expect(dishView(snap)).toEqual({ cx: 60, cy: 60, span: 120 });
  });

  it('lays out a contact sheet with labels', () => {
    const { snap } = synthBody();
    const t = { rgba: paint(snap, { width: 40, height: 30, mode: 'plain' }), width: 40, height: 30 };
    const sheet = contactSheet([{ ...t, label: 'step 1' }, { ...t, label: 'B-2' }, t, { ...t, label: 'x' }, t], 2, 4);
    // 2 columns of 40 with 3 gaps of 4; 3 rows of 30 plus a label band (7 + 2 * 4) and a closing gap.
    expect(sheet.width).toBe(2 * 40 + 3 * 4);
    expect(sheet.height).toBe(3 * (30 + 15) + 4);
    expect(sheet.rgba.length).toBe(sheet.width * sheet.height * 4);
    // The first label put ink below the first tile.
    let ink = 0;
    for (let y = 4 + 30; y < 4 + 30 + 15; y++) for (let x = 4; x < 44; x++) if (sheet.rgba[(y * sheet.width + x) * 4] < 0x80) ink++;
    expect(ink).toBeGreaterThan(10);
    const small = shrink(t.rgba, 40, 30, 4);
    expect([small.width, small.height, small.rgba.length]).toEqual([10, 7, 10 * 7 * 4]);
  });
});
