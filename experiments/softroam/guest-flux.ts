/**
 * The balance of inner cells in a grown dish, untouched but for --ov. Scores nothing (climb 4, docs/eukaryote-2026-12-25/PRINCIPLES.md).
 * Over --steps steps (copy errors off): mean guests, and per 1,000 steps how many came in by swallowing, were born inside, died inside and were let out;
 * then births inside for each loss (above 1, the inner line grows by itself; below 1, it lasts only while new cells are swallowed).
 *   deno run -A --no-lock experiments/softroam/guest-flux.ts --from kept.bin [--steps 5000] [--ov '{...}']
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { jobMut: 0, planMut: 0, traitMut: 0, mut: 0, ...JSON.parse(a.ov ?? '{}') });
if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
const steps = Number(a.steps ?? 5000);
if (steps % 100 !== 0) throw new Error('--steps in hundreds');
const half = steps / 2;
const at = (): number[] => [w.swallowed, w.innerBirths, w.innerDeaths, w.freed];
let from = at();
for (let part = 0; part < 2; part++) {
  let sumG = 0, sumO = 0, inh = 0;
  for (let i = 0; i < half; i++) {
    w.stepOnce();
    if (i % 50 !== 0) continue;
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) { if (w.hostOf[c] >= 0) { sumG++; if (w.inBorn[c]) inh++; } else sumO++; }
  }
  const n = half / 50;
  const now = at();
  const d = now.map((x, i) => ((x - from[i]) * 1000) / half);
  from = now;
  console.log(`${a.from.split('/').at(-1)} ${a.ov ?? ''} steps ${part * half}-${(part + 1) * half} | outer ${(sumO / n).toFixed(0)} guests ${(sumG / n).toFixed(0)} born inside ${(inh / n).toFixed(0)} | per 1000 steps: swallowed ${d[0].toFixed(0)} born inside ${d[1].toFixed(0)} died inside ${d[2].toFixed(0)} let out ${d[3].toFixed(0)} | births per loss ${d[2] + d[3] > 0 ? (d[1] / (d[2] + d[3])).toFixed(2) : '-'} | residual ${w.census().residual}`);
}
