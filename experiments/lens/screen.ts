/**
 * A short liveness screen over the rates of feeding, leaking and stirring. Seeds 5 and 6 only.
 *
 * It asks only whether a world is alive: not extinct, not frozen, and still turning over (births and deaths) in the
 * last fifth of the run. It does not look at outlines or at light caught, and it never changes how light bends.
 *
 *   deno run -A --no-lock experiments/lens/screen.ts <seed> <steps>     runs every setting on one seed
 *   deno run -A --no-lock experiments/lens/screen.ts pick              reads both seeds' results and applies the rule
 *
 * The rule, fixed before the screen ran: of the settings alive on both seeds, with 40 to 70 drops at the end on both
 * and at least a quarter of them in the lower half of the tank on both (not a mat under the surface), take the one
 * with the most births in the last fifth, summed over the two seeds. A tie goes to the earlier in the list.
 */
import { type LensConfig, LensWorld } from '../../apps/lab/src/lens/kernel.ts';

export const SETTINGS: { name: string; over: Partial<LensConfig> }[] = [
  { name: 'default', over: {} },
  { name: 'slow (half the feeding and the leak)', over: { gain: 8, leak: 12 } },
  { name: 'fast (twice the feeding and the leak)', over: { gain: 32, leak: 48 } },
  { name: 'lean (half the feeding)', over: { gain: 8 } },
  { name: 'rich (twice the feeding)', over: { gain: 32 } },
  { name: 'less jelly', over: { total: 300_000 } },
  { name: 'more jelly', over: { total: 540_000 } },
  { name: 'brisk current (twice)', over: { current: 128 } },
];
const DIR = 'runs/ideas-2026-12-24/lens';
interface Row { name: string; settings: LensConfig; seed: number; steps: number; drops: number; low: number; births: number; lateBirths: number; lateDeaths: number; water: number; alive: boolean }

if (Deno.args[0] === 'pick') {
  const rows: Row[] = [5, 6].flatMap((s) => (JSON.parse(Deno.readTextFileSync(`${DIR}/screen-seed-${s}.json`)) as Row[]).map((r) => { if (r.seed !== s) throw new Error(`screen-seed-${s}.json holds seed ${r.seed}`); return r; }));
  if (new Set(rows.map((r) => r.steps)).size !== 1) throw new Error('the two seeds were not run for the same number of steps');
  let best: { name: string; over: Partial<LensConfig>; late: number } | null = null;
  for (const s of SETTINGS) {
    const mine = rows.filter((r) => r.name === s.name);
    // The two rows must be seeds 5 and 6 under the very settings this list names today.
    const same = (r: Row) => JSON.stringify({ ...r.settings, seed: 0 }) === JSON.stringify({ ...new LensWorld({ ...s.over, seed: r.seed }, true).cfg, seed: 0 });
    if (mine.length !== 2 || mine[0].seed === mine[1].seed || !mine.every(same)) throw new Error(`${s.name}: the saved rows do not match this list`);
    const ok = mine.every((r) => r.alive && r.drops >= 40 && r.drops <= 70 && r.low * 4 >= r.drops);
    const late = mine.reduce((n, r) => n + r.lateBirths, 0);
    console.log(`${s.name.padEnd(40)} ${mine.map((r) => `seed ${r.seed}: ${r.drops} drops (${r.low} low), ${r.lateBirths} births and ${r.lateDeaths} deaths late, water ${r.water.toFixed(2)}`).join(' | ')} ${ok ? '' : ' (out)'}`);
    if (ok && (!best || late > best.late)) best = { name: s.name, over: s.over, late };
  }
  console.log(`${SETTINGS.length} settings tried, ${rows[0].steps} steps each. Picked: ${best ? `${best.name} ${JSON.stringify(best.over)}` : 'none alive'}`);
  Deno.writeTextFileSync(`${DIR}/screen-pick.json`, JSON.stringify({ tried: SETTINGS.length, steps: rows[0].steps, pick: best }));
} else {
  const [seed, steps] = Deno.args.map(Number);
  if (seed !== 5 && seed !== 6) throw new Error('the screen runs on seeds 5 and 6 only');
  const rows: Row[] = [];
  for (const s of SETTINGS) {
    const w = new LensWorld({ ...s.over, seed });
    let births = 0, deaths = 0;
    for (let t = 0; t < steps; t++) {
      if (t === Math.floor(steps * 0.8)) { births = w.census().births; deaths = w.census().deaths; }
      w.stepOnce();
    }
    const c = w.census();
    if (c.residual !== 0 || c.lightResidual !== 0) throw new Error(`${s.name}: ${c.residual} jelly, ${c.lightResidual} light`);
    const low = w.drops.filter((d) => d.y >= (w.cfg.height * 4096) / 2).length; // drop centres are kept in 4096ths of a cell
    const row: Row = { name: s.name, settings: w.cfg, seed, steps, drops: c.drops, low, births: c.births, lateBirths: c.births - births, lateDeaths: c.deaths - deaths, water: c.water / c.total, alive: c.drops > 0 && c.births - births > 0 && c.deaths - deaths > 0 };
    rows.push(row);
    console.log(JSON.stringify({ ...row, settings: s.over }));
  }
  await Deno.mkdir(DIR, { recursive: true });
  await Deno.writeTextFile(`${DIR}/screen-seed-${seed}.json`, JSON.stringify(rows));
}
