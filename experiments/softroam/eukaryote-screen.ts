/**
 * Screens settings for the eukaryote climb: runs the scorer's world run (no arms unless asked) for each line of a file on seeds 1 and 2 and prints one
 * line each. A screen neither keeps nor rejects anything.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-screen.ts FILE [--steps 60000] [--jobs 9] [--ssh work-mac:2] [--seeds 1,2]     each line of FILE: [arm] {json over INNER_WORLD}
 */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { Run } from './eukaryote-score.ts';

const a: Record<string, string> = {};
for (let i = 1; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const free: string[] = new Array(Number(a.jobs ?? 9)).fill('');
if (a.ssh) { const [h, n] = a.ssh.split(':'); for (let i = 0; i < Number(n); i++) free.unshift(h); }
const waiting: ((h: string) => void)[] = [];
const one = async (seed: string, arm: string, ov: string): Promise<Run | string> => {
  const host = free.shift() ?? await new Promise<string>((ok) => waiting.push(ok));
  const cmd = ['run', '-A', '--no-lock', 'experiments/softroam/eukaryote-score.ts', '--one', `${seed}:${arm}`, '--steps', a.steps ?? '60000', '--ov', ov];
  const [bin, args] = host === '' ? ['deno', cmd] : ['ssh', [host, `cd bl-euk && nice /opt/homebrew/bin/deno ${cmd.map((x) => `'${x}'`).join(' ')}`]] as [string, string[]];
  const out = await new Promise<Run | string>((ok) => { const c = execFile(bin, args, { maxBuffer: 1 << 28 }, (e, o, err) => ok(e ? `ERROR ${err.slice(0, 300)}` : JSON.parse(o) as Run)); c.stdin?.end(); });
  const w = waiting.shift();
  if (w) w(host); else free.push(host);
  return out;
};
const lines = readFileSync(Deno.args[0], 'utf8').split('\n').filter((l) => l.trim() !== '');
const pc = (x: number): string => (100 * x).toFixed(1).padStart(5);
await Promise.all(lines.map(async (l) => {
  const m = /^(\w+ )?(\{.*)$/.exec(l)!;
  const arm = (m[1] ?? 'world').trim();
  const rs = await Promise.all((a.seeds ?? '1,2').split(',').map((s) => one(s, arm, m[2])));
  console.log(`${arm} ${m[2]}\n` + rs.map((r) => {
    if (typeof r === 'string') return `   ${r}`;
    // The mean over the second half of the course, less noisy than the window.
    const half = r.course.filter((x) => x.step > r.steps / 2);
    const mean = (k: 'kept' | 'inherited' | 'divided' | 'two') => half.reduce((s, x) => s + x[k] / (x.outer || 1), 0) / half.length;
    const ap = (x: Run['apart']): string => (x === null ? '-' : `${x.whole}/${x.apart}=${x.ratio?.toFixed(2) ?? '-'} hosts ${x.lines.wholeHosts}/${x.lines.apartHosts}`);
    return `   s${r.seed} cells ${r.cells} kept ${pc(r.kept)} inh ${pc(r.inherited)} div ${pc(r.divided)} two ${pc(r.two)} | 2nd half ${pc(mean('kept'))} ${pc(mean('inherited'))} ${pc(mean('divided'))} ${pc(mean('two'))} | least comp ${pc(r.compoundMin)} free ${pc(r.freeMin)} | digest ${r.digestMean.toFixed(1)} | apart ${ap(r.apart)} early ${ap(r.apartEarly)} | res ${r.residual}`;
  }).join('\n'));
}));
