/**
 * A liveness screen over settings, on seeds 5 and 6 only. It does not look at shapes.
 *
 *   deno run -A --no-lock experiments/heirloom/screen.ts <seed> [steps, default 2000000] [half: 0 or 1]
 *       one seed, every setting, or every other setting so two processes can share the work
 *   deno run -A --no-lock experiments/heirloom/screen.ts pick
 *       read both seeds' results
 *
 * Settings tried: how hard the stones hit (blow 20, 40, 80, 160) by how often the tank rocks (every 60, 120, 240
 * steps), twelve in all. Alive means, at the end: 20 animals or more, and in the last fifth of the run at least a
 * quarter as many deaths and as many births as there are animals. So not extinct, not frozen, still turning over.
 *
 * The rule for the one setting to use, written before the screen ran: alive on both seeds, and of those the one whose
 * slower seed reached the highest middle generation, so the full runs get the most generations for their steps.
 *
 * The screen is 2,000,000 steps long because short smoke runs at the hardest setting showed a tank thinning slowly:
 * a screen of 400,000 steps would have called it alive.
 */
import { HeirloomWorld } from '../../apps/lab/src/heirloom/kernel.ts';

const DIR = 'runs/ideas-2026-12-24/heirloom';
const GRID = [20, 40, 80, 160].flatMap((blow) => [60, 120, 240].map((stoneEvery) => ({ blow, stoneEvery })));
interface Row { blow: number; stoneEvery: number; seed: number; animals: number; gen: number; lateBirths: number; lateDeaths: number; alive: boolean; stepsPerSecond: number }

if (Deno.args[0] === 'pick') {
  const rows: Row[] = [...Deno.readDirSync(DIR)].filter((f) => /^screen-seed-[56](-[01])?\.json$/.test(f.name)).flatMap((f) => JSON.parse(Deno.readTextFileSync(`${DIR}/${f.name}`)) as Row[]);
  const both = GRID.map((g) => rows.filter((r) => r.blow === g.blow && r.stoneEvery === g.stoneEvery)).filter((r) => r.length === 2 && r.every((x) => x.alive));
  both.sort((a, b) => Math.min(...b.map((x) => x.gen)) - Math.min(...a.map((x) => x.gen)));
  console.log(`${GRID.length} settings tried on seeds 5 and 6; ${both.length} alive on both.`);
  for (const g of GRID) console.log(`  blow ${g.blow}, every ${g.stoneEvery}: ${rows.filter((r) => r.blow === g.blow && r.stoneEvery === g.stoneEvery).sort((a, b) => a.seed - b.seed).map((x) => `seed ${x.seed} ${x.alive ? 'alive' : 'not alive'}, ${x.animals} animals, generation ${x.gen}, late births ${x.lateBirths}, late deaths ${x.lateDeaths}, ${x.stepsPerSecond} steps a second`).join('; ')}`);
  if (both.length) console.log(`pick: ${JSON.stringify({ blow: both[0][0].blow, stoneEvery: both[0][0].stoneEvery })}`);
  else console.log('pick: none alive on both seeds');
} else {
  const seed = Number(Deno.args[0]), steps = Number(Deno.args[1] ?? 2_000_000), half = Deno.args[2];
  if (seed !== 5 && seed !== 6) throw new Error('the screen runs on seeds 5 and 6 only');
  const rows: Row[] = [];
  for (const g of GRID.filter((_, i) => half === undefined || i % 2 === Number(half))) {
    const w = new HeirloomWorld({ ...g, seed }), started = Date.now();
    let births = 0, deaths = 0;
    for (let t = 1; t <= steps && w.animals.length; t++) {
      w.stepOnce();
      if (t === steps - Math.floor(steps / 5)) { births = w.births; deaths = w.crushed + w.stuck; }
      if (t % 1000 === 0 && w.census().residual !== 0) throw new Error('not conserved');
    }
    const n = w.animals.length, lateBirths = w.births - births, lateDeaths = w.crushed + w.stuck - deaths;
    const row: Row = {
      ...g, seed, animals: n, gen: w.animals.map((a) => a.gen).sort((p, q) => p - q)[n >> 1] ?? 0, lateBirths, lateDeaths,
      alive: w.step === steps && n >= 20 && lateBirths * 4 >= n && lateDeaths * 4 >= n, stepsPerSecond: Math.round((w.step * 1000) / Math.max(1, Date.now() - started)),
    };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  await Deno.mkdir(DIR, { recursive: true });
  await Deno.writeTextFile(`${DIR}/screen-seed-${seed}${half === undefined ? '' : `-${half}`}.json`, JSON.stringify(rows));
  console.log(`${rows.length} settings tried on seed ${seed}, ${rows.filter((r) => r.alive).length} alive`);
}
