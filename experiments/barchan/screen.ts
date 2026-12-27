/**
 * The liveness screen: do crescent dunes form, march, meet and calve, with no crust at all? Seeds 5 and 6 only.
 * It does not look at crusts or at any effect of them: every grain is bare and burial copying is off.
 *
 *   deno run -A --no-lock experiments/barchan/screen.ts run <part> <parts> [steps]     runs every setting whose number is <part> modulo <parts>
 *   deno run -A --no-lock experiments/barchan/screen.ts pick                           reads the parts, prints the table and the one setting chosen
 *
 * Alive, on both seeds: at least 8 heaps at the end (not extinct, and still a herd), followed heaps moving downwind in
 * the last third (not frozen), and at least one calving and one meeting seen in the last third (still turning over).
 * Among the settings alive, the one chosen is the one with the most heaps at the end on its worse seed; ties go to the
 * one with more calvings and meetings in the last third. The rule was written before the screen was run.
 *
 * The second rule (24 December, 09:35, written after the screen and the assays came back and before any run on seeds 1
 * to 4 had reported). The first rule has no bar for crescents, and what it chose (depth 200, hop 3, short shadow) is,
 * on looking at a picture of seed 5, a level sheet of sand with bumps three to five grains high: no rock between, no
 * crescents, heaps that are not bodies. The mergeNote asks for crescent dunes that march, collide and calve. So the
 * choice is made once more from the same table, still with no crust and still on seeds 5 and 6 only: on both seeds at
 * least half the heaps at the end are crescents, followed heaps move downwind, and at least one calving and one meeting
 * are seen in the last third; among those, the most heaps at the end on the worse seed, ties to more late calvings and
 * meetings. The bar of 8 heaps is dropped. `pick` prints both choices; `chosen2` prints the second.
 */
import { BarchanWorld, type BarchanConfig } from '../../apps/lab/src/barchan/kernel.ts';
import { LOOK_SWEEPS, Watcher } from './_measure.ts';

const SEEDS = [5, 6];
const DIR = 'runs/ideas-2026-12-24/barchan';
type Setting = Pick<BarchanConfig, 'depth100' | 'hop' | 'dropRock' | 'shadowNum' | 'shadowDen'>;
const settings: Setting[] = [];
for (const depth100 of [110, 150, 200, 250]) for (const hop of [3, 5]) for (const dropRock of [26214, 6554]) for (const [shadowNum, shadowDen] of [[4, 5], [8, 5]]) {
  settings.push({ depth100, hop, dropRock, shadowNum: shadowNum!, shadowDen: shadowDen! });
}

interface Row { setting: Setting; seed: number; heapsEnd: number; heapsThird: number; crescents: number; biggest: number; rock: number; highest: number; speedLate: number | null; calvedLate: number; metLate: number; seconds: number }

if (Deno.args[0] === 'run') {
  const part = Number(Deno.args[1]), parts = Number(Deno.args[2]), steps = Number(Deno.args[3] ?? 300_000_000);
  const rows: Row[] = [];
  for (let n = 0; n < settings.length; n++) {
    if (n % parts !== part) continue;
    for (const seed of SEEDS) {
      const t0 = Date.now();
      const w = new BarchanWorld({ ...settings[n]!, seed, founder: -1, bury: 0, rub: 0 });
      const watcher = new Watcher(w);
      const every = LOOK_SWEEPS * w.cells, looks = Math.floor(steps / every);
      let heapsThird = 0, calved = 0, met = 0;
      for (let k = 1; k <= looks; k++) {
        w.run(every);
        watcher.look();
        if (k === Math.floor((looks * 2) / 3)) { const p = watcher.point(); heapsThird = p.heaps; calved = p.calvings; met = p.collisions; }
      }
      const p = watcher.point();
      const row: Row = { setting: settings[n]!, seed, heapsEnd: p.heaps, heapsThird, crescents: p.crescents, biggest: p.biggest, rock: p.rock, highest: w.census().highest, speedLate: p.speed, calvedLate: p.calvings - calved, metLate: p.collisions - met, seconds: Math.round((Date.now() - t0) / 1000) };
      rows.push(row);
      console.log(JSON.stringify(row));
    }
  }
  await Deno.mkdir(DIR, { recursive: true });
  await Deno.writeTextFile(`${DIR}/screen-part-${part}.json`, JSON.stringify({ steps, rows }));
} else if (Deno.args[0] === 'pick') {
  const rows: Row[] = [];
  let steps = 0;
  for await (const f of Deno.readDir(DIR)) if (/^screen-part-\d+\.json$/.test(f.name)) { const j = JSON.parse(await Deno.readTextFile(`${DIR}/${f.name}`)); rows.push(...j.rows); steps = j.steps; }
  const alive = (r: Row) => r.heapsEnd >= 8 && (r.speedLate ?? 0) > 0.02 && r.calvedLate >= 1 && r.metLate >= 1;
  const table = settings.map((s) => {
    const mine = rows.filter((r) => JSON.stringify(r.setting) === JSON.stringify(s)).sort((a, b) => a.seed - b.seed);
    return { setting: s, rows: mine, alive: mine.length === SEEDS.length && mine.every(alive), worst: Math.min(...mine.map((r) => r.heapsEnd)), events: mine.reduce((p, r) => p + r.calvedLate + r.metLate, 0) };
  });
  console.log(`${settings.length} settings tried, each on seeds ${SEEDS.join(' and ')}, ${steps} steps, no crust`);
  console.log('depth hop dropRock shadow | per seed: heaps at two thirds > at end, crescents, biggest heap, rock, highest, speed late, calved late, met late | alive');
  for (const t of table) {
    console.log(`${t.setting.depth100} ${t.setting.hop} ${t.setting.dropRock} ${t.setting.shadowNum}/${t.setting.shadowDen} | ` +
      t.rows.map((r) => `${r.heapsThird}>${r.heapsEnd} ${Math.round(r.crescents * 100)}% ${Math.round(r.biggest * 100)}% ${Math.round(r.rock * 100)}% ${r.highest} ${r.speedLate ?? '-'} ${r.calvedLate} ${r.metLate}`).join(' | ') + ` | ${t.alive ? 'alive' : 'no'}`);
  }
  const living = table.filter((t) => t.alive).sort((a, b) => b.worst - a.worst || b.events - a.events);
  console.log(`${living.length} of ${settings.length} settings alive`);
  // If none is alive the work still goes on, with the setting nearest to alive by the same order, and says so.
  const nearest = [...table].filter((t) => t.rows.length === SEEDS.length).sort((a, b) => b.worst - a.worst || b.events - a.events)[0] ?? null;
  const chosen = living[0] ?? nearest;
  console.log(living.length ? `chosen: ${JSON.stringify(chosen!.setting)}` : `none alive. Nearest, used to finish: ${JSON.stringify(chosen?.setting ?? null)}`);
  const dunes = (r: Row) => r.crescents >= 0.5 && (r.speedLate ?? 0) > 0.02 && r.calvedLate >= 1 && r.metLate >= 1;
  const crescent = table.filter((t) => t.rows.length === SEEDS.length && t.rows.every(dunes)).sort((a, b) => b.worst - a.worst || b.events - a.events);
  console.log(`second rule: ${crescent.length} of ${settings.length} settings are crescent dunes that march, calve and meet on both seeds: ${crescent.map((t) => `${t.setting.depth100}/${t.setting.hop}/${t.setting.dropRock}/${t.setting.shadowNum}:${t.setting.shadowDen} (${t.worst} heaps)`).join(', ')}`);
  console.log(`chosen by the second rule: ${JSON.stringify(crescent[0]?.setting ?? null)}`);
  await Deno.writeTextFile(`${DIR}/screen.json`, JSON.stringify({ steps, tried: settings.length, seeds: SEEDS, aliveCount: living.length, chosenIsAlive: living.length > 0, chosen: chosen?.setting ?? null, crescentCount: crescent.length, chosen2: crescent[0]?.setting ?? null, table }, null, 1));
} else if (Deno.args[0] === 'chosen2') {
  console.log(JSON.stringify(JSON.parse(await Deno.readTextFile(`${DIR}/screen.json`)).chosen2));
} else if (Deno.args[0] === 'chosen') {
  // The chosen setting as JSON, for the next tool. {} if the screen has not been picked.
  let chosen = {};
  try { chosen = JSON.parse(await Deno.readTextFile(`${DIR}/screen.json`)).chosen ?? {}; } catch { /* no screen yet */ }
  console.log(JSON.stringify(chosen));
} else throw new Error('usage: screen.ts run <part> <parts> [steps] | screen.ts pick | screen.ts chosen');
