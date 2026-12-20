// One line per run folder for tuning smokes: live cells from a step on, wound share of ring deaths, ties and clusters, snap and size-refuge counters.
// Usage: node experiments/vesicle/smoke.ts [--from 20000] DIR/s1 DIR/s2 ...   (each DIR/s<seed> holds s<seed>.json)
//   wound share = wounds / (wounds + dissolves + bursts) over the whole run. split2+ share is read from s<seed>.ties.tsv when present:
//   splits whose pieces include at least two of 2+ cells, over all splits with 2+ pieces.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const args = process.argv.slice(2), fi = args.indexOf('--from'), from = fi >= 0 ? Number(args[fi + 1]) : 20000;
const dirs = args.filter((a, i) => !a.startsWith('--') && (fi < 0 || i !== fi + 1));
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
for (const d of dirs) {
  const seed = basename(d).replace(/^s/, ''), rows = JSON.parse(readFileSync(join(d, `s${seed}.json`), 'utf8')).rows as Record<string, number>[];
  const late = rows.filter((r) => r.t >= from), e = rows[rows.length - 1], wounds = e.wounds ?? 0, deaths = wounds + e.dissolve + e.burst;
  let split = '', tp = join(d, `s${seed}.ties.tsv`);
  if (existsSync(tp)) {
    let n = 0, two = 0, tail = 0; const by: Record<string, [number, number]> = {};
    for (const l of readFileSync(tp, 'utf8').split('\n').slice(1)) {
      const c = l.split('\t'); if (c[0] !== 'split') continue;
      const sizes = c[6].split(',').map(Number), ok = sizes.filter((s) => s >= 2).length >= 2 ? 1 : 0;
      n++; two += ok; (by[c[5]] ??= [0, 0])[0]++; by[c[5]][1] += ok; void tail;
    }
    split = ` | splits ${n}, two pieces of 2+: ${f((100 * two) / (n || 1))}% [${Object.entries(by).map(([k, v]) => `${k} ${v[1]}/${v[0]}`).join(', ')}]`;
  }
  console.log(`${d.padEnd(40)} live(t>=${from}) mean ${f(mean(late.map((r) => r.live)))} min ${Math.min(...late.map((r) => r.live))} | wounds ${wounds} dissolve ${e.dissolve} burst ${e.burst} wound share ${f((100 * wounds) / (deaths || 1), 0)}% | ties ${f(mean(late.map((r) => r.ties ?? NaN)))} cluster share ${f(mean(late.map((r) => r.clusterShare ?? NaN)), 2)} max cluster ${Math.max(...late.map((r) => r.tcMax ?? 0))} mean tcMax ${f(mean(late.map((r) => r.tcMax ?? NaN)))} | snap ${e.tieSnap ?? '-'} spared ${e.spared ?? '-'}${split}`);
}
