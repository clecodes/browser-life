/**
 * Droplet genes, GROW: the arrival readout of PLAN.md section 4, read between the two parts of stage 1. For each
 * run in the directory: for each kind the first census at which any compartment carries it, each kind's carriage
 * at every quarter of the run (steps 50,000, 100,000, 150,000 and 200,000), and the late gene count, decoy
 * carriage and own count. It stops nothing, changes nothing and names no outcome: the summariser
 * (grow-summarize.ts) does that, and only on all 16 runs.
 *
 * Usage: deno run -A --no-lock experiments/dropgenes/grow-arrival.ts <dir> [--json]
 */

import { GrowRefusal, formatArrival, growArrival, type GrowFile } from './grow-summarize.ts';

const dir = Deno.args.find((a) => !a.startsWith('--'));
if (!dir) {
  console.error('Usage: grow-arrival.ts <dir> [--json]');
  Deno.exit(3);
}
const files: GrowFile[] = [];
for await (const e of Deno.readDir(dir)) {
  if (!e.isFile) continue;
  files.push(e.name.endsWith('.json') ? { name: e.name, data: JSON.parse(await Deno.readTextFile(`${dir}/${e.name}`)) } : { name: e.name });
}
files.sort((a, b) => a.name.localeCompare(b.name));
try {
  const r = growArrival(files);
  console.log(Deno.args.includes('--json') ? JSON.stringify(r, null, 1) : formatArrival(r));
} catch (e) {
  if (!(e instanceof GrowRefusal)) throw e;
  console.log(e.message);
  Deno.exit(e.technicalStop ? 2 : 3);
}
