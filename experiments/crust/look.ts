/**
 * A look at the crust world (apps/lab/src/crust/kernel.ts): one world a call, one JSON row out.
 *
 *   node --experimental-strip-types experiments/crust/look.ts seed=1 mut=0.02 steps=30000 label=errors
 *   (bun or `deno run -A --no-lock` run it too)
 *
 * Any key of CrustConfig can be set as key=value; unnamed ones are the kernel's defaults, except mut, which must be given.
 * series=1000 adds the poorest sixth's shares every so many steps. The run stops if matter is ever off (looked at every 500 steps and at the end).
 */

import process from 'node:process';
import { type CrustConfig, CrustWorld, defaultCrustConfig } from '../../apps/lab/src/crust/kernel.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const cfg = defaultCrustConfig() as unknown as Record<string, unknown>;
if (args.mut === undefined) throw new Error('say mut=0 or mut=0.02');
for (const [k, v] of Object.entries(args)) {
  if (['steps', 'label', 'series'].includes(k)) continue;
  if (!(k in cfg)) throw new Error(`unknown setting ${k}`);
  cfg[k] = typeof cfg[k] === 'number' ? Number(v) : v;
}
const steps = Number(args.steps ?? 30000);
const every = Number(args.series ?? 0);
const w = new CrustWorld(cfg as unknown as CrustConfig);
const share = (x: number, tiles: number) => Math.round((1000 * x) / tiles) / 10;
const series: number[][] = [];
for (;;) {
  const c = w.census();
  if (c.residualC !== 0 || c.residualM !== 0) throw new Error(`matter is off at step ${c.step}: ${c.residualC}, ${c.residualM}`);
  if (every > 0 && c.step % every === 0) { const p = c.bands[5]; series.push([c.step, share(p.kinds[0], p.tiles), share(p.kinds[1] + p.kinds[2], p.tiles)]); }
  if (c.step >= steps) {
    // For each sixth, rich to poor: percent of its tiles held by plain cells, then by one-job cells.
    const bands = c.bands.map((b) => [share(b.kinds[0], b.tiles), share(b.kinds[1] + b.kinds[2], b.tiles)]);
    console.log(JSON.stringify({ label: args.label ?? '', seed: w.cfg.seed, step: c.step, cells: c.cells, kinds: c.kinds, bands, divisions: c.divisions, deaths: c.deaths, digest: w.digest(), args: process.argv.slice(2).join(' '), ...(every > 0 ? { series } : {}) }));
    break;
  }
  w.advance(Math.min(500, steps - c.step));
}
