/**
 * The log and the STATUS block of the moves climb (docs/moves-2026-12-26/PROMPT.md) under runs/softroam/moves/, so that nothing in it is typed by hand.
 *   deno run -A --no-lock experiments/softroam/moves-status.ts [--turn N] [--stage s] [--best '...'] [--stuck '...'] [--next '...']
 *   deno run -A --no-lock experiments/softroam/moves-status.ts --log '{"kind":"test","stage":"1","change":"...","expect":"...","result":"..."}'
 * Log rows (log.jsonl): { n, at, kind: 'note' | 'test' | 'mechanism' | 'dial' | 'score' | 'review', stage, change, expect?, result?, kept?, rejected?, sha?: { file: hash } }.
 * A rejection is a row that says so (`rejected: true`). Mechanisms rejected in a row are counted back to the last kept row. The first hash logged for a file is the one that counts.
 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const DIR = 'runs/softroam/moves';
mkdirSync(DIR, { recursive: true });
const started = Number(readFileSync(`${DIR}/started`, 'utf8'));
interface Row { n: number; at: string; kind: string; stage?: string; change?: string; kept?: boolean; rejected?: boolean; sha?: Record<string, string> }
const rows = (): Row[] => (existsSync(`${DIR}/log.jsonl`) ? readFileSync(`${DIR}/log.jsonl`, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Row) : []);
const sha = (f: string): string => (existsSync(f) ? createHash('sha1').update(readFileSync(f)).digest('hex') : 'absent');
const state: Record<string, string> = existsSync(`${DIR}/state.json`) ? JSON.parse(readFileSync(`${DIR}/state.json`, 'utf8')) : { turn: '1', stage: 'step 1', best: '-', stuck: '-', next: '-' };
for (let i = 0; i < Deno.args.length; i += 2) {
  const k = Deno.args[i].slice(2), v = Deno.args[i + 1];
  if (k === 'log') {
    const row = JSON.parse(v) as Row;
    // A row may name files to hash: "hash": ["path", ...] becomes sha: { path: sha1 }.
    const files = (row as unknown as { hash?: string[] }).hash;
    if (files) { row.sha = Object.fromEntries(files.map((f) => [f, sha(f)])); delete (row as unknown as { hash?: string[] }).hash; }
    appendFileSync(`${DIR}/log.jsonl`, `${JSON.stringify({ n: rows().length + 1, at: new Date().toISOString(), ...row })}\n`);
  } else state[k] = v;
}
writeFileSync(`${DIR}/state.json`, JSON.stringify(state, null, 1));
const log = rows();
const inARow = ((): number => { let n = 0; for (const r of [...log].reverse()) { if (r.kept) break; if (r.kind === 'mechanism' && r.rejected) n++; } return n; })();
const logged: Record<string, string> = Object.assign({}, ...log.map((r) => r.sha ?? {}).reverse());
const hours = (Date.now() / 1000 - started) / 3600;
console.log(`STATUS turn=${state.turn}/60 started=${new Date(started * 1000).toISOString()} now=${new Date().toISOString()} hours=${hours.toFixed(1)}/48 stage=${state.stage}`);
console.log(`best: ${state.best}`);
const frozen = Object.entries(logged);
if (frozen.length === 0) console.log('hashes: nothing frozen yet (no scored run has been made)');
for (const [f, h] of frozen) console.log(`frozen ${f} sha1=${sha(f)} logged=${h} same=${sha(f) === h ? 'yes' : 'no'}`);
console.log(`log rows=${log.length} kept=${log.filter((r) => r.kept).length} mechanisms rejected in a row=${inARow}`);
console.log(`stuck on: ${state.stuck}`);
console.log(`next: ${state.next}`);
