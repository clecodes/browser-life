/**
 * A short liveness screen over settings, on seeds 5 and 6 only. It does not judge the effect.
 *
 *   deno run -A --no-lock experiments/suitor/screen.ts [steps, default 60000]
 *
 * Alive means: both choosers and suitors are there at the end (not extinct), courtships are still ending in pairs in
 * the last quarter (not frozen), and at least as many animals were born in the last quarter as are alive (still turning
 * over). The rule for picking, written before the screen was run: take the default setting if it is alive on both
 * seeds; if it is not, take the first setting in the list that is.
 */
import { defaultSuitorConfig, type SuitorConfig, SuitorWorld } from '../../apps/lab/src/suitor/kernel.ts';
import { RUNS } from './_lib.ts';

const steps = Number(Deno.args[0] ?? 60000);
const SEEDS = [5, 6];
const d = defaultSuitorConfig();
const settings: Partial<SuitorConfig>[] = [
  {}, // the default
  { life: d.life / 2 }, { life: d.life * 2 },
  { toll: d.toll / 2 }, { toll: d.toll * 2 },
  { roam: d.roam / 2 }, { roam: d.roam * 2 },
  { crestErr: d.crestErr / 4, tasteErr: d.tasteErr / 4 },
];
const rows = [];
let pick: Partial<SuitorConfig> | null = null;
for (const s of settings) {
  let alive = 0;
  const seen = [];
  for (const seed of SEEDS) {
    const w = new SuitorWorld({ ...s, seed });
    let births = 0, pairings = 0;
    for (let t = 1; t <= steps; t++) {
      w.stepOnce();
      if (t === Math.floor(steps * 0.75)) { births = w.births; pairings = w.pairings; }
    }
    const c = w.census();
    if (c.residual !== 0 || c.misdrawn !== 0) throw new Error('flesh made or lost');
    const ok = c.choosers > 0 && c.suitors > 0 && w.pairings - pairings > 0 && w.births - births >= c.animals;
    if (ok) alive++;
    seen.push({ seed, alive: ok, animals: c.animals, suitors: c.suitors, birthsLastQuarter: w.births - births, pairingsLastQuarter: w.pairings - pairings });
  }
  rows.push({ settings: s, alive: alive === SEEDS.length, seen });
  if (!pick && alive === SEEDS.length) pick = s;
  console.log(`${JSON.stringify(s).padEnd(34)} ${alive === SEEDS.length ? 'alive ' : 'NOT alive'} ${seen.map((x) => `seed ${x.seed}: ${x.animals} animals, ${x.suitors} suitors, ${x.birthsLastQuarter} births and ${x.pairingsLastQuarter} pairs in the last quarter`).join('; ')}`);
}
console.log(`settings tried: ${settings.length}, each on seeds ${SEEDS.join(' and ')} for ${steps} steps; alive: ${rows.filter((x) => x.alive).length}`);
console.log(`picked by the rule: ${pick ? JSON.stringify(pick) : 'none is alive'}${pick && !Object.keys(pick).length ? ' (the default)' : ''}`);
await Deno.mkdir(RUNS, { recursive: true });
await Deno.writeTextFile(`${RUNS}/screen.json`, JSON.stringify({ steps, seeds: SEEDS, tried: settings.length, picked: pick, rows }, null, 1));
