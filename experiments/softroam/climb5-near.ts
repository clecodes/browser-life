/**
 * What sits under the bar: from the lines rung4-reading.ts --one prints, the chains with the largest ten-spell means, whether they are on the LIST, and how the largest went over time. It scores nothing.
 *   deno run -A --no-lock experiments/softroam/climb5-near.ts runs.jsonl [--world NAME] [--top 8] [--arm world]
 */
import { readFileSync } from 'node:fs';
const arg = (k: string, d: string): string => { const i = Deno.args.indexOf(`--${k}`); return i < 0 ? d : Deno.args[i + 1]; };
const list = JSON.parse(readFileSync(new URL('./rung4-list.json', import.meta.url), 'utf8')) as { ours: string[]; codex: string[] };
const all = [...list.ours, ...list.codex];
const onList = (name: string): boolean => all.some((x) => x === name || x.startsWith(`${name} `));
for (const line of readFileSync(Deno.args[0], 'utf8').split('\n').filter((l) => l.startsWith('{'))) {
  const r = JSON.parse(line);
  if (r.arm !== arg('arm', 'world') || (arg('world', '') !== '' && r.world !== arg('world', ''))) continue;
  const names = new Map<string, { most: number; at: number; end: number; trend: number[] }>();
  const n = r.spells.length;
  const shareOf = (i: number, k: string): number => (r.spells[i].chains[k]?.[0] ?? 0) / Math.max(1, r.spells[i].cells);
  for (const k of new Set(r.spells.flatMap((s: { chains: Record<string, number[]> }) => Object.keys(s.chains))) as Set<string>) {
    const v = Array.from({ length: n }, (_, i) => shareOf(i, k));
    let sum = 0, most = 0, at = 0;
    for (let i = 0; i < n; i++) { sum += v[i] - (i >= 10 ? v[i - 10] : 0); if (i >= 9 && sum / 10 > most) { most = sum / 10; at = i; } }
    const trend = Array.from({ length: 12 }, (_, q) => { const a = Math.floor((q * n) / 12), b = Math.floor(((q + 1) * n) / 12); return v.slice(a, b).reduce((x, y) => x + y, 0) / Math.max(1, b - a); });
    names.set(k, { most, at, end: v.slice(-10).reduce((x, y) => x + y, 0) / 10, trend });
  }
  const last = r.spells[n - 1];
  console.log(`${r.world} ${r.ov} seed ${r.seed} ${r.arm}, ${last.step} steps, ${last.outer} outer of ${last.cells}; ${names.size} names seen`);
  for (const [k, x] of [...names].sort((a, b) => b[1].most - a[1].most).slice(0, Number(arg('top', '8')))) console.log(`  ${onList(k) ? 'listed ' : 'NEW    '} ${k.padEnd(38)} most ${(100 * x.most).toFixed(1).padStart(4)}% at ${r.spells[x.at].step}, end ${(100 * x.end).toFixed(1).padStart(4)}%  | ${x.trend.map((v) => (100 * v).toFixed(1)).join(' ')}`);
}
