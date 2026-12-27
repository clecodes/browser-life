/**
 * Do cells that hold others come to live joined in bodies? From a kept dish (--from) or from the founders (--seed), with --ov: a probe for climb 2, scores nothing.
 *   deno run -A --no-lock experiments/softroam/eukaryote-bodies.ts --from kept.bin [--steps 20000] [--every 5000] [--ov '{"planMut":0.05}'] [--seed n]
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { innerCensus } from '../../apps/lab/src/softroam/inner.ts';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const ov = JSON.parse(a.ov ?? '{}');
const w = a.from ? wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { ...ov, ...(a.seed ? { seed: Number(a.seed) } : {}) }).world : foundSoftRoam({ seed: Number(a.seed), start: 'inner', overrides: ov });
if (w.cfg.seed > 12) throw new Error('only seeds 1 to 12');
const end = w.step + Number(a.steps ?? 20000);
const out: string[] = [`${a.from?.split('/').at(-1) ?? ''} seed ${w.cfg.seed} ${a.ov ?? ''}`];
while (w.step < end) {
  w.stepOnce();
  if (w.step % Number(a.every ?? 5000) !== 0) continue;
  const by = new Map<number, number[]>();
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) { const l = by.get(w.body[c]); if (l) l.push(c); else by.set(w.body[c], [c]); }
  const bins = [0, 0, 0, 0, 0]; let inBody = 0, holdIn = 0, holdAll = 0, big = 0;
  const plans = new Map<number, number>();
  for (const l of by.values()) {
    const n = l.length; bins[n === 1 ? 0 : n < 4 ? 1 : n < 8 ? 2 : n < 16 ? 3 : 4]++;
    big = Math.max(big, n);
    for (const c of l) { const h = w.guestN[c] > 0 ? 1 : 0; holdAll += h; if (n > 1) { inBody++; holdIn += h; } plans.set(w.pid[c], (plans.get(w.pid[c]) ?? 0) + 1); }
  }
  const c = innerCensus(w), top = [...plans.values()].sort((x, y) => y - x).slice(0, 3).join(',');
  out.push(`  ${String(w.step).padStart(6)} outer ${c.outer} guests ${c.guests} two ${c.twoKinds} | bodies 1/2-3/4-7/8-15/16+: ${bins.join('/')} largest ${big} | outer cells in bodies ${inBody}, holding others ${holdIn} of ${holdAll} | plans ${plans.size} top ${top} | res ${w.census().residual} host ${c.host.map((x) => x.toFixed(0)).join('.')}`);
}
console.log(out.join('\n'));
