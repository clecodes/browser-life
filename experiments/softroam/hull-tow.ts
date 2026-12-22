/**
 * Planted bodies in still water, to see what the `hull` drag does before any world is grown with it (NOTE-7). One body at a time, no food, no
 * copy errors, no turning: a file of cells or a plate, its length at a chosen angle to its heading. Prints its speed over the last steps, how
 * far its length has turned from where it was planted, and the angle between its length and where it goes.
 *
 *   deno run -A --no-lock experiments/softroam/hull-tow.ts [--hull 0.5] [--steps 600, at least 200]
 *
 * `scalar` is the simpler rule that was tried and refused: a cell with a mate anywhere within 45 degrees ahead pays nothing, any other pays in full.
 */
import { defaultSoftRoamConfig, planEntry, SOFT_U, softRoamCos, softRoamSin, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const steps = Math.max(200, Number(args.steps ?? 600));
const U = SOFT_U;

type Priv = {
  labelHi: number; allocate(): number; place(c: number, x: number, y: number, g: readonly number[], f: number, s: number, p: number): void;
  braceNew(c: number, m: number): void; buildOffsets(): void; rebuildLive(): void; labelBodies(): void;
  openWater(c: number, vx: number, vy: number): Int32Array; hullFrom: Int32Array; hullTo: Int32Array; hullNx: number[]; hullNy: number[];
};

/** A body of w by h cells (h along its length) whose length lies at `tilt` (1024 a turn) from heading 0. */
function plant(hull: number, cols: number, rows: number, tilt: number, scalar: boolean, turn = 0): { w: SoftRoamWorld; cells: number[] } {
  const w = new SoftRoamWorld({ ...defaultSoftRoamConfig(), size: 64, matter: 100_000, maxCells: 256, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveCost: 0, life: undefined, turnMax: turn, ...(hull > 0 ? { hull } : {}) });
  const p = w as unknown as Priv;
  const rest = w.addPlan(Array.from({ length: 16 }, (_, m) => planEntry(8, 0, m)));
  const at: number[][] = [];
  const cells: number[] = [];
  for (let c = 0; c < cols; c++) at.push([]);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const lx = r - (rows - 1) / 2, ly = c - (cols - 1) / 2;
    const cs = softRoamCos(tilt) / 16384, sn = softRoamSin(tilt) / 16384;
    const s = p.allocate();
    p.place(s, Math.round(32 * U + (lx * cs - ly * sn) * U), Math.round(32 * U + (lx * sn + ly * cs) * U), [0, 128, 0, 0, 0], 1, 100, rest);
    w.reservoir -= 100;
    w.gx[s] = r; w.gy[s] = c; w.body[s] = 1; w.heading[s] = 0;
    w.mother[s] = r > 0 ? at[c][r - 1] : c > 0 ? at[c - 1][0] : -1;
    at[c].push(s);
    cells.push(s);
  }
  p.rebuildLive(); p.labelBodies(); p.buildOffsets();
  for (const s of cells) if (w.mother[s] >= 0) p.braceNew(s, w.mother[s]);
  if (scalar) {
    const out = new Int32Array(2);
    p.openWater = (c, vx, vy) => {
      out[0] = vx; out[1] = vy;
      const m = Math.hypot(vx, vy);
      for (let i = p.hullFrom[c]; i < p.hullTo[c]; i++) if (vx * p.hullNx[i] + vy * p.hullNy[i] > 0.7 * m * 16384) { out[0] = 0; out[1] = 0; }
      return out;
    };
  }
  return { w, cells };
}

/** Direction of the body's length in degrees, 0 to 180, from the first row to the last. */
function lengthAngle(w: SoftRoamWorld, cells: number[], cols: number): number {
  let x = 0, y = 0;
  const n = cells.length;
  for (let k = 0; k < cols; k++) { x += w.dlt(w.x[cells[k]], w.x[cells[n - cols + k]]); y += w.dlt(w.y[cells[k]], w.y[cells[n - cols + k]]); }
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 180;
}

/** Tiles a step over the last `last` of `steps`, the direction of travel and the length's direction at the end. */
function tow(hull: number, cols: number, rows: number, tilt: number, scalar = false, turn = 0, n = steps): { v: number; go: number; len: number } {
  const { w, cells } = plant(hull, cols, rows, tilt, scalar, turn);
  let far = 0, sx = 0, sy = 0;
  const last = turn > 0 ? n : Math.min(100, n);
  for (let s = 0; s < n; s++) {
    const x0 = cells.map((c) => w.x[c]), y0 = cells.map((c) => w.y[c]);
    w.stepOnce();
    if (s < n - last) continue;
    let dx = 0, dy = 0;
    cells.forEach((c, i) => { dx += w.dlt(x0[i], w.x[c]); dy += w.dlt(y0[i], w.y[c]); });
    dx /= cells.length * U; dy /= cells.length * U;
    far += Math.hypot(dx, dy); sx += dx; sy += dy;
  }
  if (w.census().residual !== 0) throw new Error('residual');
  return { v: far / last, go: (Math.atan2(sy, sx) * 180) / Math.PI, len: lengthAngle(w, cells, cols) };
}

/** A file of 7 with one cell on each side of its last cell (a tail) or of its first (a head), for the torque unequal drag makes. */
function finned(hull: number, deg: number, tail: boolean): { v: number; go: number; len: number } {
  const { w, cells } = plant(hull, 1, 7, Math.round((deg * 1024) / 360), false);
  const p = w as unknown as Priv;
  const end = tail ? 0 : 6;
  const hub = cells[end], near = cells[tail ? 1 : 5];
  const ux = w.dlt(w.x[hub], w.x[near]), uy = w.dlt(w.y[hub], w.y[near]);
  const rest = w.pid[hub];
  for (const side of [1, -1]) {
    const s = p.allocate();
    p.place(s, w.x[hub] - uy * side, w.y[hub] + ux * side, [0, 128, 0, 0, 0], 1, 100, rest);
    w.reservoir -= 100;
    w.gx[s] = end; w.gy[s] = tail ? side : -side; w.mother[s] = hub; w.body[s] = 1;
  }
  p.rebuildLive(); p.labelBodies(); p.buildOffsets();
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.gy[c] !== 0) p.braceNew(c, hub);
  let v = 0;
  for (let s = 0; s < steps; s++) { const x0 = w.x[near], y0 = w.y[near]; w.stepOnce(); if (s >= steps - 100) v += Math.hypot(w.dlt(x0, w.x[near]), w.dlt(y0, w.y[near])) / U / 100; }
  return { v, go: 0, len: (Math.atan2(w.dlt(w.y[cells[0]], w.y[cells[6]]), w.dlt(w.x[cells[0]], w.x[cells[6]])) * 180) / Math.PI };
}

const f = (x: number, d = 4) => x.toFixed(d);
const hulls = args.hull !== undefined ? [0, Number(args.hull)] : [0, 0.25, 0.5, 0.75];
console.log('speed in tiles a step; every body has 8 or 9 cells and drive 128; heading 0 degrees; `turned` is how far the length moved from where it was planted');
for (const h of hulls) {
  console.log(`hull ${h}`);
  for (const [name, cols, rows] of [['file of 8', 1, 8], ['2 by 4', 2, 4], ['3 by 3', 3, 3]] as const) {
    for (const deg of [0, 5, 25, 45, 90]) {
      const tilt = Math.round((deg * 1024) / 360);
      const a = tow(h, cols, rows, tilt);
      let line = `  ${name} planted at ${String(deg).padStart(2)}: speed ${f(a.v)}, goes at ${f(a.go, 0)}, length at ${f(a.len, 0)}`;
      if (h > 0 && cols === 1) { const b = tow(h, cols, rows, tilt, true); line += `   | simpler rule: speed ${f(b.v)}, goes at ${f(b.go, 0)}, length at ${f(b.len, 0)}`; }
      console.log(line);
    }
  }
}
for (const h of hulls) if (h > 0) for (const deg of [10, 45, 90]) {
  const t = finned(h, deg, true), b = finned(h, deg, false);
  console.log(`hull ${h}, file of 7 planted at ${deg}: with a cross at the tail its length ends at ${f(t.len, 0)} (its neck's speed ${f(t.v)}), at the head ${f(b.len, 0)} (speed ${f(b.v)})`);
}
console.log('turning at random (turn gene 0, turnMax 1/64), mean speed over 6000 steps, planted along the heading');
for (const h of hulls) console.log(`  hull ${h}: file of 8 ${f(tow(h, 1, 8, 0, false, 1 / 64, 6000).v)}, 2 by 4 ${f(tow(h, 2, 4, 0, false, 1 / 64, 6000).v)}, 3 by 3 ${f(tow(h, 3, 3, 0, false, 1 / 64, 6000).v)}, single ${f(tow(h, 1, 1, 0, false, 1 / 64, 6000).v)}`);
