/** The single held-out panel. See STEERING-CONFIRM.md. No data from these worlds goes into tuning. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { softPulseStill } from '../../apps/lab/src/softroam/kernel.ts';
import { explore, type RecordRun } from './steering.ts';
import { contest, recover } from './steering-contest.ts';
import { responds } from './steering-swim.ts';

const panel = [
  [3427446720, 9],
  [1526324190, 9],
  [3148509445, 9],
  [2118019197, 1],
  [2504773654, 0],
  [2219511717, 8],
  [2078896491, 7],
  [2835195427, 3],
  [1216860973, 9],
  [2944613598, 8],
  [3845784770, 7],
  [3508238031, 9],
  [1723914470, 1],
  [1974662835, 7],
  [1330167883, 8],
  [1643656167, 4],
] as const;

// Seed 2 serials 1373 and 1509. The other two edits in the parent have no motor effect in a lone cell.
const blank = softPulseStill();
const parent = blank.slice();
parent[11] = -16;
parent[26] = -16;
parent[33] = -16;
const child = parent.slice();
child[34] = 16;

function score(run: RecordRun) {
  if (run.residual !== 0 || run.samples[0].live.length !== 30 || run.samples.at(-1)!.step !== 24000) throw Error('invalid tank');
  const live = run.samples.at(-1)!.live;
  const ids = live.filter(id => responds(recover(run, id), 48));
  return { total: live.length, count: ids.length, digest: run.digest };
}
type Share = { count: number; total: number };
const higher = (a: Share, b: Share) => a.count * b.total > b.count * a.total;
const gained = (a: Share, off: Share) => 10 * a.count > a.total && higher(a, off);

function measure(seed: number, offset: number, dir: string) {
  const origin = (turn: number) => {
    const run = explore(seed, turn, 0.3, 24000);
    writeFileSync(`${dir}/s${seed}-turn${turn}.json`, JSON.stringify(run), { flag: 'wx' });
    return score(run);
  };
  const on = origin(48), off = origin(0);
  const compete = (resident: number[], turn: number) => contest(seed, child, resident, offset, 4000, turn, true);
  const founderOn = compete(blank, 48), founderOff = compete(blank, 0);
  const parentOn = compete(parent, 48), parentOff = compete(parent, 0);
  if (founderOff.count !== parentOff.count || founderOff.total !== parentOff.total) throw Error('controls differ');
  return { seed, offset, on, off, founderOn, founderOff, parentOn, parentOff };
}
type Row = ReturnType<typeof measure>;
function summarize(dir: string) {
  const rows = panel.map(([seed, offset]) => {
    const r: Row = JSON.parse(readFileSync(`${dir}/s${seed}.json`, 'utf8'));
    if (r.seed !== seed || r.offset !== offset) throw Error('wrong seed or allocation');
    for (const [turn, outcome] of [[48, r.on], [0, r.off]] as const) {
      const run: RecordRun = JSON.parse(readFileSync(`${dir}/s${seed}-turn${turn}.json`, 'utf8'));
      if (run.seed !== seed || run.turn !== turn || run.mutation !== 0.3 || JSON.stringify(score(run)) !== JSON.stringify(outcome)) throw Error('tank mismatch');
    }
    for (const c of [r.founderOn, r.founderOff, r.parentOn, r.parentOff]) {
      if (c.seed !== seed || c.offset !== offset || c.steps !== 4000 || c.residual !== 0) throw Error('contest mismatch');
    }
    if (r.founderOff.count !== r.parentOff.count || r.founderOff.total !== r.parentOff.total) throw Error('controls differ');
    return { ...r, recurrence: 2 * r.on.count > r.on.total && higher(r.on, r.off),
      vsFounder: gained(r.founderOn, r.founderOff), vsParent: gained(r.parentOn, r.parentOff) };
  });
  const totals = { recurrence: rows.filter(r => r.recurrence).length, vsFounder: rows.filter(r => r.vsFounder).length,
    vsParent: rows.filter(r => r.vsParent).length };
  const passed = Object.values(totals).every(n => n >= 12);
  writeFileSync(`${dir}/summary.json`, JSON.stringify({ passed, totals, rows }, null, 2) + '\n');
  console.log({ passed, totals });
}

if (import.meta.main) {
  const [dir, job] = Deno.args;
  if (!dir || (job && !['summary', '0', '1'].includes(job))) throw Error('provide output directory and optionally worker 0, 1 or summary');
  if (job === 'summary') summarize(dir);
  else {
    mkdirSync(dir, { recursive: true });
    for (const [i, [seed, offset]] of panel.entries()) {
      if (job !== undefined && i % 2 !== Number(job)) continue;
      const file = `${dir}/s${seed}`;
      writeFileSync(file + '.started', new Date().toISOString(), { flag: 'wx' });
      const result = measure(seed, offset, dir);
      writeFileSync(file + '.json', JSON.stringify(result), { flag: 'wx' });
      console.log('completed panel row', i + 1);
    }
    if (job === undefined) summarize(dir);
  }
}
