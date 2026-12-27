/**
 * Prints the STATUS block of climb 5 (docs/eukaryote-2026-12-25/PROMPT-5.md) from runs/softroam/eukaryote/climb5/, so that nothing in it is typed by hand.
 *   deno run -A --no-lock experiments/softroam/climb5-status.ts [--turn N] [--stage s] [--stuck '...'] [--next '...']
 * Log rows (log.jsonl): { n, kind: 'test' | 'mechanism' | 'dial' | 'score' | 'note', stage, change, expect, result, kept?, rejected?, sha?: { file: hash } }.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const DIR = 'runs/softroam/eukaryote/climb5';
const started = Number(readFileSync(`${DIR}/started`, 'utf8'));
const state: Record<string, string> = existsSync(`${DIR}/state.json`) ? JSON.parse(readFileSync(`${DIR}/state.json`, 'utf8')) : { turn: '1', stage: 'principles', stuck: '-', next: '-', best: '-' };
for (let i = 0; i < Deno.args.length; i += 2) state[Deno.args[i].slice(2)] = Deno.args[i + 1];
writeFileSync(`${DIR}/state.json`, JSON.stringify(state, null, 1));
interface Row { kind: string; kept?: boolean; rejected?: boolean; sha?: Record<string, string> }
const log = existsSync(`${DIR}/log.jsonl`) ? readFileSync(`${DIR}/log.jsonl`, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Row) : [];
// A rejection is a row that says so (`rejected: true`): a mechanism, or a failed summit test or tripwire logged as kind 'mechanism'. A row with neither
// `kept` nor `rejected` is unfinished and counts for nothing. Mechanisms: rejected in a row since the last kept row. Dials: rejected since the last mechanism row.
const mechanisms = ((): number => { let n = 0; for (const r of [...log].reverse()) { if (r.kept) break; if (r.kind === 'mechanism' && r.rejected) n++; } return n; })();
const dials = ((): number => { let n = 0; for (const r of [...log].reverse()) { if (r.kept || (r.kind === 'mechanism' && r.rejected)) break; if (r.kind === 'dial' && r.rejected) n++; } return n; })();
/** A file is logged by its path or by its name alone. */
const at = (f: string): string => [f, `experiments/softroam/${f}`, `apps/lab/src/softroam/${f}`].find((p) => existsSync(p)) ?? f;
const sha = (name: string, f = at(name)): string => (existsSync(f) ? createHash('sha1').update(readFileSync(f)).digest('hex') : 'absent');
const logged: Record<string, string> = Object.assign({ 'experiments/softroam/eukaryote-bodies-score.ts': '30cb7270d983147467a674a8b6059c4e54cf35f2' }, ...log.map((r) => r.sha ?? {}).reverse()); // reversed: the first hash logged for a file is the one that counts
const hours = (Date.now() / 1000 - started) / 3600;
console.log(`STATUS turn=${state.turn}/80 started=${new Date(started * 1000).toISOString()} now=${new Date().toISOString()} hours=${hours.toFixed(1)}/72 stage=${state.stage}`);
console.log(`best: ${state.best}`);
for (const [f, h] of Object.entries(logged)) console.log(`scorer ${f.split('/').at(-1)} sha1=${sha(f)} logged=${h} same=${sha(f) === h ? 'yes' : 'no'}`);
console.log(`log rows=${log.length} kept=${log.filter((r) => r.kept).length} rejected in a row: dials=${dials} mechanisms=${mechanisms}`);
console.log(`stuck on: ${state.stuck}`);
console.log(`next: ${state.next}`);
