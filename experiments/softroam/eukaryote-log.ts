/**
 * Runs the summit test on a settings line from eukaryote-search.ts and logs the printed result as one row of runs/softroam/eukaryote/log.jsonl.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-log.ts --p '<json p>' --mechanism name --stuck '...' --change '...' [--seeds 1,2] [--each 80]
 *
 * With --pairs '[["name",kind,kind],...]' it runs the slope test instead: each halfway cell (the second) against its predecessor (the first).
 */
import { appendFileSync } from 'node:fs';
import { splitSearch } from './eukaryote-search.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const { physics, compound } = splitSearch(JSON.parse(a.p));
const out: string[] = [];
let passed = true;
const run = async (args: string[]): Promise<string> => {
  const o = await new Deno.Command('deno', { args: ['run', '-A', '--no-lock', 'experiments/softroam/eukaryote-summit.ts', ...args] }).output();
  const t = new TextDecoder().decode(o.stdout) + new TextDecoder().decode(o.stderr);
  console.log(t);
  if (!o.success) throw new Error('a run failed: nothing is logged');
  return t.trim().split('\n').at(-1)!;
};
const each = a.each ?? '80';
if (a.pairs !== undefined) {
  const { physics } = splitSearch(JSON.parse(a.p));
  const pairs = JSON.parse(a.pairs) as [string, unknown, unknown][];
  const text = (k: unknown) => (typeof k === 'string' ? k : JSON.stringify(k));
  const rows = await Promise.all(pairs.flatMap(([name, x, y]) => (a.seeds ?? '1,2').split(',').map(async (s) => {
    const t = await run(['--seed', s, '--a', text(x), '--b', text(y), '--each', each, '--ov', JSON.stringify(physics), '--report', '10000']);
    return { step: name, seed: Number(s), held: t.includes('HELD'), whole: Number(/end ([\d.]+)/.exec(t)?.[1]), residual0: t.endsWith('bad residuals 0') };
  })));
  for (const r of rows) console.log(`SLOPE ${r.step} seed ${r.seed}: placed ${each}, at the end ${r.whole}: ${r.held ? 'held' : 'lost'}`);
  appendFileSync('runs/softroam/eukaryote/log.jsonl', `${JSON.stringify({ kind: 'slope', mechanism: a.mechanism, stuck: a.stuck, results: rows, physics, pairs })}\n`);
  Deno.exit(0);
}
const jobs = (a.seeds ?? '1,2').split(',').flatMap((s) => [
  run(['--seed', s, '--a', 'founder', '--b', JSON.stringify(compound), '--each', each, '--ov', JSON.stringify(physics)]),
  run(['--seed', s, '--a', 'founder', '--b', 'none', '--each', String(2 * Number(each)), '--ov', JSON.stringify(physics)]),
]);
(a.pairs === undefined ? await Promise.all(jobs) : []).forEach((line, i) => {
  out.push(line);
  if (i % 2 === 0 ? !line.includes('HELD') : Number(/end ([\d.]+)/.exec(line)?.[1] ?? 0) < 20) passed = false;
  if (!line.endsWith('bad residuals 0')) passed = false;
});
appendFileSync('runs/softroam/eukaryote/log.jsonl', `${JSON.stringify({ kind: 'summit', mechanism: a.mechanism, stuck: a.stuck, change: a.change, passed, results: out, physics, compound })}\n`);
console.log(`SUMMIT ${a.mechanism}: ${passed ? 'passed' : 'failed'}`);
