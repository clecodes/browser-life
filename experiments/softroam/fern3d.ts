// A 3D fern, first look (docs/fern3d-look-2026-12-22.md): one still tank, rich food left and thin food right.
//
//   deno run -A --no-lock experiments/softroam/fern3d.ts --seed 1 --plan frond --steps 6000 --out runs/fern3d/x [--mutate 1] [--life N] [--rich 12 --thin 4 --every 10]
//
// Writes one line per body of 2 cells or more at each look (bodies.jsonl), a snapshot at the end, and prints a census.
// Fixed before the first run: a body's length and width are its extents along its first and second principal axes, plus one
// cell, on unwrapped real positions; "long" is 12 cells or more and length at least twice width; "lasts" is long at two looks in a row.
import { type Roam3dWorld } from "@bl/softroam3d-ref";
import { Fern3dWorld, type Fern3dPlanId } from "../../apps/lab/src/softroam3d/fern3d.ts";

declare const Deno: { args: string[]; mkdirSync(p: string, o: { recursive: boolean }): void; writeTextFileSync(p: string, t: string): void };

export interface Fern3dBody { step: number; id: number; fam: number; n: number; length: number; width: number; thick: number; bare: number; x: number; y: number; rich: boolean; plan: string }

export function planOf(w: Roam3dWorld, s: number): number[] {
  const c = w.cells;
  return [c.plan0, c.plan1, c.plan2, c.plan3, c.plan4, c.plan5, c.plan6, c.plan7].flatMap((p) => [p[s] & 0xffff, p[s] >>> 16]);
}

/** Eigenvectors of a symmetric 3 x 3 matrix, largest first (Jacobi). */
function axes(m: number[][]): number[][] {
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 30; it++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(m[p][q]) < 1e-12) continue;
    const th = 0.5 * Math.atan2(2 * m[p][q], m[q][q] - m[p][p]), c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < 3; k++) { const a = m[k][p], b = m[k][q]; m[k][p] = c * a - s * b; m[k][q] = s * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = m[p][k], b = m[q][k]; m[p][k] = c * a - s * b; m[q][k] = s * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = v[k][p], b = v[k][q]; v[k][p] = c * a - s * b; v[k][q] = s * a + c * b; }
  }
  return [0, 1, 2].sort((a, b) => m[b][b] - m[a][a]).map((i) => [v[0][i], v[1][i], v[2][i]]);
}

export function bodiesOf(w: Roam3dWorld): Fern3dBody[] {
  const c = w.cells, span = w.dims.spanXZ, half = span / 2;
  const near = (d: number): number => ((d + half + span * 2) % span) - half;
  const groups = new Map<number, number[]>();
  for (const s of w.liveSlots()) { const g = groups.get(c.root[s]); if (g) g.push(s); else groups.set(c.root[s], [s]); }
  const out: Fern3dBody[] = [];
  for (const [r, slots] of groups) {
    if (slots.length < 2) continue;
    const here = new Set(slots), kin = new Map<number, number[]>(slots.map((s) => [s, []]));
    for (const s of slots) for (const o of [c.mother[s], c.brace0[s], c.brace1[s], c.brace2[s], c.brace3[s]]) if (o >= 0 && here.has(o)) { kin.get(s)!.push(o); kin.get(o)!.push(s); }
    const at = new Map<number, number[]>([[r, [0, c.y[r], 0]]]), todo = [r];
    while (todo.length > 0) { const s = todo.pop()!, a = at.get(s)!; for (const o of kin.get(s)!) if (!at.has(o)) { at.set(o, [a[0] + near(c.x[o] - c.x[s]), c.y[o], a[2] + near(c.z[o] - c.z[s])]); todo.push(o); } }
    const pts = [...at.values()].map((p) => p.map((v) => v / 1024));
    const mean = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k], 0) / pts.length);
    const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => pts.reduce((a, p) => a + (p[i] - mean[i]) * (p[j] - mean[j]), 0) / pts.length));
    const ext = axes(m).map((v) => { const d = pts.map((p) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2]); return Math.max(...d) - Math.min(...d) + 1; });
    const places = new Set(slots.map((s) => `${c.gx[s]},${c.gy[s]}`));
    let bare = 0;
    for (const s of slots) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (!places.has(`${c.gx[s] + dx},${c.gy[s] + dy}`)) bare++;
    const x = (((c.x[r] / 1024 + mean[0]) % w.dims.size) + w.dims.size) % w.dims.size;
    const q = (v: number): number => Math.round(v * 100) / 100;
    out.push({ step: w.step, id: c.cid[r], fam: c.fam[r], n: slots.length, length: q(ext[0]), width: q(ext[1]), thick: q(ext[2]), bare: q(bare / slots.length), x: q(x), y: q(mean[1]), rich: x < w.dims.size / 2, plan: planOf(w, r).map((e) => e.toString(16).padStart(4, "0")).join("") });
  }
  return out;
}

export const isLong = (b: Fern3dBody): boolean => b.n >= 12 && b.length >= 2 * b.width;

if (import.meta.main) {
  const o: Record<string, string> = { seed: "1", plan: "frond", steps: "6000", looks: "6", rich: "12", thin: "4", every: "10", mutate: "0" };
  for (let i = 0; i < Deno.args.length; i += 2) o[Deno.args[i].slice(2)] = Deno.args[i + 1];
  const s = { seed: +o.seed, plan: o.plan as Fern3dPlanId, rich: +o.rich, thin: +o.thin, every: +o.every, mutate: o.mutate === "1", ...(o.life ? { life: +o.life } : {}), ...(o.matter ? { matter: +o.matter } : {}) };
  const w = new Fern3dWorld(s), rows: Fern3dBody[] = [], steps = +o.steps, looks = +o.looks;
  let before = new Set<number>();
  for (let k = 1; k <= looks; k++) {
    w.advance(Math.round((steps * k) / looks) - w.step);
    const c = w.census(), b = bodiesOf(w);
    if (c.residual !== 0 || w.ccUnconverged !== 0) throw new Error(`step ${w.step}: residual ${c.residual}, unconverged ${w.ccUnconverged}`);
    rows.push(...b);
    const long = b.filter(isLong), side = (rich: boolean): string => {
      const g = b.filter((v) => v.rich === rich).sort((p, q) => q.n - p.n), t = g[0];
      return `${rich ? "RICH" : "THIN"} ${g.length} bodies ${g.reduce((a, v) => a + v.n, 0)} cells, long ${g.filter(isLong).length}` + (t ? `, biggest ${t.n}: ${t.length} x ${t.width} x ${t.thick} bare ${t.bare}` : "");
    };
    console.log(`${o.plan} s${o.seed} mut${o.mutate} ${w.step}: ${c.cells} cells, ${c.singles} lone, free ${c.waterFood + c.floorFood + c.reservoir}, y ${c.meanY.toFixed(0)}, kept long ${long.filter((v) => before.has(v.id)).length} | ${side(true)} | ${side(false)}`);
    before = new Set(long.map((v) => v.id));
  }
  if (o.out) {
    Deno.mkdirSync(o.out, { recursive: true });
    Deno.writeTextFileSync(`${o.out}/bodies.jsonl`, rows.map((v) => JSON.stringify(v)).join("\n") + "\n");
    const n = w.snapshot(), arr = (r: object): object => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.from(v as ArrayLike<number>)]));
    Deno.writeTextFileSync(`${o.out}/end.json`, JSON.stringify({ settings: s, digest: w.digest(), snapshot: { ...n, cells: arr(n.cells), fields: arr(n.fields) } }));
  }
}
