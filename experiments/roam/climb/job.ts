/** One climb job in its own process: `deno run -A --no-lock experiments/roam/climb/job.ts '<json>'`, answer as one JSON line. */
import { run, supply } from './lib.ts';
import { fingerprint } from './source.ts';
import { invade } from './spread.ts';

const j = JSON.parse(Deno.args[0]);
// A copy of the checkout that has fallen behind must not answer for this one.
if (j.source !== undefined && j.source !== (await fingerprint(j.kind))) throw new Error('this copy of the rules differs from the one asking; run sync.sh');
const out = j.kind === 'run' ? run(j.setting, j.seed, j.steps, j.inert)
  : j.kind === 'invade' ? invade(j.setting, j.resident, j.invader, j.seed, j.salt)
  : j.kind === 'supply' ? supply(j.setting, j.n)
  : null;
if (out === null) throw new Error(`Unknown job ${j.kind}`);
console.log(JSON.stringify(out));
