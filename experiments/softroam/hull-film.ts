/**
 * Frames for the hull film (NOTE-7). `--what planted`: four bodies of eight cells put in by hand, a file end on, a two by four block end on, the
 * same block sideways and a file sideways, all swimming east with the same push; drag on at the left, off at the right. `--what grown`: the hull
 * start after `--from` steps (`--seed`, `--size`), drag on at the left, off at the right with half the push, so both go at about one speed. Frames are numbered PNGs in `--out`.
 *
 *   deno run -A --no-lock experiments/softroam/hull-film.ts --what planted --out runs/hull/frames-planted
 */
import { mkdirSync } from 'node:fs';
import { defaultSoftRoamConfig, planEntry, SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { foundSoftRoam, paintSoftRoam, SoftPaintMemory } from '../../apps/lab/src/softroam/view.ts';
import { writePng } from '../bodies/png.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const planted = args.what !== 'grown', out = args.out ?? 'runs/hull/frames';
const seed = Number(args.seed ?? 1), from = Number(args.from ?? 0), steps = Number(args.steps ?? 640), every = Number(args.every ?? 2);
const scale = planted ? 14 : 6, size = planted ? 40 : Number(args.size ?? 128), U = SOFT_U;
type Priv = { allocate(): number; labelHi: number; place(c: number, x: number, y: number, g: readonly number[], f: number, s: number, p: number): void; braceNew(c: number, m: number): void; buildOffsets(): void; rebuildLive(): void; labelBodies(): void };

function plantedWorld(hull: number): SoftRoamWorld {
  const w = new SoftRoamWorld({ ...defaultSoftRoamConfig(), size, matter: 20_000, maxCells: 64, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveCost: 0, life: undefined, turnMax: 0, thrustMax: 240, ...(hull > 0 ? { hull } : {}) });
  const p = w as unknown as Priv;
  const rest = w.addPlan(Array.from({ length: 16 }, (_, m) => planEntry(8, 0, m)));
  const all: number[] = [];
  [[8, 1, 5], [4, 2, 12], [2, 4, 21], [1, 8, 32]].forEach(([along, across, y], k) => {
    const cells: number[] = [];
    for (let c = 0; c < across; c++) for (let r = 0; r < along; r++) {
      const s = p.allocate();
      p.place(s, Math.round((10 + r - along + 1) * U), Math.round((y + c - (across - 1) / 2) * U), [0, 128, 0, 0, 0], [6, 7, 9, 11][k], 100, rest);
      w.reservoir -= 100;
      w.heading[s] = 0; w.gx[s] = r; w.gy[s] = c;
      w.mother[s] = r > 0 ? cells[cells.length - 1] : c > 0 ? cells[(c - 1) * along] : -1;
      cells.push(s); all.push(s);
    }
  });
  p.rebuildLive(); p.labelBodies(); p.buildOffsets();
  for (const s of all) if (w.mother[s] >= 0) p.braceNew(s, w.mother[s]);
  return w;
}

const worlds = [0.5, 0].map((hull) => (planted ? plantedWorld(hull) : foundSoftRoam({ seed, size, start: 'hull', hull, ...(hull === 0 ? { overrides: { thrustMax: 240 } } : {}) })));
for (const w of worlds) w.advance(from);
const mem = worlds.map(() => new SoftPaintMemory());
const side = size * scale, gap = 8, W = side * 2 + gap;
mkdirSync(out, { recursive: true });
let n = 0;
for (let s = 0; s <= steps; s++) {
  const draw = s % every === 0;
  const px = new Uint8ClampedArray(W * side * 4).fill(255);
  worlds.forEach((w, i) => {
    if (s > 0) w.stepOnce();
    const one = new Uint8ClampedArray(side * side * 4);
    paintSoftRoam(w, 'garden', scale, 1, one, mem[i]);
    if (draw) for (let y = 0; y < side; y++) px.set(one.subarray(y * side * 4, (y + 1) * side * 4), (y * W + i * (side + gap)) * 4);
  });
  if (draw) writePng(`${out}/${String(n++).padStart(5, '0')}.png`, W, side, px as unknown as Uint8Array);
}
console.log(`${n} frames, ${W} by ${side}`);
