/**
 * Can selection see a good skin if we plant one? Use seeds 5 and 6.
 *
 *   deno run -A --no-lock experiments/hideout/plant.ts <seed> <steps> [--control] [--draw <n>] [--still] [settings as JSON]
 *
 * Six of the 120 founders (5%), two on each kind of ground, are given a skin copied from another patch of that same
 * ground. The copy is a picture laid on by hand: it skips the rule, and young inherit it whole. Everything else is the
 * world as it is, so the other founders go on changing by copy errors.
 *
 * The readout is the share of animals that wear a planted picture. In the control the eye hunts as before but a random
 * animal dies, so there the share only drifts. --still stops copy errors, so the plants meet plain founders throughout.
 *
 * Writes runs/ideas-2026-12-24/hideout/plant-seed-<n>[-control][-still]-draw-<d>.json.
 */
import { BODY, CLEAR, hash, HideoutWorld, kindAt, PATCH } from '../../apps/lab/src/hideout/kernel.ts';

const args = [...Deno.args];
const take = (flag: string) => { const i = args.indexOf(flag); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const draw = Number(take('--draw') ?? 0);
const still = args.includes('--still');
const rest = args.filter((a) => !a.startsWith('--'));
const seed = Number(rest[0]), steps = Number(rest[1]);
if (!Number.isInteger(seed) || !Number.isInteger(steps)) throw new Error('usage: plant.ts <seed> <steps> [--control] [--draw <n>] [--still] [settings as JSON]');
const w = new HideoutWorld({ ...JSON.parse(rest[2] ?? '{}'), seed, ...(args.includes('--control') ? { control: true } : {}), ...(still ? { errorPer256: 0 } : {}) });
const control = w.cfg.control; // the label follows the world, however the setting was given
const W = w.cfg.width, H = w.cfg.height;

// Two animals on each kind of ground, each given a copy of a patch of that ground from somewhere else in its band.
const PER_GROUND = 2;
let planted = 0;
for (let kind = 0; kind < 3; kind++) {
  const here = w.slots.map((a, i) => ({ a, i })).filter(({ a }) => a && kindAt(w.cfg, 0, a.x) === kind && kindAt(w.cfg, 0, a.x + PATCH - 1) === kind);
  const band = [...Array(W).keys()].filter((x) => kindAt(w.cfg, 0, x) === kind);
  for (let n = 0; n < PER_GROUND && here.length; n++) {
    const { i } = here.splice(hash(seed, draw, kind * 10 + n, 400) % here.length, 1)[0];
    // The patch copied is from somewhere else: never one that overlaps the ground the animal itself sits on.
    const at = w.slots[i]!;
    let px = 0, py = 0;
    for (let k = 0; ; k++) {
      px = band[0] + hash(seed, draw, kind * 1000 + n * 100 + k, 401) % (band.length - PATCH); py = hash(seed, draw, kind * 1000 + n * 100 + k, 402) % (H - PATCH);
      if (Math.abs(px - at.x) >= PATCH || Math.abs(py - at.y) >= PATCH) break;
      if (k > 90) throw new Error('no other patch found');
    }
    const skin = new Uint8Array(PATCH * PATCH);
    for (let k = 0; k < skin.length; k++) skin[k] = BODY[k] ? w.ground[(py + Math.floor(k / PATCH)) * W + px + (k % PATCH)] : CLEAR;
    w.plant(i, skin);
    planted++;
  }
}

const share = () => w.slots.filter((a) => a?.painted).length;
const series: { step: number; animals: number; planted: number; caughtPer1000: number }[] = [];
const every = Math.max(1, Math.round(steps / 20));
let last = w.census();
console.log(`seed ${seed}${control ? ' control' : ''}${still ? ' still' : ''} draw ${draw}: planted ${planted} of ${w.living}`);
for (let t = 1; t <= steps; t++) {
  w.stepOnce();
  if (t % every === 0 || t === steps) {
    const c = w.census();
    if (c.residual !== 0) throw new Error('flesh lost or made');
    const strikes = c.catches + c.misses - last.catches - last.misses;
    series.push({ step: t, animals: c.animals, planted: share(), caughtPer1000: Math.round((1000 * (c.catches - last.catches)) / Math.max(1, strikes)) });
    last = c;
    console.log(`${String(t).padStart(7)}: ${share()} of ${c.animals} wear a planted picture; caught ${series.at(-1)!.caughtPer1000} of 1000 strikes`);
  }
}
const name = `plant-seed-${seed}${control ? '-control' : ''}${still ? '-still' : ''}-draw-${draw}`;
const dir = new URL('../../runs/ideas-2026-12-24/hideout/', import.meta.url);
await Deno.mkdir(dir, { recursive: true });
await Deno.writeTextFile(new URL(`${name}.json`, dir), JSON.stringify({ key: 'hideout', seed, draw, steps, control, still, settings: w.cfg, plantedAtStart: planted, plantedAtEnd: share(), animalsAtEnd: w.living, digest: w.digest(), series, end: w.snapshot() }));
console.log(`end: ${share()} of ${w.living}; wrote ${name}.json`);
