/**
 * The note's table, from the files look.ts wrote. Reads only; runs nothing.
 *
 *   deno run -A --no-lock experiments/jigsaw/table.ts [seeds, default 1,2,3,4]
 *
 * For each seed and each arm (the run, the knock-out, and tearing with copy errors off if it was run):
 *   tear   shortest tear in per cent of the side, at sweep 2,000 and averaged over the last five readings;
 *   edge   the middle cell's edge length (a square is 1), the same two moments;
 *   stops  of the eight fixed pulls on the last reading, how many a pull of 200% of the side would not get across;
 *   and when, if ever, the tear first read a quarter longer than at sweep 2,000.
 * Readings with a wound still open or a route missing are left out, and counted.
 *
 * Then, from each saved sheet: how many cells have a long edge (1.6 or more; founders are about 1.2 to 1.4 and a
 * sheet of the planted table about 2.6 to 3). This is the count behind "patches of jigsaw".
 */
import { JigsawWorld, type Snapshot } from '../../apps/lab/src/jigsaw/kernel.ts';
import { edges, showTable } from '../../apps/lab/src/jigsaw/readout.ts';

interface Reading { step: number; cells: number; gap: number; none: number; tear: number; edge: number; routes: number[]; generation: number; changed: number; table: number[]; sizes: number[] }
interface Run { name: string; sweeps: number; settings: { size: number; kill: number; pullHi: number; mut: number }; series: Reading[]; final: { digest: string; opened: number; pulls: number }; sheets: Snapshot[] }
const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);
const PULL = 200;
const load = (name: string): Run | null => { try { return JSON.parse(Deno.readTextFileSync(`runs/ideas-2026-12-24/jigsaw/${name}.json`)); } catch { return null; } };

function sum(r: Run) {
  const clean = r.series.filter((x) => x.gap === 0 && x.none === 0);
  const base = clean.find((x) => x.step >= 1999 && x.step <= 4999), tail = clean.filter((x) => x.step > r.sweeps * 0.85).slice(-5), last = tail[tail.length - 1];
  if (!base || !last) return null;
  const avg = (k: 'tear' | 'edge' | 'cells') => tail.reduce((a, x) => a + x[k], 0) / tail.length;
  const rose = clean.find((x) => x.step > base.step && x.tear >= base.tear * 1.25);
  const top = clean.reduce((a, x) => Math.max(a, x.tear), 0);
  return { base, last, tear: avg('tear'), edge: avg('edge'), cells: avg('cells'), stops: last.routes.filter((c) => c >= (r.settings.size * PULL) / 100).length, rose: rose ? rose.step + 1 : 0, top, out: r.series.length - clean.length, n: r.series.length };
}

const arms = [['', 'run'], ['control-', 'knock-out'], ['nocopy-', 'no copy errors']] as const;
console.log('| Seed | Arm | Shortest tear, sweep 2,000 | at the end | highest reading | Edge, sweep 2,000 | at the end | Pulls of 200% stopped, of 8 | Tear a quarter longer from sweep | Generation | Pulls opened | Table at the end |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const seed of seeds) for (const [prefix, arm] of arms) {
  const r = load(`${prefix}seed-${seed}`);
  if (!r) continue;
  const s = sum(r);
  if (!s) { console.log(`| ${seed} | ${arm} | no clean baseline or end | | | | | | | | | |`); continue; }
  console.log(`| ${seed} | ${arm} | ${s.base.tear.toFixed(0)}% | ${s.tear.toFixed(0)}% | ${s.top.toFixed(0)}% | ${s.base.edge.toFixed(2)} | ${s.edge.toFixed(2)} | ${s.stops} | ${s.rose ? s.rose.toLocaleString('en-US') : 'never'} | ${s.last.generation} | ${r.final.opened} of ${r.final.pulls} | \`${showTable(s.last.table)}\` |`);
}
console.log('\nTable signs: nine bends (0 to 8 own pixels round the place) not moved lately, then the same nine moved lately. "+" more than half the cells push out there, "-" more than half draw in, "." neither.');
for (const seed of seeds) for (const [prefix, arm] of arms) {
  const r = load(`${prefix}seed-${seed}`);
  if (!r) continue;
  const s = sum(r);
  const pts = r.series.filter((_, i) => i % 5 === 1 || i === r.series.length - 1).map((x) => `${Math.round((x.step + 1) / 1000)}k:${x.tear.toFixed(0)}${x.gap || x.none ? '*' : ''}`).join(' ');
  console.log(`seed ${seed} ${arm}: cells ${s ? s.cells.toFixed(0) : '?'}, sizes at the end ${s ? s.last.sizes.join('/') : '?'}, changed ${s ? s.last.changed : '?'}, ${s ? s.out : '?'} of ${s ? s.n : '?'} readings left out, digest ${r.final.digest}\n   tear over time ${pts}\n   mean table (bend 0 not moved lately, bend 0 moved lately, bend 1 not moved, and so on to bend 8) ${s ? s.last.table.join(' ') : ''}`);
}

/** Cells with an edge of 1.6 or more, of all cells, at each saved sheet. */
const LONG = 1.6;
console.log(`\nCells with a long edge (${LONG} or more) at each saved sheet:`);
for (const seed of seeds) for (const [prefix, arm] of arms) {
  const r = load(`${prefix}seed-${seed}`);
  if (!r) continue;
  const parts = r.sheets.map((sheet) => {
    const w = JigsawWorld.restore(sheet), e = edges(w), ids = w.ids();
    return `${Math.round((sheet.step + 1) / 1000)}k: ${ids.filter((id) => e.wavy(id) >= LONG).length} of ${ids.length}${sheet.store ? ' (wound open)' : ''}`;
  });
  console.log(`seed ${seed} ${arm}: ${parts.join('; ')}`);
}
