/**
 * Runs one `forms` world from identical founders and prints how it lives every --report steps: cells, matter by form, and what cells work at by their recipes. A probe: it scores nothing
 * and names no chain (rung4-reading.ts does, from matter that moved).
 *   deno run -A --no-lock experiments/softroam/forms-run.ts --seed 1 --steps 60000 [--table six] [--report 10000] [--ov '{...}'] [--keep dish.bin]
 */
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FORMS2_WORLD, FORMS_WORLD } from '../../apps/lab/src/softroam/inner.ts';
import { keepWorld } from '../../apps/lab/src/softroam/keep.ts';
import { RECIPE_LEN, STEP_SLOTS } from '../../apps/lab/src/softroam/kernel.ts';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const seed = Number(a.seed ?? 1), steps = Number(a.steps ?? 60000), report = Number(a.report ?? 10000);
if (!(seed >= 1 && seed <= 12)) throw new Error('seeds 1 to 4 (5 to 12 to look)');
if ('seed' in JSON.parse(a.ov ?? '{}')) throw new Error('--ov may not set the seed');
if (steps % report !== 0) throw new Error('--steps is a whole number of reports');
const w = foundSoftRoam({ seed, start: 'inner', overrides: { ...(a.table === 'two' ? FORMS2_WORLD : FORMS_WORLD), ...JSON.parse(a.ov ?? '{}') } });
const t0 = performance.now();
let bad = 0, low = Infinity;
let was = { l: 0, w: 0, f: 0, b: 0, d: 0 };
for (let s = report; s <= steps; s += report) {
  while (w.step < s) { w.stepOnce(); if (w.step % 500 === 0 && w.census().residual !== 0) bad++; }
  let outer = 0, guests = 0, joined = 0, hosts = 0, swim = 0, two = 0;
  const ways = new Map<string, number>();
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    if (w.hostOf[c] >= 0) guests++; else { outer++; if (w.bodySize[w.body[c]] > 1) joined++; if (w.guestN[c] > 0) hosts++; }
    const o = c * RECIPE_LEN; let best = -1, n = 0;
    for (let k = 0; k < STEP_SLOTS; k++) { if (w.recipe[o + 3 * k + 2] > 0) n++; if (w.recipe[o + 3 * k + 2] > (best < 0 ? 0 : w.recipe[best + 2])) best = o + 3 * k; }
    swim += w.recipe[o + 3 * STEP_SLOTS]; if (n > 1) two++;
    const name = best < 0 ? 'none' : `${w.recipe[best] === w.table!.top ? 'L' : w.recipe[best]}>${w.recipe[best + 1]}${w.hostOf[c] >= 0 ? 'i' : ''}`;
    ways.set(name, (ways.get(name) ?? 0) + 1);
  }
  if (s > steps / 2) low = Math.min(low, outer);
  const ground = Array.from({ length: w.formN }, (_, f) => { let n = 0; for (let i = f; i < w.lying.length; i += w.formN) n += w.lying[i]; return n; });
  const now = { l: w.lightIncome, w: w.worked, f: w.faded, b: w.bonded, d: w.digested };
  const per = (k: keyof typeof now): string => ((now[k] - was[k]) / report).toFixed(0);
  const cells = outer + guests;
  console.log(`s${seed} ${String(s).padStart(6)} outer ${outer} joined ${joined} hosts ${hosts} guests ${guests} | spent ${w.reservoir} ground 1..${w.formN}: ${ground.join(' ')} | a step: lit ${per('l')} worked ${per('w')} faded ${per('f')} along bonds ${per('b')} digested ${per('d')} | two steps or more ${(100 * two / (cells || 1)).toFixed(0)}% swim ${(swim / (cells || 1)).toFixed(1)}`);
  console.log('      ', [...ways].sort((p, q) => q[1] - p[1]).slice(0, 14).map(([k, v]) => `${k} ${v}`).join(', '));
  was = now;
  if (cells === 0) break;
}
if (a.keep) { mkdirSync(dirname(a.keep), { recursive: true }); writeFileSync(a.keep, gzipSync(keepWorld(w), { level: 9 })); }
console.log(`END s${seed} ${a.table ?? 'six'} ${a.ov ?? ''} step ${w.step} fewest outer in the later half ${low === Infinity ? 0 : low} bad residuals ${bad}; ${Math.round((w.step / (performance.now() - t0)) * 1000)} steps/s`);
