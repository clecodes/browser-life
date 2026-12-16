// Fold world: validity check of saved snapshots. No wall bond may properly cross another, and every grain must lie
// inside a wall loop if it started inside one (reported as grains outside every loop).
//   deno run -A --no-lock tools/fold/check.ts <files.fsnap ...>
import { decodeSnapshot } from "../../apps/lab/src/fold/snapshot-io.ts";
import { findLoops, grainGrid, grainsOf } from "../../apps/lab/src/fold/measure.ts";
import { A, B, W } from "../../apps/lab/src/fold/types.ts";
let bad = 0;
for (const f of Deno.args) {
  const s = decodeSnapshot(Deno.readFileSync(f)), segs: number[] = [];
  for (let i = 0; i < s.n; i++) if (s.mat[i] === W && s.next[i] >= 0) segs.push(i);
  const cell = 4, gw = Math.ceil(s.W / cell), buckets = new Map<number, number[]>();
  for (const i of segs) { const j = s.next[i], cx = Math.floor((s.x[i] + s.x[j]) / 2 / cell), cy = Math.floor((s.y[i] + s.y[j]) / 2 / cell), k = cy * gw + cx; (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(i); }
  const orient = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  let cross = 0;
  for (const i of segs) {
    const j = s.next[i], cx = Math.floor((s.x[i] + s.x[j]) / 2 / cell), cy = Math.floor((s.y[i] + s.y[j]) / 2 / cell);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const u of buckets.get((cy + dy) * gw + cx + dx) ?? []) {
      if (u <= i) continue; const v = s.next[u]; if (u === j || v === i || u === i) continue;
      const d1 = orient(s.x[i], s.y[i], s.x[j], s.y[j], s.x[u], s.y[u]), d2 = orient(s.x[i], s.y[i], s.x[j], s.y[j], s.x[v], s.y[v]);
      const d3 = orient(s.x[u], s.y[u], s.x[v], s.y[v], s.x[i], s.y[i]), d4 = orient(s.x[u], s.y[u], s.x[v], s.y[v], s.x[j], s.y[j]);
      if (d1 * d2 < 0 && d3 * d4 < 0) cross++;
    }
  }
  const loops = findLoops(s), grid = grainGrid(s); let inside = 0, grains = 0;
  for (let i = 0; i < s.n; i++) if (s.mat[i] === A || s.mat[i] === B) grains++;
  for (const L of loops) inside += grainsOf(s, L, grid).length;
  if (cross || inside !== grains) bad++;
  console.log(f.split("/").slice(-2).join("/"), "bonds", segs.length, "crossings", cross, "loops", loops.length, "grains", grains, "inside", inside);
}
Deno.exit(bad ? 1 : 0);
