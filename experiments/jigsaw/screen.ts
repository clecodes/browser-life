/**
 * A short liveness screen over settings, on seeds 5 and 6 only. It does not look at borders, tables or tear length,
 * and it runs with copy errors switched off, so every sheet in it stays a founder sheet and there is no effect to see.
 *
 *   deno run -A --no-lock experiments/jigsaw/screen.ts [sweeps, default 5000] [seeds, default 5,6]
 *
 * Alive, on both seeds, means all of:
 *   not extinct   at least 20 cells at the end;
 *   not frozen    borders still move in the last quarter (pixels taken by one cell from another; filling a gap does not count);
 *   turning over  pulls still open, cells still die and still divide in the last quarter;
 *   healed        in the last quarter the sheet has no gap left just before at least 9 pulls in 10.
 * The rule for picking one, set before the first run: of the alive settings, the one with the most generations by the
 * end (the lower of the two seeds); ties go to the one nearest the defaults in the order printed.
 */
import { defaultJigsawConfig, type JigsawConfig, JigsawWorld } from '../../apps/lab/src/jigsaw/kernel.ts';
import { generation } from '../../apps/lab/src/jigsaw/readout.ts';

const sweeps = Number(Deno.args[0] ?? 5000), seeds = (Deno.args[1] ?? '5,6').split(',').map(Number);
const d = defaultJigsawConfig();
const grid: Partial<JigsawConfig>[] = [];
for (const kill of [d.kill, 4, 16]) for (const pullHi of [d.pullHi, 400]) for (const heat of [d.heat, 176]) grid.push({ kill, pullHi, heat });

interface Row { set: Partial<JigsawConfig>; alive: boolean; gens: number; why: string[]; line: string }
const rows: Row[] = [];
for (const set of grid) {
  const why: string[] = [], per: string[] = [];
  let gens = Infinity;
  for (const seed of seeds) {
    const w = new JigsawWorld({ ...set, seed, mut: 0 });
    const q = sweeps - Math.floor(sweeps / 4);
    let at = { takes: 0, opened: 0, deaths: 0, births: 0 }, pulls = 0, healed = 0;
    for (let t = 1; t <= sweeps; t++) {
      if (t === q) at = { takes: w.takes, opened: w.opened, deaths: w.deaths, births: w.births };
      if (t > q && (w.step + 1) % w.cfg.tearEvery === 0) {
        // One sweep before the pull: the gap is the store, so no count is needed. The sweep still to come can only shrink it.
        pulls++; if (w.store === 0) healed++;
      }
      w.stepOnce();
    }
    const c = w.census();
    if (c.residual) throw new Error('residual');
    const g = generation(w), moved = w.takes - at.takes, opened = w.opened - at.opened, deaths = w.deaths - at.deaths, births = w.births - at.births;
    if (c.cells < 20) why.push(`seed ${seed} extinct`);
    if (!moved) why.push(`seed ${seed} frozen`);
    if (!opened || !deaths || !births) why.push(`seed ${seed} not turning over`);
    if (healed * 10 < pulls * 9) why.push(`seed ${seed} not healed`);
    gens = Math.min(gens, g);
    per.push(`seed ${seed}: ${c.cells} cells, generation ${g}, last quarter ${opened} opened ${deaths} deaths ${births} births, healed ${healed}/${pulls}`);
  }
  const row = { set, alive: !why.length, gens, why, line: per.join('; ') };
  rows.push(row);
  console.log(`${JSON.stringify(set)}: ${row.alive ? 'ALIVE' : `not alive (${why.join(', ')})`}. ${row.line}`);
}
const alive = rows.filter((r) => r.alive), top = Math.max(-1, ...alive.map((r) => r.gens));
const pick = alive.find((r) => r.gens === top);
console.log(`\n${rows.length} settings tried on seeds ${seeds.join(' and ')}, ${sweeps} sweeps each; ${alive.length} alive.`);
console.log(pick ? `PICK ${JSON.stringify(pick.set)}` : 'PICK none');
