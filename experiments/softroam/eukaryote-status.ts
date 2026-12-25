/**
 * Prints the STATUS block of the eukaryote climb (docs/eukaryote-2026-12-25/PROMPT.md) from runs/softroam/eukaryote/log.jsonl, state.json and
 * the scorer file, so that nothing in it is typed by hand.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-status.ts [--turn N] [--phase p] [--stuck '...'] [--next '...']
 *
 * An option given is kept in state.json. Log rows: { n, kind: 'dial' | 'mechanism' | 'summit' | 'slope' | 'baseline' | 'note', kept, scores, controls, sha, ... }.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const DIR = 'runs/softroam/eukaryote';
interface State { started: number; turn: number; phase: string; stuck: string; next: string }
const state = JSON.parse(readFileSync(`${DIR}/state.json`, 'utf8')) as State;
for (let i = 0; i < Deno.args.length; i += 2) {
  const k = Deno.args[i].slice(2);
  const v = Deno.args[i + 1];
  if (k === 'turn') state.turn = Number(v);
  else if (k === 'phase' || k === 'stuck' || k === 'next') state[k] = v;
  else throw new Error(`unknown option --${k}`);
}
writeFileSync(`${DIR}/state.json`, JSON.stringify(state, null, 1));
interface Row { kind: string; kept?: boolean; passed?: boolean; mechanism?: string; scores?: Record<string, number>; controls?: Record<string, string>; sha?: string }
const log = readFileSync(`${DIR}/log.jsonl`, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Row);
const scored = log.filter((r) => r.kind === 'baseline' || r.kind === 'dial' || r.kind === 'mechanism');
const kept = scored.filter((r) => r.kept);
const best = kept.at(-1);
const s = (k: string) => best?.scores?.[k]?.toFixed(2) ?? '-';
const run = (kind: string) => {
  let n = 0;
  for (const r of [...scored].reverse()) { if (r.kept) break; if (r.kind === kind) n++; }
  return n;
};
const file = 'experiments/softroam/eukaryote-score.ts';
const hash = existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : '-';
const base = log.filter((r) => r.kind === 'baseline').at(-1)?.sha ?? '-';
const summit = log.filter((r) => r.kind === 'summit');
const mechs = new Set(summit.map((r) => r.mechanism)).size;
const level = best?.scores ? Math.floor(Math.min(best.scores['1'], best.scores['2'])) : '-';
console.log(`STATUS turn=${state.turn}/40 started=${new Date(state.started * 1000).toISOString()} now=${new Date().toISOString()} phase=${state.phase}`);
console.log(`best: level=${level} s1=${s('1')} s2=${s('2')} s3=${s('3')} s4=${s('4')} controls=${best?.controls ? Object.entries(best.controls).map(([k, v]) => `${k}:${v}`).join(', ') : '-'}`);
console.log(`scorer sha256=${hash} baseline=${base} same=${hash === base ? 'yes' : 'no'}`);
console.log(`kept=${kept.filter((r) => r.kind !== 'baseline').length} rejected in a row: dials=${run('dial')} mechanisms=${run('mechanism')}   summit test=${summit.at(-1)?.passed ? 'passed' : 'failed'}, mechanisms tried ${mechs}`);
console.log(`stuck on: ${state.stuck}`);
console.log(`next: ${state.next}`);
