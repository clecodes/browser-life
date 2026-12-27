/**
 * One full run of one sheet from founders.
 *
 *   deno run -A --no-lock experiments/jigsaw/look.ts <seed> <sweeps> [--control] [--tag=name] [settings as JSON]
 *
 * The runs in the note: look.ts <seed> 600000 '{"kill":16,"pullHi":400}', the same with --control, and the same with
 * --tag=nocopy and "mut":0 added. Without settings it runs the kernel's defaults, which are not the chosen setting.
 *
 * Writes runs/ideas-2026-12-24/jigsaw/seed-<n>.json (or control-seed-<n>.json; a tag goes in front of the name, and a
 * run of under 100,000 sweeps with no tag is filed as smoke-seed-<n>.json): the settings, about 50 readings, the
 * final digest, and saved sheets: two early ones (sweeps 249 and 1,999) and six evenly spaced, the last of them one
 * sweep before the end. By sweep 1,999 the straight founding borders have settled into pebbles and about one table
 * entry in twenty has changed, so that sheet is the "first sheet" the later ones are set beside. Every reading and every saved sheet is taken one sweep before a pull, when the last wound has had its time
 * to close, so a gap is never counted as a border.
 *
 * The readings that carry the claim:
 *   tear     the cheapest route's length in per cent of the side, averaged over eight fixed pulls (both directions,
 *            four seams). It is a pure reading of the sheet: no pull is made and nothing dies for it.
 *   edge     the middle cell's edge length over that of a square of its area. A pebble is about 1.2.
 * Beside them: cells, their smallest, middle and largest size, any gap still open, middle generation, pulls opened since the last reading, share of table entries that are not
 * "hold", and the average table. The table and the generation cannot make `tear` or `edge` move by themselves; they are
 * there to tell an inherited change from one that is not.
 *
 * Throws if the count of pixels and flesh is ever out, checked at every pull.
 */
import { JigsawWorld, type Snapshot } from '../../apps/lab/src/jigsaw/kernel.ts';
import { changed, edges, generation, meanTable, routes, showTable, strength } from '../../apps/lab/src/jigsaw/readout.ts';

const flags = Deno.args.filter((a) => a.startsWith('--')), rest = Deno.args.filter((a) => !a.startsWith('--'));
const seed = Number(rest[0]), sweeps = Number(rest[1]), control = flags.includes('--control');
const w = new JigsawWorld({ ...JSON.parse(rest[2] ?? '{}'), seed, control });
const E = w.cfg.tearEvery;
// Whole pulls only, and long enough to hold the baseline reading, so no reading or saved sheet can fall outside the run.
if (!(seed > 0) || !(sweeps >= 2000) || sweeps % E || E > 250) throw new Error('look.ts <seed> <sweeps: at least 2000, a multiple of tearEvery> [--control] [settings as JSON]');
/** The sweep just before the pull nearest to `t`. */
const before = (t: number) => Math.max(E, Math.round(t / E) * E) - 1;
const readAt = new Set(Array.from({ length: 50 }, (_, k) => before(((k + 1) * sweeps) / 50)));
const saveAt = new Set([before(250), before(2000), ...Array.from({ length: 6 }, (_, k) => before(((k + 1) * sweeps) / 6))]);
// Early readings: the founding sheet, then five close together, so that one open wound cannot cost the run its baseline.
for (const t of [250, 2000, 2500, 3000, 4000, 5000]) readAt.add(before(t));

interface Reading { step: number; cells: number; gap: number; none: number; sizes: number[]; tear: number; least: number; routes: number[]; edge: number; generation: number; opened: number; pulls: number; deaths: number; births: number; changed: number; table: number[] }
const series: Reading[] = [], sheets: Snapshot[] = [];
let was = { opened: 0, tears: 0 };
// A run too short to be a real one is filed as "smoke", so that trying the tool can never replace a full run's file.
const tag = flags.find((f) => f.startsWith('--tag='))?.slice(6).replace(/[^a-z0-9]/g, '') ?? (sweeps < 100_000 ? 'smoke' : '');
const name = `${tag ? `${tag}-` : ''}${control ? 'control-' : ''}seed-${seed}`;
const t0 = performance.now();
console.log(`${name}: ${sweeps} sweeps, ${JSON.stringify(w.cfg)}`);
while (w.step < sweeps) {
  w.stepOnce();
  if (w.step % E === 0 && w.census().residual) throw new Error(`the count is out at sweep ${w.step}: ${JSON.stringify(w.census())}`);
  if (readAt.has(w.step)) {
    const c = w.census(), s = strength(w), table = meanTable(w).map((v) => Math.round(v * 100) / 100);
    if (c.residual) throw new Error(`the count is out at sweep ${w.step}`);
    const sz = w.ids().map((id) => w.size[id]).sort((p, q) => p - q);
    const r: Reading = { step: w.step, cells: c.cells, gap: c.gap, none: s.none, sizes: [sz[0], sz[sz.length >> 1], sz[sz.length - 1]], tear: Math.round(s.mean * 10) / 10, least: Math.round(s.least * 10) / 10, routes: routes(w), edge: Math.round(edges(w).middle * 1000) / 1000, generation: generation(w), opened: w.opened - was.opened, pulls: w.tears - was.tears, deaths: w.deaths, births: w.births, changed: Math.round(changed(w) * 1000) / 1000, table };
    was = { opened: w.opened, tears: w.tears };
    series.push(r);
    console.log(`${String(r.step + 1).padStart(7)}: tear ${r.tear.toFixed(0)} (least ${r.least.toFixed(0)}) edge ${r.edge.toFixed(2)} cells ${r.cells} generation ${r.generation} opened ${r.opened}/${r.pulls} gap ${c.gap} changed ${r.changed.toFixed(2)} table ${showTable(table)}`);
  }
  if (saveAt.has(w.step)) sheets.push(w.snapshot());
}
const c = w.census();
if (c.residual) throw new Error('the count is out at the end');
const out = { name, seed, control, sweeps, settings: w.cfg, series, final: { step: w.step, digest: w.digest(), census: c, opened: w.opened, pulls: w.tears, deaths: w.deaths, births: w.births }, sheets };
await Deno.mkdir('runs/ideas-2026-12-24/jigsaw', { recursive: true });
await Deno.writeTextFile(`runs/ideas-2026-12-24/jigsaw/${name}.json`, JSON.stringify(out));
// The baseline is the reading at sweep 1,999, after the founding borders have settled, and never the first one (if a
// wound is open then, the next early reading without one, up to sweep 4,999). The end
// is the average of the last five readings. Readings taken with a wound still open or a route missing are left out of
// both and counted, because a gap edge is not a border between two cells.
const clean = series.filter((r) => r.gap === 0 && r.none === 0);
const base = clean.find((r) => r.step >= before(2000) && r.step <= before(5000)), tail = clean.filter((r) => r.step > sweeps * 0.85).slice(-5);
const avg = (k: 'tear' | 'edge') => tail.reduce((a, r) => a + r[k], 0) / tail.length;
if (!base || !tail.length) console.log(`RESULT ${name}: too wounded for a baseline by sweep 5,000 and an end; digest ${w.digest()}`);
else console.log(`RESULT ${name}: tear ${base.tear.toFixed(0)} at sweep ${base.step + 1} -> ${avg('tear').toFixed(0)} over the last ${tail.length} readings (from sweep ${tail[0].step + 1}), edge ${base.edge.toFixed(2)} -> ${avg('edge').toFixed(2)}, generation ${series[series.length - 1].generation}, opened ${w.opened} of ${w.tears}, ${series.length - clean.length} of ${series.length} readings left out, digest ${w.digest()}, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
