/**
 * Where the eye strikes. Takes the last snapshot of a saved run, lets the world run on for a short while and counts,
 * per band of ground, how many strikes landed there and how many of those were catches.
 *
 *   deno run -A --no-lock experiments/hideout/strikes.ts <steps> <run.json> [<run.json> ...]
 *
 * A strike is counted to the band its 5 by 5 scrap starts in. Glances land evenly, so a blind eye would put a third
 * of its strikes on each band. Keep <steps> small here (10,000 is a few seconds). Writes nothing.
 */
import { HideoutWorld, kindAt, PLAIN } from '../../apps/lab/src/hideout/kernel.ts';

const steps = Number(Deno.args[0]);
if (!Number.isInteger(steps) || steps < 1 || steps > 50000) throw new Error('usage: strikes.ts <steps up to 50000> <run.json> ...');
for (const path of Deno.args.slice(1)) {
  const run = JSON.parse(await Deno.readTextFile(path));
  const w = HideoutWorld.restore(run.snapshots.at(-1));
  // Strikes are counted per band. A plain ground has none, and every catch would go uncounted with no warning.
  if (w.layout === PLAIN) throw new Error(`${path}: its last snapshot is on the plain ground; this readout needs the three bands`);
  const where = w as unknown as { bestX: number };
  const strikes = [0, 0, 0], catches = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const before = w.catches;
    w.stepOnce();
    const band = kindAt(w.cfg, w.layout, where.bestX);
    strikes[band]++;
    if (w.catches > before) catches[band]++;
  }
  if (w.census().residual !== 0) throw new Error('a residual');
  const all = catches.reduce((n, v) => n + v, 0);
  console.log(`${path}: ${steps} strikes after step ${run.steps}; caught ${Math.round(1000 * all / steps)} of 1,000`);
  for (let b = 0; b < 3; b++) console.log(`  band ${b}: ${Math.round(1000 * strikes[b] / steps)} of 1,000 strikes land here; ${strikes[b] ? Math.round(1000 * catches[b] / strikes[b]) : 'none'} of 1,000 of those are catches`);
}
