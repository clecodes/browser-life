/**
 * Can copying reach a different border from the founder? Every table one copy error away from the founder: 18 entries,
 * two other values each, 36 in all. Nothing is selected and nothing is pulled.
 *
 *   deno run -A --no-lock experiments/jigsaw/mutants.ts [sweeps, default 300] [second step: 1 or 0, default 1]
 *
 * Each variant is looked at twice, on seed 5:
 *   common: a whole sheet of it. Its edge length (a square is 1) and its shortest tear, beside the founder sheet's.
 *   alone:  it is given to every thirteenth cell of a founder sheet (the grid is twelve wide, so they are spread over the sheet and not in one column).
 *           Their edge length and size beside the other cells'.
 * "Changes what can be seen" means the edge length differs from the founder's by more than three times the spread of
 * founder sheets across seeds 5 to 8 (and by at least 0.03). "Still works" means the lone cells keep between half and
 * twice the size of their neighbours; a cell cannot die of its table here, only shrink.
 *
 * Then the second step: the same scan starting from the one-error variant with the longest shortest tear, to see
 * whether a second error can add to the first.
 *
 * Marks set before the first run: copying can reach a variant if at least 2 of the 36 change what can be seen when
 * common, at least one of those also lengthens the shortest tear by 5% or more, and all of those still work.
 */
import { ENTRIES, JigsawWorld } from '../../apps/lab/src/jigsaw/kernel.ts';
import { edges, showTable, strength } from '../../apps/lab/src/jigsaw/readout.ts';

const sweeps = Number(Deno.args[0] ?? 300), second = Deno.args[1] !== '0';
const quiet = { pullLo: 0, pullHi: 0, divSize: 100_000, mut: 0 };
const mid = (a: number[]) => [...a].sort((p, q) => p - q)[a.length >> 1] ?? 0;
const run = (w: JigsawWorld) => { for (let t = 0; t < sweeps; t++) w.stepOnce(); if (w.census().residual) throw new Error('residual'); return w; };

function common(table: number[], seed = 5): { wavy: number; strength: number } {
  const w = run(new JigsawWorld({ ...quiet, seed }, table));
  return { wavy: edges(w).middle, strength: strength(w).mean };
}
function alone(table: number[], base: number[]): { wavy: number; others: number; size: number } {
  const w = new JigsawWorld({ ...quiet, seed: 5 }, base);
  const mine = w.ids().filter((id) => id % 13 === 6);
  w.plant(mine, table);
  run(w);
  const e = edges(w), rest = w.ids().filter((id) => id % 13 !== 6);
  return { wavy: mid(mine.map(e.wavy)), others: mid(rest.map(e.wavy)), size: mid(mine.map((id) => w.size[id])) / mid(rest.map((id) => w.size[id])) };
}

function scan(base: number[], name: string): { table: number[]; strength: number } {
  const seeds = [5, 6, 7, 8].map((s) => common(base, s));
  const home = seeds[0], spread = Math.max(...seeds.map((s) => s.wavy)) - Math.min(...seeds.map((s) => s.wavy));
  const bar = Math.max(0.03, 3 * spread);
  console.log(`\n${name}: ${showTable(base)}   (not moved lately, then moved lately; bends 0 to 8)`);
  console.log(`its own sheet on seeds 5 to 8: edge ${seeds.map((s) => s.wavy.toFixed(3)).join(' ')}, shortest tear ${seeds.map((s) => s.strength.toFixed(0)).join(' ')}; a change must be more than ${bar.toFixed(3)}`);
  console.log('bend moved value | common: edge  tear | alone: edge (neighbours) size | seen common, seen alone, works');
  let seen = 0, seenAlone = 0, works = 0, longer = 0, seenAndWorks = 0, all = 0;
  let best = { table: base, strength: home.strength };
  for (let e = 0; e < ENTRIES; e++) for (const v of [-1, 0, 1]) {
    if (v === base[e]) continue;
    const t = [...base]; t[e] = v;
    const c = common(t), a = alone(t, base);
    const s1 = Math.abs(c.wavy - home.wavy) > bar, s2 = Math.abs(a.wavy - a.others) > bar, ok = a.size > 0.5 && a.size < 2;
    if (s1) seen++; if (s2) seenAlone++; if (ok) works++; if (s1 && ok) seenAndWorks++;
    if (c.strength >= home.strength * 1.05) longer++;
    if (s1 && ok && c.strength >= home.strength * 1.05) all++;
    if (c.strength > best.strength) best = { table: t, strength: c.strength };
    console.log(`  ${e >> 1}    ${e & 1 ? 'yes' : 'no '}   ${'-.+'[v + 1]}   |  ${c.wavy.toFixed(3)}  ${c.strength.toFixed(0).padStart(4)} |  ${a.wavy.toFixed(3)} (${a.others.toFixed(3)})  ${a.size.toFixed(2)} | ${s1 ? 'yes' : 'no '} ${s2 ? 'yes' : 'no '} ${ok ? 'yes' : 'no'}`);
  }
  console.log(`${name}: of 36 variants, ${seen} change the border when common, ${seenAlone} change a lone cell's border, ${works} still work, ${seenAndWorks} do both; ${longer} lengthen the shortest tear by 5% or more; ${all} change the border, still work and lengthen the tear. Longest: ${best.strength.toFixed(0)} with ${showTable(best.table)}`);
  return best;
}

const founder = new Array<number>(ENTRIES).fill(0);
const best = scan(founder, 'founder');
if (second && best.table !== founder) scan(best.table, 'best one-error variant');
