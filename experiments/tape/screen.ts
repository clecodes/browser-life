/**
 * Liveness screen for the tape probe, on seeds 5 and 6 only. It asks one thing of each fork step: are the tanks of
 * both sheets still alive at the end? Alive means no tank is empty and every tank had births and deaths in its last
 * 5,000 steps. It does not look at how far the tanks drifted apart.
 *
 *   deno run -A --no-lock experiments/tape/screen.ts <seed> [steps after the fork, default 30,000] [fork steps, default 30000,60000]
 *
 * Four tanks a sheet. Writes runs/ideas-2026-12-24/tape/screen-seed-<n>.json and prints how many settings were tried.
 */
import { readTank } from '../../apps/lab/src/tape/measure.ts';
import { fork, foundWorld, hostConfig, stepTank } from '../../apps/lab/src/tape/tape.ts';

const seed = Number(Deno.args[0]), steps = Number(Deno.args[1] ?? 30000);
const forkSteps = (Deno.args[2] ?? '30000,60000').split(',').map(Number).sort((a, b) => a - b);
const TANKS = 4, WINDOW = 5000;
if (seed !== 5 && seed !== 6) throw new Error('the screen runs on seeds 5 and 6 only');
if (!Number.isInteger(steps) || steps < WINDOW || forkSteps.some((f) => !Number.isInteger(f) || f < 0)) throw new Error(`steps must be a whole number of ${WINDOW} or more, and fork steps whole numbers`);
const cfg = hostConfig(seed);
const lead = foundWorld(cfg);
const rows: Record<string, unknown>[] = [];
for (const leadIn of forkSteps) {
  while (lead.step < leadIn) lead.stepOnce();
  if (lead.census().residual !== 0) throw new Error('matter off the books in the lead-in');
  const at = lead.snapshot(), start = readTank(lead);
  for (const cut of [false, true]) {
    const tanks = Array.from({ length: TANKS }, (_, i) => {
      const w = fork(cfg, at, i + 1);
      let births = 0, deaths = 0;
      for (let s = 0; s < steps; s++) {
        if (s === steps - WINDOW) { births = w.births; deaths = w.deaths; }
        stepTank(w, cut);
      }
      if (w.census().residual !== 0) throw new Error('matter off the books');
      const r = readTank(w);
      return { bodies: r.bodies, grown: r.grown, kind: r.kind, births: w.births - births, deaths: w.deaths - deaths };
    });
    const alive = tanks.every((t) => t.bodies > 0 && t.births > 0 && t.deaths > 0);
    rows.push({ seed, leadIn, sheet: cut ? 'B' : 'A', alive, atFork: { bodies: start.bodies, grown: start.grown, families: start.lines, kind: start.kind, programs: start.programs, commonestProgramOn: start.topProgramN }, tanks });
    console.log(`seed ${seed}, fork at ${leadIn}, sheet ${cut ? 'B' : 'A'}: ${alive ? 'alive' : 'NOT alive'}; at the fork ${start.bodies} bodies, ${start.lines} families, ${start.kind}; at the end bodies ${tanks.map((t) => t.bodies).join(' ')}, births in the last ${WINDOW} steps ${tanks.map((t) => t.births).join(' ')}, kinds ${tanks.map((t) => t.kind).join(' ')}`);
  }
}
await Deno.mkdir('runs/ideas-2026-12-24/tape', { recursive: true });
await Deno.writeTextFile(`runs/ideas-2026-12-24/tape/screen-seed-${seed}.json`, JSON.stringify({ seed, steps, settingsTried: forkSteps.length, rows }, null, 1));
console.log(`seed ${seed}: ${forkSteps.length} settings tried (fork steps ${forkSteps.join(', ')})`);
