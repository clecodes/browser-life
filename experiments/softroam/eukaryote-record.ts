/**
 * Appends one scored row to runs/softroam/eukaryote/log.jsonl from the score.json files eukaryote-score.ts wrote, so that no score is typed by hand.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-record.ts --kind baseline|dial|mechanism --name '...' --stuck '...' --change '...' --expect '...'
 *     --from runs/.../score.json[,more.json] --kept yes|no --why '...' [--picture path]
 */
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
for (const k of ['kind', 'name', 'stuck', 'change', 'expect', 'from', 'kept', 'why']) if (!a[k]) throw new Error(`--${k} is needed`);
if (!['baseline', 'dial', 'mechanism'].includes(a.kind) || !['yes', 'no'].includes(a.kept)) throw new Error('kind or kept');
interface S { seed: number; world: { settings: unknown; digest: number }; verdict: { level: number; score: number; controls: Record<string, string> } }
const LOG = 'runs/softroam/eukaryote/log.jsonl';
const n = readFileSync(LOG, 'utf8').split('\n').filter((l) => l.trim() !== '').length + 1;
const scores: Record<string, number> = {};
const controls: Record<string, string> = {};
const perSeed: unknown[] = [];
let steps = 0;
for (const f of a.from.split(',')) {
  const j = JSON.parse(readFileSync(f, 'utf8')) as { steps: number; screen: boolean; ov: unknown; seeds: S[] };
  if (j.screen) throw new Error(`${f} is a screen, not a score`);
  steps = j.steps;
  for (const s of j.seeds) {
    scores[s.seed] = s.verdict.score;
    // A control counts as held when it held on any seed.
    for (const [k, v] of Object.entries(s.verdict.controls)) if (controls[k] !== 'held' && v !== 'not run') controls[k] = v; else controls[k] ??= v;
    perSeed.push({ seed: s.seed, level: s.verdict.level, controls: s.verdict.controls, digest: s.world.digest });
  }
}
const sha = createHash('sha256').update(readFileSync('experiments/softroam/eukaryote-score.ts')).digest('hex');
const row = { n, kind: a.kind, name: a.name, stuck: a.stuck, change: a.change, expect: a.expect, steps, scores, controls, perSeed, kept: a.kept === 'yes', why: a.why, sha, picture: a.picture };
appendFileSync(LOG, `${JSON.stringify(row)}\n`);
console.log(JSON.stringify(row));
