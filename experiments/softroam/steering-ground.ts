/** Matched development runs. Keep the two feedback weights in both arms. See UNDERFOOT.md. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { explore } from './steering.ts';

const [dir, rate, only] = Deno.args;
if (!dir || (rate && !['0.1', '0.3', '0.6'].includes(rate)) || (only && !['1', '2'].includes(only))) {
  throw Error('give output directory, optionally mutation rate then seed');
}
mkdirSync(dir, { recursive: true });
for (const mutation of [0.3, 0.6, 0.1]) for (const seed of [1, 2]) for (const ground of [true, false]) {
  if ((rate && mutation !== +rate) || (only && seed !== +only)) continue;
  const run = explore(seed, 48, mutation, 96000, true, undefined, ground);
  if (run.residual || (!ground && mutation === 0.3 && run.digest !== [0, 1641374303, 1926422700][seed])) {
    throw Error('matter or incumbent replay failed');
  }
  const name = `s${seed}-${ground ? 'ground' : 'trace'}-m${mutation}`;
  writeFileSync(`${dir}/${name}.json`, JSON.stringify(run));
  console.log(name, run.births.length - 1, run.samples.at(-1)!.live.length, run.digest, run.residual);
}
