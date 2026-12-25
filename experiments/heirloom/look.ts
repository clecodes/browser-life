/**
 * One full run of a Heirloom tank.
 *
 *   deno run -A --no-lock experiments/heirloom/look.ts <seed> <steps> [--control] [settings as JSON]
 *
 * Writes runs/ideas-2026-12-24/heirloom/seed-<n>.json (or control-seed-<n>.json): the settings, about 50 readouts,
 * the final digest, and a snapshot at every readout and at the end. (The first version kept six snapshots. Every
 * tank of the full runs died out, two of them before the first of the six, so there was nothing to draw.) Flesh and
 * clay are counted after every step, and the run stops if either total is off by one unit. A run stops when the last
 * animal dies.
 */
import { HeirloomWorld, type Snapshot } from '../../apps/lab/src/heirloom/kernel.ts';
import { type Readout, readout } from '../../apps/lab/src/heirloom/measure.ts';

const args = Deno.args.filter((a) => a !== '--control');
const control = Deno.args.includes('--control');
const seed = Number(args[0]), steps = Number(args[1]);
if (!Number.isInteger(seed) || !Number.isInteger(steps) || steps < 60) throw new Error('usage: look.ts <seed> <steps> [--control] [settings as JSON]');
const w = new HeirloomWorld({ ...JSON.parse(args[2] ?? '{}'), seed, control });
const every = Math.max(1, Math.floor(steps / 50));
const series: Readout[] = [readout(w)], snapshots: Snapshot[] = [];
const pct = (v: number | null) => (v === null ? '-' : (v * 100).toFixed(1));
const started = Date.now();
console.log(`seed ${seed}${control ? ' control' : ''} ${JSON.stringify(w.cfg)}`);
for (let t = 1; t <= steps; t++) {
  w.stepOnce();
  if (w.census().residual !== 0) throw new Error(`flesh or clay not conserved at step ${t}`);
  if (t % every === 0) {
    const r = readout(w);
    series.push(r);
    snapshots.push(w.snapshot());
    console.log(`${t}: ${r.animals} animals, generation ${r.gen}, births ${r.births}, crushed ${r.crushed}, stuck ${r.stuck}, knocks ${r.hits}, torn ${r.tornPieces}; out of round ${pct(r.outOfRound)}, knobbly ${pct(r.knobbly)}, proof heavy ${pct(r.proofHeavy)} mid ${pct(r.proofMid)}; unlike by births apart 1:${pct(r.unlike[0])} 2:${pct(r.unlike[1])} 3-4:${pct(r.unlike[2])} 5-8:${pct(r.unlike[3])} none:${pct(r.unlike[4])}; nearest look-alike is kin ${pct(r.kinNearest)} (chance ${pct(r.kinChance)})`);
  }
  if (!w.animals.length) { console.log(`extinct at step ${t}`); break; }
}
// The last readout and the last snapshot are always the end of the run, which is what the digest is of.
if (series.at(-1)?.step !== w.step) series.push(readout(w));
if (snapshots.at(-1)?.step !== w.step) snapshots.push(w.snapshot());
const out = `runs/ideas-2026-12-24/heirloom/${control ? 'control-' : ''}seed-${seed}.json`;
await Deno.mkdir('runs/ideas-2026-12-24/heirloom', { recursive: true });
await Deno.writeTextFile(out, JSON.stringify({ settings: w.cfg, steps, series, digest: w.digest(), births: w.births, remoulds: w.remoulds, snapshots }));
console.log(`digest ${w.digest()}; ${((Date.now() - started) / 1000).toFixed(1)} s; wrote ${out}`);
