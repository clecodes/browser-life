/** Prints the STATUS block of the eukaryote goal (docs/eukaryote-2026-12-25/PROMPT.md) from the log and the last score, never from memory.
 *   node --experimental-strip-types experiments/softroam/eukaryote-status.ts --turn 1 --phase setup --stuck "..." --next "..." */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const dir = 'runs/softroam/eukaryote';
const a: Record<string, string> = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
type Line = { type?: string; kept?: boolean; kind?: string; passed?: boolean; hash?: string; score?: Record<string, number>; level?: number; controls?: Record<string, string>; steps?: number; turnovers?: number; mechanism?: string };
const log: Line[] = existsSync(`${dir}/log.jsonl`) ? readFileSync(`${dir}/log.jsonl`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const scorer = 'experiments/softroam/eukaryote-score.ts';
const hash = existsSync(scorer) ? createHash('sha256').update(readFileSync(scorer)).digest('hex') : 'none';
const base = [...log].reverse().find((l) => l.type === 'baseline')?.hash ?? 'none';
const changes = log.filter((l) => l.type === 'change');
const run = (kind: string): number => { let n = 0; for (const l of [...changes].reverse()) { if (l.kept) break; if (l.kind === kind) n++; } return n; };
const best = [...log].reverse().find((l) => (l.type === 'baseline' || (l.type === 'change' && l.kept)) && l.score);
const summits = log.filter((l) => l.type === 'summit');
const s = (k: string): string => best?.score?.[k]?.toFixed(2) ?? '-';
const started = readFileSync(`${dir}/started`, 'utf8').trim();
console.log(`STATUS turn=${a.turn}/40 started=${started} now=${new Date().toISOString().slice(0, 19)}Z phase=${a.phase} steps=${best?.steps ?? 0} turnovers=${best?.turnovers ?? 0}
best: level=${best?.level ?? '-'} s1=${s('1')} s2=${s('2')} s3=${s('3')} s4=${s('4')} controls=${Object.entries(best?.controls ?? {}).map(([k, v]) => `${k}:${v}`).join(', ') || '-'}
scorer sha256=${hash} baseline=${base} same=${hash !== 'none' && hash === base ? 'yes' : 'no'}
kept=${changes.filter((l) => l.kept).length} rejected in a row: dials=${run('dial')} mechanisms=${run('mechanism')}   summit test=${summits.some((l) => l.passed) ? 'passed' : summits.length ? 'failed' : 'not run'}, mechanisms tried ${new Set(summits.map((l) => l.mechanism)).size}
stuck on: ${a.stuck}
next: ${a.next}`);
