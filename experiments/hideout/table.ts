/**
 * The note's table, from the saved full runs and their controls.
 *
 *   deno run -A --no-lock experiments/hideout/table.ts [prefix]
 *
 * With a prefix (for example rough-) it reads <prefix>seed-<n>.json and <prefix>control-seed-<n>.json instead.
 *
 * Reads runs/ideas-2026-12-24/hideout/seed-<n>.json and control-seed-<n>.json for seeds 1 to 4 and prints, for each,
 * the readouts at the start and at the end. Numbers at the end are means over the last five points of the series
 * (the last tenth of the run), so one lucky look does not carry the table. See readouts.ts for what each means.
 */
import { HideoutWorld } from '../../apps/lab/src/hideout/kernel.ts';
import { type Point, unlike } from './readouts.ts';

const prefix = Deno.args[0] ?? "";
const dir = new URL('../../runs/ideas-2026-12-24/hideout/', import.meta.url);
const mean = (a: number[]) => Math.round(a.reduce((n, v) => n + v, 0) / a.length);
const rows: string[] = [];
const head = '| Seed | Run | Hidden animals, start to end | Hidden if the ground is moved | Skin unlike ground, of 1,000 pixels: left, middle, right band (start) | Caught per 1,000 strikes (blind eye) | Fresh eye: home, away | Skins alive | Skin area | Births |';
for (const seed of [1, 2, 3, 4]) {
  for (const kind of ['seed', 'control-seed']) {
    let run;
    try { run = JSON.parse(await Deno.readTextFile(new URL(`${prefix}${kind}-${seed}.json`, dir))); } catch { rows.push(`| ${seed} | ${kind} | missing |`); continue; }
    const series: Point[] = run.series, first = series[0], last = series.slice(-5);
    const end = <K extends keyof Point>(k: K) => mean(last.map((p) => p[k] as number));
    const band = (b: number) => `${mean(last.map((p) => p.onGround[b].unlike ?? NaN))} (${first.onGround[b].unlike})`;
    const hiddenBand = [0, 1, 2].map((b) => mean(last.map((p) => p.onGround[b].hidden))).join(', ');
    rows.push(`| ${seed} | ${kind === 'seed' ? 'the eye\'s catch dies' : 'control: a random animal dies'} | ${first.hiddenHome} to ${end('hiddenHome')} of ${end('animals')} (by band ${hiddenBand}) | ${end('hiddenAway')} | ${band(0)}, ${band(1)}, ${band(2)} | ${end('caughtPer1000')} (${end('blindPer1000')}) | ${end('freshHome')}, ${end('freshAway')} | ${end('skins')} | ${end('area')} | ${series.at(-1)!.births} |`);
    if (run.census.residual !== 0) throw new Error('a run with a residual');
    console.error(`${kind}-${seed}: ${run.steps} steps in ${run.seconds} s, digest ${run.digest}, settings ground ${run.settings.ground} minSkin ${run.settings.minSkin} control ${run.settings.control}`);
  }
}
console.log(head);
console.log(`|${'---|'.repeat(10)}`);
for (const r of rows) console.log(r);

// Part two: the same readout recomputed from the saved snapshots with the corrected rules (see unlike() in readouts.ts):
// only animals wholly inside a band, only slides that stay inside it. For each band: slid (as seated), animals counted.
console.log('\nRecomputed from the first and last snapshots, corrected readout. Each band: best slide (as seated) [animals counted]');
console.log('| Seed | Run | Founders: left, middle, right | End: left, middle, right | End with the ground moved one band along | End, hidden as seated |');
console.log(`|${'---|'.repeat(6)}`);
for (const seed of [1, 2, 3, 4]) for (const kind of ['seed', 'control-seed']) {
  let run;
  try { run = JSON.parse(await Deno.readTextFile(new URL(`${prefix}${kind}-${seed}.json`, dir))); } catch { continue; }
  const bands = (w: HideoutWorld) => [0, 1, 2].map((b) => { const u = unlike(w, b); return `${u.unlike} (${u.seated}) [${u.counted}]`; }).join(', ');
  const start = HideoutWorld.restore(run.snapshots[0]), end = HideoutWorld.restore(run.snapshots.at(-1));
  const moved = HideoutWorld.restore(run.snapshots.at(-1));
  moved.setLayout(1);
  console.log(`| ${seed} | ${kind === 'seed' ? 'run' : 'control'} | ${bands(start)} | ${bands(end)} | ${bands(moved)} | ${unlike(end).hidden} |`);
}
