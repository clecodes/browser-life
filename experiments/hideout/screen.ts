/**
 * A short liveness screen over settings, on seeds 5 and 6 ONLY. It does not judge the effect.
 *
 *   deno run -A --no-lock experiments/hideout/screen.ts [steps, default 60000] [--only <n>,<n>,...] [--list]
 *
 * Alive means, on both seeds: not extinct (animals at the end), not frozen (the eye still catches and young are still
 * born in the last tenth of the run), and still turning over (in that last tenth at least one birth per 100 steps, and
 * at least one young one born with a skin that nobody wore when the last tenth began, whether or not it lived).
 * The other numbers printed are for reading, not for the verdict.
 *
 * Writes runs/ideas-2026-12-24/hideout/screen.json (or screen-<list>.json with --only), with the end of each run saved
 * so that it can be looked at (still.ts reads it through --screen), and prints how many settings were tried.
 */
import { type HideoutConfig, HideoutWorld } from '../../apps/lab/src/hideout/kernel.ts';
import { freshEye, toneGap } from './readouts.ts';

const SEEDS = [5, 6];
/** The first design: what the kernel's defaults were when the first eight settings were screened. */
const FIRST = { ground: 'rough', minSkin: 226 } as const;
/** The settings tried, each written out in full so that the list does not move when the defaults do. Number 9 was picked. */
export const SETTINGS: { name: string; settings: Partial<HideoutConfig> }[] = [
  { name: 'rough ground, skin must fill half the body (the first design)', settings: { ...FIRST } },
  { name: 'rough, coarse glance too (the spec\'s first repair)', settings: { ...FIRST, coarse: true } },
  { name: 'rough, errors in a quarter of copies', settings: { ...FIRST, errorPer256: 64 } },
  { name: 'rough, an error in every copy', settings: { ...FIRST, errorPer256: 256 } },
  { name: 'rough, prey memory counts half', settings: { ...FIRST, groundWeight: 2, preyWeight: 1 } },
  { name: 'rough, no prey memory in the score', settings: { ...FIRST, preyWeight: 0 } },
  { name: 'rough, no shuffling', settings: { ...FIRST, shufflePer1024: 0 } },
  { name: 'rough, skin must fill three quarters of the body', settings: { ...FIRST, minSkin: 336 } },
  // Added after the first eight were looked at: on rough ground every run ended as plain grey discs, or as lace.
  { name: 'woven ground, skin must fill half the body', settings: { ground: 'woven', minSkin: 226 } },
  { name: 'woven ground, skin must fill nine tenths of the body', settings: { ground: 'woven', minSkin: 400 } },
  { name: 'woven ground, nine tenths, coarse glance too', settings: { ground: 'woven', minSkin: 400, coarse: true } },
  { name: 'woven ground, nine tenths, no prey memory in the score', settings: { ground: 'woven', minSkin: 400, preyWeight: 0 } },
  { name: 'rough ground, nine tenths, coarse glance too', settings: { ground: 'rough', minSkin: 400, coarse: true } },
];

const args = [...Deno.args];
const take = (flag: string) => { const i = args.indexOf(flag); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const only = take('--only')?.split(',').map(Number);
if (args.includes('--list')) { SETTINGS.forEach((s, i) => console.log(`${i}: ${s.name} ${JSON.stringify(s.settings)}`)); Deno.exit(0); }
const steps = Number(args.find((a) => !a.startsWith('--')) ?? 60000);
const tried = SETTINGS.map((s, i) => ({ ...s, index: i })).filter((s) => !only || only.includes(s.index));
const rows = [];
for (const s of tried) {
  const perSeed = [];
  for (const seed of SEEDS) {
    const w = new HideoutWorld({ ...s.settings, seed });
    const tail = steps - Math.round(steps / 10);
    let at = w.census(), skinsBefore = new Set<string>(), newSkins = 0, births = 0;
    for (let t = 1; t <= steps; t++) {
      w.stepOnce();
      if (t === tail) { at = w.census(); births = w.births; skinsBefore = new Set(w.slots.filter((a) => a).map((a) => a!.skin.join(''))); }
      // Young born in this step (they carry the step they were born in), counted even if they are caught later.
      if (t > tail && w.births !== births) { births = w.births; for (const a of w.slots) if (a && a.born === t - 1 && !skinsBefore.has(a.skin.join(''))) newSkins++; }
    }
    const c = w.census();
    if (c.residual !== 0) throw new Error('flesh lost or made');
    const lateBirths = c.births - at.births, lateCatches = c.catches - at.catches;
    const alive = c.animals > 0 && lateCatches > 0 && lateBirths * 100 >= steps - tail && newSkins > 0;
    const fresh = freshEye(w, 150);
    perSeed.push({ seed, alive, animals: c.animals, lateBirths, lateCatches, newSkins, stillborn: c.stillborn, crowded: c.crowded, caughtPer1000Late: Math.round((1000 * lateCatches) / (steps - tail)), freshHome: fresh.home, freshAway: fresh.away, blind: fresh.blind, toneGap: toneGap(w), area: w.slots.filter((x) => x).map((x) => x!.area).sort((p, q) => p - q)[w.living >> 1] ?? 0, digest: w.digest(), end: w.snapshot() });
  }
  const alive = perSeed.every((p) => p.alive);
  rows.push({ index: s.index, name: s.name, settings: s.settings, alive, perSeed });
  console.log(`${s.index} ${alive ? 'ALIVE' : 'NOT ALIVE'}: ${s.name} ${JSON.stringify(s.settings)}`);
  for (const p of perSeed) console.log(`    seed ${p.seed}: ${p.animals} animals; last tenth: ${p.lateBirths} births, ${p.lateCatches} catches, ${p.newSkins} young born with a new skin; stillborn ${p.stillborn}, no room ${p.crowded}; (to read, not to judge: caught ${p.caughtPer1000Late} of 1000, fresh eye home ${p.freshHome} away ${p.freshAway} blind ${p.blind}, tone gap ${p.toneGap}, middle skin area ${p.area})`);
}
console.log(`settings tried: ${tried.length}, on seeds ${SEEDS.join(' and ')}, ${steps} steps each; alive: ${rows.filter((r) => r.alive).length}`);
const dir = new URL('../../runs/ideas-2026-12-24/hideout/', import.meta.url);
await Deno.mkdir(dir, { recursive: true });
await Deno.writeTextFile(new URL(`screen${only ? `-${only.join('-')}` : ''}.json`, dir), JSON.stringify({ key: 'hideout', seeds: SEEDS, steps, tried: tried.length, rows }, null, 1));
