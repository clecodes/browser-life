/** Equal time for the two starting networks on development seeds only. See RETURN.md. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { explore } from './steering.ts';

const [dir, job] = Deno.args;
if (!dir || (job && !['1', '2'].includes(job))) throw Error('give output directory and optionally seed 1 or 2');
mkdirSync(dir, { recursive: true });
for (const trace of [true, false]) for (const seed of [1, 2]) {
  if (job && seed !== Number(job)) continue;
  const run = explore(seed, 48, 0.3, 96000, trace);
  const name = `s${seed}-${trace ? 'trace' : 'original'}`;
  writeFileSync(`${dir}/${name}.json`, JSON.stringify(run));
  console.log(name, run.births.length - 1, run.samples.at(-1)!.live.length, run.digest, run.residual);
}
