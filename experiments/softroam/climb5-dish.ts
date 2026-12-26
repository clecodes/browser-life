/**
 * What is in kept `forms` dishes, by recipe and body: cells with one step and with more, bodies whose cells live in two ways, and hosts whose guests live otherwise than they do. It scores nothing.
 *   deno run -A --no-lock experiments/softroam/climb5-dish.ts dish.bin.gz [...]
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { mainStep } from '../../apps/lab/src/softroam/forms-view.ts';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { RECIPE_LEN, STEP_SLOTS } from '../../apps/lab/src/softroam/kernel.ts';
for (const f of Deno.args) {
  const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(f))));
  let cells = 0, many = 0, second = 0, hosts = 0, mixed = 0;
  const way = (c: number): string => mainStep(w, c).slice(0, 2).join('>');
  const bodies = new Map<number, Map<string, number>>();
  const pairs = new Map<string, number>();
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    cells++;
    let k = 0;
    for (let s = 0; s < STEP_SLOTS; s++) if (w.recipe[c * RECIPE_LEN + 3 * s + 2] > 0) k++;
    if (k > 1) many++;
    if (w.role[c] === 1) second++;
    const h = w.hostOf[c];
    if (h >= 0) { if (way(h) !== way(c)) { mixed++; const p = `${way(c)} in ${way(h)}`; pairs.set(p, (pairs.get(p) ?? 0) + 1); } continue; }
    if (w.guestN[c] > 0) hosts++;
    const b = bodies.get(w.body[c]) ?? new Map<string, number>();
    b.set(way(c), (b.get(way(c)) ?? 0) + 1);
    bodies.set(w.body[c], b);
  }
  const big = [...bodies.values()].filter((b) => [...b.values()].reduce((x, y) => x + y, 0) > 1);
  const two = new Map<string, number>();
  for (const b of big) if (b.size > 1) { const k = [...b.keys()].sort().reverse().join(' + '); two.set(k, (two.get(k) ?? 0) + [...b.values()].reduce((x, y) => x + y, 0)); }
  const top = (m: Map<string, number>): string => [...m].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k}: ${n}`).join(', ') || 'none';
  console.log(`${f.split('/').at(-1)} ${cells} cells, ${(100 * many / cells).toFixed(1)}% with two steps or more in the recipe they work by, ${second} working by the second recipe; ${big.length} bodies of two or more; cells in bodies of unlike cells: ${top(two)}; hosts ${hosts}, guests unlike their host ${mixed}: ${top(pairs)}`);
}
