/**
 * Rim or spot? For the drops alive at the end of each run, measure on the bench (one drop alone, bent light):
 * the drop as it is, its rim with the founder's spot place, and the founder's rim with its spot place.
 * Reads the end snapshot in seed-<n>.json and control-seed-<n>.json. Prints only.
 *
 *   deno run -A --no-lock experiments/lens/split.ts [seeds, default 1,2,3,4]
 */
import { founderGenome, type Genome, type LensConfig } from '../../apps/lab/src/lens/kernel.ts';
import { bench, middle } from './_measure.ts';

const DIR = 'runs/ideas-2026-12-24/lens';
const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);
const founder = founderGenome();
const n = (v: number) => v.toFixed(1);
console.log('| Run | Drops as they are | Their rim, founder\'s spot place | Founder\'s rim, their spot place | Founder | Commonest: pieces, spot place |');
console.log('|---|---|---|---|---|---|');
for (const [name, file] of [['run', 'seed'], ['control', 'control-seed']]) for (const s of seeds) {
  let run: { settings: LensConfig; snapshots: { step: number; drops: Genome[] }[] };
  try { run = JSON.parse(Deno.readTextFileSync(`${DIR}/${file}-${s}.json`)); } catch { console.log(`| ${name} ${s} | no file |`); continue; }
  const measure = bench(run.settings), per = (g: Genome) => { const c = measure(g); return c.bent / c.casts; };
  const drops = run.snapshots[run.snapshots.length - 1].drops;
  const kinds = new Map<string, { g: Genome; count: number }>();
  for (const d of drops) { const k = `${d.rim.join(',')}|${d.sx},${d.sy}`, e = kinds.get(k); if (e) e.count++; else kinds.set(k, { g: d, count: 1 }); }
  const top = [...kinds.values()].sort((a, b) => b.count - a.count)[0].g;
  const whole = middle(drops.map((d) => per({ rim: d.rim, sx: d.sx, sy: d.sy })));
  const rimOnly = middle(drops.map((d) => per({ rim: d.rim, sx: founder.sx, sy: founder.sy })));
  const spotOnly = middle(drops.map((d) => per({ rim: founder.rim, sx: d.sx, sy: d.sy })));
  console.log(`| ${name} ${s} | ${n(whole)} | ${n(rimOnly)} | ${n(spotOnly)} | ${n(per(founder))} | ${top.rim.length} pieces (${top.rim.join(' ')}), ${top.sx} across, ${top.sy} down |`);
}
