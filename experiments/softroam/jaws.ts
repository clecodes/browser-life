// Jaws are heavy (docs/softroam-2026-11-25/NOTE-3D-JAWS.md): one run of the hunt stack with a given mouthDrag.
//
//   deno run -A --no-lock experiments/softroam/jaws.ts <seed> <mouthDrag> <steps> <outDir>
//
// Writes <outDir>/s<seed>-d<drag>.json (a census every 500 steps) and, every 4,000 steps, the bodies it saw then
// (<outDir>/s<seed>-d<drag>-bodies.jsonl) and the drawn cells (<outDir>/s<seed>-d<drag>-<step>.cells, i32, for the stills).
// The world is the page's: /softroam3d/?size=hunt&seed=<seed>&jaws=<drag>.
import { foundRoam3d, KIND_MOUTH, packRenderCells, R3_RENDER_STRIDE, roam3dWorldPreset, type Roam3dWorld } from '@bl/softroam3d-ref';
import { roam3dPageConfig } from '../../apps/lab/src/softroam3d/worker-protocol.ts';

declare const Deno: {
  args: string[];
  mkdirSync(p: string, o: { recursive: boolean }): void;
  writeTextFileSync(p: string, t: string, o?: { append?: boolean }): void;
  writeFileSync(p: string, b: Uint8Array): void;
};

/** One body, measured over TRACK steps: its cells at the start, and how far its middle got. */
export interface JawBody {
  step: number;
  /** cid of its lowest cell. */
  id: number;
  fam: number;
  n: number;
  mouths: number;
  shells: number;
  /** Tiles a hundred steps its middle moved in a straight line over TRACK steps; null when it split, joined or died. */
  speed: number | null;
  /** Mean bare lattice sides of its mouths, as the kernel's drag counts them (null without). */
  bareMouth: number | null;
  /** Mean place of its mouths along its own travel, in tiles ahead (+) or behind (-) of the middle; null when it did not move. */
  ahead: number | null;
  /** Longest distance between two cells and one cell more, in tiles; null over 3,000 cells. */
  span: number | null;
  /** Lattice shape, sorted cell places, with M for a mouth, S a shell, o a plain cell. */
  build: string;
  /** The plan of its lowest cell, 16 entries of four hex digits (act, kept daughter's mode, next mode, kind; `planEntry`). */
  plan: string;
}

export const TRACK = 20;

/**
 * Offsets (x, z) of a body's cells from its first, walked link by link the short way round the wrap, so a body longer than
 * half the world stays in one piece. A cell no link reaches is placed the short way from the first.
 */
export function unwrap(slots: readonly number[], x: (s: number) => number, z: (s: number) => number, links: (s: number) => number[], span: number): Map<number, [number, number]> {
  const near = (v: number): number => ((((v + span / 2) % span) + span) % span) - span / 2;
  const joined = new Map<number, number[]>(slots.map((s) => [s, []]));
  for (const s of slots) for (const o of links(s)) if (joined.has(o)) { joined.get(s)!.push(o); joined.get(o)!.push(s); }
  const at = new Map<number, [number, number]>();
  for (const first of slots) {
    if (at.has(first)) continue;
    at.set(first, [near(x(first) - x(slots[0])), near(z(first) - z(slots[0]))]);
    const todo = [first];
    while (todo.length > 0) {
      const s = todo.pop()!, [ax, az] = at.get(s)!;
      for (const o of joined.get(s)!) if (!at.has(o)) { at.set(o, [ax + near(x(o) - x(s)), az + near(z(o) - z(s))]); todo.push(o); }
    }
  }
  return at;
}

function groups(w: Roam3dWorld): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const s of w.liveSlots()) {
    const r = w.cells.root[s];
    const g = out.get(r);
    if (g) g.push(s); else out.set(r, [s]);
  }
  return out;
}

/** The lattice picture of a body, the same for its four turns: rows of M, S, o and '.', least string of the four. */
export function buildOf(cells: readonly { x: number; y: number; k: number }[]): string {
  let best = '';
  for (let t = 0; t < 4; t++) {
    const p = cells.map((c) => (t === 0 ? c : t === 1 ? { x: -c.y, y: c.x, k: c.k } : t === 2 ? { x: -c.x, y: -c.y, k: c.k } : { x: c.y, y: -c.x, k: c.k }));
    const x0 = Math.min(...p.map((c) => c.x)), y0 = Math.min(...p.map((c) => c.y));
    const wd = Math.max(...p.map((c) => c.x)) - x0 + 1, ht = Math.max(...p.map((c) => c.y)) - y0 + 1;
    if (wd > 64 || ht > 64) return `big${cells.length}`;
    const rows = Array.from({ length: ht }, () => new Array<string>(wd).fill('.'));
    // Two cells can hold one place in a stretched body: a mouth shows over the rest.
    for (const c of p) if (rows[c.y - y0][c.x - x0] !== 'M') rows[c.y - y0][c.x - x0] = c.k === KIND_MOUTH ? 'M' : c.k === 1 ? 'S' : 'o';
    const s = rows.map((r) => r.join('')).join('/');
    if (best === '' || s < best) best = s;
  }
  return best;
}

/** Measure every body, stepping the world TRACK steps to see how far each one gets. */
export function measure(w: Roam3dWorld): JawBody[] {
  w.labelBodies();
  const c = w.cells;
  const span = w.dims.spanXZ, half = span >> 1;
  const wrap = (v: number): number => ((v + half + span * 4) % span) - half;
  const offsets = (slots: number[], r: number): number[][] => {
    const at = unwrap(slots, (s) => c.x[s], (s) => c.z[s], (s) => [c.mother[s], c.brace0[s], c.brace1[s], c.brace2[s], c.brace3[s]], span);
    const [rx, rz] = at.get(r)!;
    return slots.map((s) => [at.get(s)![0] - rx, c.y[s] - c.y[r], at.get(s)![1] - rz]);
  };
  const before = new Map<number, { b: JawBody; cids: Set<number>; mid: number[]; mouthOff: number[] }>();
  for (const [r, slots] of groups(w)) {
    const at = offsets(slots, r);
    const mean = (k: number, of: number[][]): number => of.reduce((a, v) => a + v[k], 0) / of.length;
    const m = [0, 1, 2].map((k) => mean(k, at));
    const mouthAt = at.filter((_, i) => c.kind[slots[i]] === KIND_MOUTH);
    let far = 0;
    for (let i = 0; i < at.length && at.length <= 3000; i++) for (let j = 0; j < i; j++) far = Math.max(far, Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]));
    let bare = 0;
    // A side is held by a cell of the body on that lattice place in the 27 two-tile buckets round the mouth (contract 4.5).
    const near = (a: number, b: number): boolean => { const n = span >> 11, k = ((a >> 11) - (b >> 11) + n) % n; return k <= 1 || k === n - 1; };
    for (const s of slots) if (c.kind[s] === KIND_MOUTH) {
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        if (!slots.some((o) => c.gx[o] === c.gx[s] + dx && c.gy[o] === c.gy[s] + dy && near(c.x[o], c.x[s]) && near(c.z[o], c.z[s]) && Math.abs((c.y[o] >> 11) - (c.y[s] >> 11)) <= 1)) bare++;
      }
    }
    const mouths = mouthAt.length;
    before.set(r, {
      b: {
        step: w.step, id: c.cid[r], fam: c.fam[r], n: slots.length, mouths, shells: slots.filter((s) => c.kind[s] === 1).length,
        speed: null, bareMouth: mouths > 0 ? bare / mouths : null, ahead: null, span: slots.length <= 3000 ? far / 1024 + 1 : null,
        build: buildOf(slots.map((s) => ({ x: c.gx[s], y: c.gy[s], k: c.kind[s] }))),
        plan: [c.plan0, c.plan1, c.plan2, c.plan3, c.plan4, c.plan5, c.plan6, c.plan7].map((p) => (p[r] & 0xffff).toString(16).padStart(4, '0') + (p[r] >>> 16).toString(16).padStart(4, '0')).join(''),
      },
      cids: new Set(slots.map((s) => c.cid[s])),
      mid: [c.x[r] + m[0], c.y[r] + m[1], c.z[r] + m[2]],
      mouthOff: mouths > 0 ? [0, 1, 2].map((k) => mean(k, mouthAt) - m[k]) : [0, 0, 0],
    });
  }
  w.advance(TRACK);
  w.labelBodies();
  for (const [r, slots] of groups(w)) {
    const o = before.get(r);
    if (!o || slots.length !== o.cids.size || slots.some((s) => !o.cids.has(c.cid[s]))) continue;
    const off = offsets(slots, r);
    const at = [0, 1, 2].map((k) => off.reduce((a, v) => a + v[k], 0) / slots.length);
    const d = [wrap(c.x[r] + at[0] - o.mid[0]), c.y[r] + at[1] - o.mid[1], wrap(c.z[r] + at[2] - o.mid[2])];
    const l = Math.hypot(d[0], d[1], d[2]);
    o.b.speed = (l / 1024) * (100 / TRACK);
    if (l > 256 && o.b.mouths > 0 && o.b.n > 1) o.b.ahead = (o.mouthOff[0] * d[0] + o.mouthOff[1] * d[1] + o.mouthOff[2] * d[2]) / l / 1024;
  }
  return [...before.values()].map((v) => v.b);
}

const avg = (v: readonly (number | null)[]): number | null => {
  const x = v.filter((n): n is number => n !== null);
  return x.length === 0 ? null : Math.round((x.reduce((a, b) => a + b, 0) / x.length) * 1000) / 1000;
};

/** What a census line says of one kind of body. Means are over bodies. */
export function summary(bodies: readonly JawBody[]) {
  const multi = bodies.filter((b) => b.n > 1);
  return {
    bodies: bodies.length, cells: bodies.reduce((a, b) => a + b.n, 0), singles: bodies.length - multi.length,
    size: avg(bodies.map((b) => b.n)), mouths: avg(bodies.map((b) => b.mouths)), share: avg(bodies.map((b) => b.mouths / b.n)),
    // Speed is of the bodies that kept the same cells over TRACK steps; `tracked` says how many did.
    speed: avg(bodies.map((b) => b.speed)), tracked: bodies.filter((b) => b.speed !== null).length, bareMouth: avg(bodies.map((b) => b.bareMouth)), ahead: avg(bodies.map((b) => b.ahead)),
    span: avg(bodies.map((b) => b.span)),
  };
}

if (import.meta.main) {
  const [seedArg, dragArg, stepsArg, out] = Deno.args;
  const seed = Number(seedArg), drag = Number(dragArg), steps = Number(stepsArg);
  if (![seed, drag, steps].every(Number.isInteger) || !out) throw new Error('jaws.ts <seed> <mouthDrag> <steps> <outDir>');
  Deno.mkdirSync(out, { recursive: true });
  const cfg = { ...roam3dPageConfig('tank', seed, false, 'hunt', 'grounds'), ...(drag > 0 ? { mouthDrag: drag } : {}) };
  const w = foundRoam3d(cfg, { founders: roam3dWorldPreset('tank').founders });
  const name = `${out}/s${seed}-d${drag}`;
  Deno.writeTextFileSync(`${name}-bodies.jsonl`, '');
  const snap = (): void => {
    const cells = new Int32Array(w.dims.cap * R3_RENDER_STRIDE);
    w.labelBodies();
    packRenderCells(w.cells, w.dims.cap, cells);
    Deno.writeFileSync(`${name}-${w.step}.cells`, new Uint8Array(cells.buffer));
  };
  const rows = [];
  for (let at = 500; at <= steps; at += 500) {
    w.advance(at - w.step);
    const full = at % 4000 === 0;
    if (full) {
      snap();
    }
    const drained = w.drained;
    const bodies = measure(w);
    const residual = w.residual();
    if (residual !== 0 || w.ccUnconverged !== 0) throw new Error(`step ${w.step}: residual ${residual}, unconverged ${w.ccUnconverged}`);
    const row = { step: at, hunters: summary(bodies.filter((b) => b.mouths > 0)), grazers: summary(bodies.filter((b) => b.mouths === 0)), drained: w.drained - drained };
    rows.push(row);
    if (full) Deno.writeTextFileSync(`${name}-bodies.jsonl`, bodies.map((b) => JSON.stringify(b)).join('\n') + '\n', { append: true });
    if (at % 2000 === 0) console.log(seed, drag, JSON.stringify(row));
  }
  // Three more moments of the last bodies, for the swimming sheet.
  for (let k = 1; k <= 3; k++) { w.advance(steps + k * TRACK - w.step); snap(); }
  Deno.writeTextFileSync(`${name}.json`, JSON.stringify({ seed, drag, cfg, digest: w.digest(), rows }));
}
