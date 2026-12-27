/**
 * The note's table, from the files look.ts wrote: seeds 1 to 4 and the knock-out beside them.
 *
 *   deno run -A --no-lock experiments/barchan/table.ts [seeds, default 1,2,3,4] [file name prefix, default none]
 *
 * Reads only. For each run, at the end and as the mean of the last ten points (the last fifth of the run).
 */
import type { Point } from './_measure.ts';

const DIR = 'runs/ideas-2026-12-24/barchan';
const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);
/** A prefix on the file names, for a second setting: 'c-' reads c-seed-<n>.json and c-control-seed-<n>.json. */
const PRE = Deno.args[1] ?? '';
const FOUNDER_BUILD = '2,1';
interface Run { turns?: { sweeps: number; build: string; crust: number; heaps: number; of: number }[]; seed: number; control: boolean; steps: number; sweeps: number; digest: string; tallies: Record<string, number>; series: Point[]; seconds: number }

/** Changes of the leading build that were not undone within 200 sweeps. Most recorded changes are two builds near
 *  parity swapping the lead from look to look. */
function held(r: Run): string {
  const t = r.turns ?? [];
  const out: string[] = [];
  let last = "";
  for (let i = 0; i < t.length; i++) {
    const until = i + 1 < t.length ? t[i + 1]!.sweeps : Math.round(r.sweeps);
    if (until - t[i]!.sweeps >= 200 && t[i]!.build !== last) { last = t[i]!.build; out.push(`${t[i]!.sweeps}:${last} (${t[i]!.heaps} of ${t[i]!.of} heaps)`); }
  }
  return out.join(" ");
}

/** Heap shape by build over the late half of a run. */
function shapes(r: Run): string {
  const sum = new Map<string, { n: number; high: number; long: number; wide: number }>();
  const late = r.series.slice(Math.floor(r.series.length / 2));
  for (const p of late) for (const [k, b] of Object.entries(p.builds)) {
    const o = sum.get(k) ?? { n: 0, high: 0, long: 0, wide: 0 };
    o.n += b.heaps; o.high += b.high * b.heaps; o.long += b.long * b.heaps; o.wide += b.wide * b.heaps;
    sum.set(k, o);
  }
  return [...sum].sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([k, o]) => `${k}: ${o.n}, ${(o.high / o.n).toFixed(2)}/${(o.long / o.n).toFixed(1)}/${(o.wide / o.n).toFixed(1)}`).join("; ");
}
const read = async (name: string): Promise<Run | null> => { try { return JSON.parse(await Deno.readTextFile(`${DIR}/${name}.json`)); } catch { return null; } };
const mean = (a: number[]) => (a.length ? a.reduce((p, v) => p + v, 0) / a.length : NaN);
const f = (v: number, places = 2) => (Number.isFinite(v) ? v.toFixed(places) : '-');

function row(r: Run): string[] {
  const end = r.series.at(-1)!, late = r.series.slice(-10);
  const heapsOf = (p: Point) => Object.entries(p.builds);
  const sand = (p: Point, keep: (k: string) => boolean) => { const all = heapsOf(p).reduce((s, [, o]) => s + o.grains, 0); return all ? heapsOf(p).filter(([k]) => keep(k)).reduce((s, [, o]) => s + o.grains, 0) / all : NaN; };
  const other = (k: string) => k !== FOUNDER_BUILD && k !== 'mixed' && k !== 'bare';
  return [
    String(r.seed),
    `${end.heaps} (${f(mean(late.map((p) => p.heaps)), 1)})`,
    heapsOf(end).sort((a, b) => b[1].heaps - a[1].heaps).map(([k, o]) => `${k}: ${o.heaps}`).join(', '),
    `${end.herds} (most ${Math.max(...r.series.map((p) => p.herds))})`,
    f(100 * mean(late.map((p) => sand(p, other))), 1) + '%',
    f(100 * mean(late.map((p) => sand(p, (k) => k === 'mixed'))), 1) + '%',
    f(mean(late.map((p) => p.between ?? NaN).filter(Number.isFinite))),
    f(mean(late.map((p) => p.betweenBuilds ?? NaN).filter(Number.isFinite))),
    `${end.alike}/${end.grown} (luck ${f(end.luck, 1)})`,
    `${end.tellingAlike}/${end.telling} (luck ${f(end.tellingLuck, 1)})`,
    `${end.calvings}, ${end.collisions}`,
  ];
}

const head = ['Seed', 'Heaps at end (late mean)', 'Heaps by build at end', 'Herds at end (most ever)', 'Late sand in heaps of a new build', 'Late sand in mixed heaps', 'Between, by crust', 'Between, by build', 'Calves like parent', 'Telling calves like parent', 'Calvings, meetings'];
for (const control of [false, true]) {
  console.log(`\n${control ? 'Knock-out' : 'Default'}\n`);
  console.log(`| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|`);
  for (const s of seeds) {
    const r = await read(`${PRE}${control ? 'control-' : ''}seed-${s}`);
    if (!r) { console.log(`| ${s} | no file |`); continue; }
    console.log(`| ${row(r).join(' | ')} |`);
  }
}
console.log('');
for (const control of [false, true]) for (const s of seeds) {
  const r = await read(`${PRE}${control ? 'control-' : ''}seed-${s}`);
  if (r) console.log(`${control ? 'knock-out' : 'default'} seed ${s}: ${r.steps} steps (${Math.round(r.sweeps)} sweeps), ${r.seconds} s, digest ${r.digest}, ${JSON.stringify(r.tallies)}; speeds by build at end ${JSON.stringify(r.series.at(-1)!.speedBy)}\n  the build most unmixed heaps are made of, changes that held 200 sweeps or more (sweeps:build, ${(r.turns ?? []).length} changes in all): ${held(r)}\n  late half, heaps by build, pooled over points (build: heap-points, mean height/length/width): ${shapes(r)}\n  heaps, mean height, length, width at ten evenly spaced points: ${r.series.filter((_, i) => i % 5 === 4).map((p) => { const o = Object.values(p.builds); const n = Math.max(1, p.heaps); const m = (f: (x: (typeof o)[number]) => number) => (o.reduce((s, x) => s + f(x) * x.heaps, 0) / n).toFixed(1); return `${p.heaps}/${m((x) => x.high)}/${m((x) => x.long)}/${m((x) => x.wide)}`; }).join(' ')}`);
}
