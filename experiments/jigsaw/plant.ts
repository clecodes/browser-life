/**
 * Can tearing see a good variant if we plant one? A patch of seven neighbouring founders (about 5% of the sheet) is
 * given a hand-set table that makes long interlocked edges. No copy errors, so every cell stays founder or planted.
 *
 *   deno run -A --no-lock experiments/jigsaw/plant.ts <seed> [sweeps, default 30000] [--control] [--table=<18 signs>] [settings as JSON]
 *
 * The planted table: push out where a pixel has 2 or 3 of the cell's own pixels round it, draw in where it has 5 or 6,
 * whether or not it moved lately. It was chosen by eye and by edge length from about ten hand-set tables, on sheets
 * with no pulls (experiments/jigsaw/_tables.ts). It was not chosen by how it does here.
 *
 * Two questions, each answered beside the knock-out (the same number of deaths, at random):
 *   Does the tear go round it?  At every pull that has a route, opened or not: how many of the cells beside the route
 *                               are planted, against how many would be if the route took cells without regard to
 *                               their table (cells beside the route times the planted share of all cells at that
 *                               pull, counted after that sweep's divisions and before its deaths). The ratio of the
 *                               two sums is below 1 when planted cells are under-represented beside routes.
 *                               It does not show a detour by itself: a patch can be missed by luck of position. The
 *                               knock-out has the same routes and no selection, so it is not a baseline for this.
 *   Does it spread?             The planted share of cells over time, beside the knock-out's.
 *
 * With --table another table is planted in place of that one (signs as readout.ts prints them). This was added after the
 * full runs, to ask whether tearing can see a table one or two copy errors from the founder; see the note.
 *
 * Mark set before the first run, for seeds 5 and 6: selection sees the variant if, on both seeds, routes avoid it
 * (ratio under 0.8) and its share of cells at the end is at least double the 5% it started with and higher than in
 * the knock-out.
 */
import { ENTRIES, JigsawWorld } from '../../apps/lab/src/jigsaw/kernel.ts';
import { edges, readTable, showTable, strength } from '../../apps/lab/src/jigsaw/readout.ts';

export const WAVY = Array.from({ length: ENTRIES }, (_, e) => ((e >> 1) === 2 || (e >> 1) === 3 ? 1 : (e >> 1) === 5 || (e >> 1) === 6 ? -1 : 0));

if (import.meta.main) {
  const flags = Deno.args.filter((a) => a.startsWith('--')), rest = Deno.args.filter((a) => !a.startsWith('--'));
  const seed = Number(rest[0] ?? 5), sweeps = Number(rest[1] ?? 30_000), control = flags.includes('--control');
  const w = new JigsawWorld({ ...JSON.parse(rest[2] ?? '{}'), seed, control, mut: 0 });
  // The middle founder of the grid and six round it.
  const g = Math.round(Math.sqrt(w.cfg.cells)), c = g >> 1;
  const patch = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].map(([dx, dy]) => (c + dy) * g + (c + dx) + 1);
  const given = flags.find((f) => f.startsWith('--table=')), table = given ? readTable(given.slice(8)) : WAVY;
  w.plant(patch, table);
  if (new Set(patch).size !== 7 || patch.some((id) => !w.alive[id])) throw new Error('the patch needs seven different founders: use the default grid');
  // With no copy errors a cell carries the planted table whole or not at all. A dead cell keeps its table until its id is used again.
  const planted = (id: number) => { for (let e = 0; e < ENTRIES; e++) if (w.table[id * ENTRIES + e] !== table[e]) return false; return true; };
  if (table.every((v) => v === 0)) throw new Error('that is the founder table');
  const every = Math.max(w.cfg.tearEvery, Math.round(sweeps / 20 / w.cfg.tearEvery) * w.cfg.tearEvery);
  let onRoute = 0, expected = 0, pulls = 0;
  console.log(`seed ${seed}${control ? ' knock-out' : ''}: ${patch.length} of ${w.ids().length} cells planted with ${showTable(table)}`);
  for (let t = 1; t <= sweeps; t++) {
    w.stepOnce();
    const last = w.last;
    if (last && last.step === w.step && last.cost >= 0) {
      // The cells there were at the pull: those living now and those it killed. Division came before the pull.
      const then = [...w.ids(), ...last.dead], mine = then.filter(planted).length;
      pulls++;
      expected += (last.beside.length * mine) / then.length;
      for (const [id] of last.beside) if (planted(id)) onRoute++;
    }
    if (t % every === every - 1 || t === sweeps) {
      const cs = w.census();
      if (cs.residual) throw new Error('residual');
      const ids = w.ids(), mine = ids.filter(planted), e = edges(w);
      const px = mine.reduce((a, id) => a + w.size[id], 0);
      console.log(`${String(t + 1).padStart(6)}: planted ${String(mine.length).padStart(3)} of ${ids.length} cells (${((100 * mine.length) / ids.length).toFixed(0)}%, ${((100 * px) / (w.S * w.S)).toFixed(0)}% of the sheet); shortest tear ${strength(w).mean.toFixed(0)}; edge ${e.middle.toFixed(2)}; opened ${w.opened} of ${w.tears}; beside routes ${onRoute} planted cells against ${expected.toFixed(0)} expected`);
      if (!mine.length || mine.length === ids.length) break;
    }
  }
  const ids = w.ids(), share = ids.filter(planted).length / ids.length;
  console.log(`RESULT seed ${seed}${control ? ' knock-out' : ''}: planted share ${(100 * share).toFixed(0)}% after ${w.step} sweeps (started at ${((100 * patch.length) / (g * g)).toFixed(0)}%); beside routes ${onRoute} against ${expected.toFixed(0)} expected, ratio ${expected > 0 ? (onRoute / expected).toFixed(2) : 'undefined'} over ${pulls} pulls; opened ${w.opened} of ${w.tears}; digest ${w.digest()}`);
}
