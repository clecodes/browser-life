/** Pictures of a kept dish: the richest window (`--tiles`, default 14) at 1100 px and the whole dish beside it. --from kept.bin --out pic.png [--joined 1: centre on the cell of the largest body that holds most] */
import { gunzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { paintInner, richestWindow, wholeDish } from '../../apps/lab/src/softroam/inner-view.ts';
import { encodePng } from '../bodies/png.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))));
const px = Float32Array.from(w.x, (v) => v / 1024), py = Float32Array.from(w.y, (v) => v / 1024), grow = new Float32Array(w.cap).fill(1);
const side = 1100, tiles = Number(a.tiles ?? 14);
let win = richestWindow(w, px, py, tiles, side);
if (a.joined) {
  // The window with most cells that are joined and hold others.
  const good: number[] = [];
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0 && w.guestN[c] > 0 && w.bodySize[w.body[c]] > 1) good.push(c);
  const d = (p: number, q: number): number => { const v = Math.abs(p - q) % w.size; return Math.min(v, w.size - v); };
  let best = -1;
  for (const c of good) { const n = good.filter((o) => d(px[c], px[o]) < tiles / 2 && d(py[c], py[o]) < tiles / 2).length; if (n > best) { best = n; win = { ...win, cx: px[c], cy: py[c] }; } }
}
const both = new Uint8Array(side * 2 * side * 4);
for (const [i, v] of [win, wholeDish(w, side)].entries()) {
  const out = new Uint8Array(side * side * 4);
  paintInner(w, px, py, grow, v, out);
  for (let y = 0; y < side; y++) both.set(out.subarray(y * side * 4, (y + 1) * side * 4), (y * side * 2 + i * side) * 4);
}
mkdirSync(dirname(a.out), { recursive: true });
writeFileSync(a.out, encodePng(side * 2, side, both));
console.log(a.out);
