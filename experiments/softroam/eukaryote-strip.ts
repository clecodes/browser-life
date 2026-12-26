/**
 * A strip of the cells inside cells world as the page runs it: the same 24 x 24 tiles' worth of world at a few steps, each time the square
 * that holds the most hosts with two kinds of inner cell (or, before there are any, the most hosts). Pictures only; the scorer is eukaryote-score.ts.
 *
 *   node --experimental-strip-types --no-warnings experiments/softroam/eukaryote-strip.ts --seed 1 --at 1000,40000,120000 --out docs/eukaryote-2026-12-25/img/strip-seed-1.png
 */
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { guestsOf, paintCells } from '../../apps/lab/src/softroam/cells.ts';
import { SOFT_U } from '../../apps/lab/src/softroam/kernel.ts';
import { writePng } from '../bodies/png.ts';

const arg = (name: string, def: string): string => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const seed = Number(arg('seed', '1')); const at = arg('at', '1000,40000,120000').split(',').map(Number); const out = arg('out', 'strip.png');
const TILES = 24; const SCALE = 28; const GAP = 12; const side = TILES * SCALE;
const w = foundSoftRoam({ seed, start: 'cells' });
const width = at.length * side + (at.length - 1) * GAP;
const sheet = new Uint8Array(width * side * 4).fill(255);
const top = (c: number): number => { let k = 0; for (let j = 1; j < 4; j++) if (w.jobs[c * 4 + j] > w.jobs[c * 4 + k]) k = j; return k; };
at.forEach((step, n) => {
  while (w.step < step) w.stepOnce();
  const hosts = [...guestsOf(w)].map(([h, g]) => ({ x: w.x[h] / SOFT_U, y: w.y[h] / SOFT_U, two: new Set(g.map(top)).size > 1 }));
  let best = { x: 0, y: 0, score: -1, two: 0, all: 0 };
  for (let y = 0; y < w.size; y += 4) for (let x = 0; x < w.size; x += 4) {
    let two = 0; let all = 0;
    for (const h of hosts) if ((h.x - x + w.size) % w.size < TILES && (h.y - y + w.size) % w.size < TILES) { all++; if (h.two) two++; }
    if (two * 100 + all > best.score) best = { x, y, score: two * 100 + all, two, all };
  }
  const px = new Uint8Array(side * side * 4);
  paintCells(w, SCALE, 1, px, best.x, best.y, TILES);
  for (let y = 0; y < side; y++) sheet.set(px.subarray(y * side * 4, (y + 1) * side * 4), (y * width + n * (side + GAP)) * 4);
  console.log(`step ${w.step}: ${hosts.length} hosts, ${hosts.filter((h) => h.two).length} with guests of two leanings; the square at ${best.x},${best.y} holds ${best.all}, ${best.two} of them with two`);
  writePng(out, width, side, sheet);
});
