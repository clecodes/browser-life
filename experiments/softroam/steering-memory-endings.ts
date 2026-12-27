/** Fill only the terminal points omitted in the original film capture. Never change a saved observation.
 * deno run -A --no-lock experiments/softroam/steering-memory-endings.ts runs/softroam/memory [0..3]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { encounter, type Encounter } from './steering-encounters.ts';

const [dir, job] = Deno.args;
const { rows } = JSON.parse(readFileSync(dir + '/summary.json', 'utf8'));
let task = 0;
for (const { seed } of rows) {
  const prefix = dir + '/s' + seed;
  const cases: Encounter[] = JSON.parse(readFileSync(prefix + '-encounters.json', 'utf8'));
  const selected = cases.filter(e => [e.kept, e.cleared].some(path => path.frames.length < 37 && !path.terminal));
  if (!selected.length || (job !== undefined && task++ % 4 !== Number(job))) continue;
  const w = steeringWorld(seed, 48, 0.3, true);
  const records = selected.map(e => {
    while (w.step < e.step) {
      w.stepOnce();
      if (w.step % 128 === 0) w.checkInvariants();
    }
    w.checkInvariants();
    const c = w.cid.findIndex((id, i) => id === e.id && !!w.alive[i]);
    if (c < 0 || w.digest() !== e.before) throw Error('wrong starting state');
    const copy = encounter(w, c, (e.left ? -1 : 1) * (e.tile + 1));
    const { terminal: kept, ...first } = copy.kept;
    const { terminal: cleared, ...second } = copy.cleared;
    if (JSON.stringify({ ...copy, kept: first, cleared: second }) !== JSON.stringify(e))
      throw Error('replay changed the path, outcome or final digest');
    return { id: e.id, before: e.before, kept, cleared };
  });
  writeFileSync(prefix + '-endings.json', JSON.stringify(records));
  console.log(seed, records.length, 'encounters verified');
}
