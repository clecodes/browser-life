/**
 * One desert at full length, looked at every four sweeps by the observer (observe.ts), which finds heaps and follows
 * them by overlap. The world itself knows no dune.
 *
 *   deno run -A --no-lock experiments/barchan/look.ts <seed> <steps> [--control] [settings as JSON]
 *
 * Writes runs/ideas-2026-12-24/barchan/seed-<n>.json (or control-seed-<n>.json): the settings, about 50 points of the
 * readouts, the final digest and six snapshots, the last at the end. Throws if a look ever finds the grain count changed.
 * The step count is rounded down to a whole number of looks (a look is four sweeps); the file records the count run.
 * `--out <name>` writes <name>.json instead. A run of fewer than six looks is a smoke run and writes smoke-seed-<n>.json.
 */
import { BarchanWorld, packSnapshot, type PackedSnapshot } from '../../apps/lab/src/barchan/kernel.ts';
import { byBuild, commonestTop } from '../../apps/lab/src/barchan/observe.ts';
import { line, LOOK_SWEEPS, type Point, Watcher } from './_measure.ts';

const args = [...Deno.args];
const flag = (name: string) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const option = (name: string) => { const i = args.indexOf(name); if (i < 0) return null; return args.splice(i, 2)[1]!; };
const control = flag('--control');
const out = option('--out');
const seed = Number(args[0]), steps = Number(args[1]);
if (!Number.isInteger(seed) || !Number.isInteger(steps) || steps <= 0) throw new Error('usage: look.ts <seed> <steps> [--control] [settings as JSON]');
const w = new BarchanWorld({ ...JSON.parse(args[2] ?? '{}'), seed, copyFrom: control ? 'elsewhere' : 'touching' });
// The run is a whole number of looks: the step count asked for is rounded down, and the count run is what is recorded.
// A run too short for six looks is a smoke run: it looks six times anyway, its speeds mean nothing, and it is written
// to smoke-... so that it can never be taken for a real run.
const smoke = steps < 6 * LOOK_SWEEPS * w.cells;
const every = smoke ? Math.max(1, Math.floor(steps / 6)) : LOOK_SWEEPS * w.cells;
const looks = Math.floor(steps / every);
const watcher = new Watcher(w);
const series: Point[] = [];
const snapshots: PackedSnapshot[] = [];
// Every time the build that most heaps are made of changes, at any look: when, which build, which crust, how many heaps.
const turns: { sweeps: number; build: string; crust: number; heaps: number; of: number }[] = [];
let ruling = '';
const started = Date.now();
console.log(`seed ${seed}${control ? ' (knock-out)' : ''}, ${steps} steps, ${JSON.stringify(w.cfg)}`);
for (let k = 1; k <= looks; k++) {
  w.run(every);
  const found = watcher.look();
  const tally = new Map<string, number>();
  for (const d of Object.entries(byBuild(found.heaps))) if (d[0] !== 'mixed' && d[0] !== 'bare') tally.set(d[0], d[1].heaps);
  const top = [...tally].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  if (top && top[0] !== ruling) { ruling = top[0]; turns.push({ sweeps: Math.round(w.step / w.cells), build: ruling, crust: commonestTop(found.heaps), heaps: top[1], of: found.heaps.length }); }
  // About 50 points and six snapshots, evenly spaced, each ending at the end.
  if (Math.floor((k * 50) / looks) !== Math.floor(((k - 1) * 50) / looks)) { const p = watcher.point(); series.push(p); console.log(line(p)); }
  if (Math.floor((k * 6) / looks) !== Math.floor(((k - 1) * 6) / looks)) snapshots.push(packSnapshot(w.snapshot()));
}
const dir = 'runs/ideas-2026-12-24/barchan';
await Deno.mkdir(dir, { recursive: true });
const file = `${dir}/${out ?? `${smoke ? 'smoke-' : ''}${control ? 'control-' : ''}seed-${seed}`}.json`;
const tallies = { hops: w.hops, slides: w.slides, rubs: w.rubs, copies: w.copies, slips: w.slips, misses: w.misses };
await Deno.writeTextFile(file, JSON.stringify({ seed, control, smoke, asked: steps, steps: w.step, sweeps: w.step / w.cells, settings: w.cfg, census: w.census(), tallies, digest: w.digest(), seconds: Math.round((Date.now() - started) / 1000), turns, series, snapshots }));
console.log(`turns: ${turns.map((t) => `${t.sweeps}:${t.build}`).join(' ')}`);
console.log(`digest ${w.digest()}, ${JSON.stringify(tallies)}, ${Math.round((Date.now() - started) / 1000)} s, wrote ${file}`);
