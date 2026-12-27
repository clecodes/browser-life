/**
 * One full run of a hideout world, looked at about fifty times.
 *
 *   deno run -A --no-lock experiments/hideout/look.ts <seed> <steps> [--control] [settings as JSON] [--out <name>]
 *
 * Writes runs/ideas-2026-12-24/hideout/seed-<n>.json (or control-seed-<n>.json, or <name>.json): the settings, the time
 * series, the final digest, and snapshots at the start and at six evenly spaced steps. Throws if flesh is ever lost.
 *
 * The readouts that carry the claim:
 *  - caught: of 1,000 strikes by the world's own eye, how many caught an animal, beside what a blind eye would catch;
 *  - fresh eye: an eye that knows only the bare ground and learns nothing, on the home ground and with the ground moved
 *    along. It never hunts in the world, so it is a second opinion on whether skins hide, and on whether they hide only
 *    on their own ground.
 *  - unlike ground: read straight off the picture with no eye. Of 1,000 pixels of skin, how many differ from the ground
 *    they would cover (the middle animal, at its best slide of up to 4 pixels), at home and with the ground moved along;
 *    and how many animals match the ground beneath them as they sit.
 */
import { HideoutWorld, type Snapshot } from '../../apps/lab/src/hideout/kernel.ts';
import { line, type Point, readPoint } from './readouts.ts';

const args = [...Deno.args];
const take = (flag: string) => { const i = args.indexOf(flag); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const outName = take('--out');
const control = args.includes('--control');
const rest = args.filter((a) => a !== '--control');
const seed = Number(rest[0]), steps = Number(rest[1]);
if (!Number.isInteger(seed) || !Number.isInteger(steps) || steps < 100) throw new Error('usage: look.ts <seed> <steps> [--control] [settings as JSON] [--out <name>]');
const settings = { ...JSON.parse(rest[2] ?? '{}'), seed, ...(control ? { control: true } : {}) };

const w = new HideoutWorld(settings);
const POINTS = 50, SNAPS = 6, ROUNDS = 150;
const every = Math.max(1, Math.round(steps / POINTS)), snapEvery = Math.max(1, Math.round(steps / SNAPS));
let last = w.census();
// The first point is the founders, before any strike: the fresh eye's own starting pair.
const series: Point[] = [readPoint(w, last, ROUNDS)], snapshots: Snapshot[] = [w.snapshot()];
const started = Date.now();
console.log(`seed ${seed}${w.cfg.control ? ' (control: a random animal dies)' : ''}, ${steps} steps, settings ${JSON.stringify(w.cfg)}`);
console.log(line(series[0]));
for (let t = 1; t <= steps; t++) {
  w.stepOnce();
  if (t % 500 === 0 && w.census().residual !== 0) throw new Error(`flesh lost or made at step ${t}`);
  if (t % every === 0 || t === steps) {
    const p = readPoint(w, last, ROUNDS);
    last = w.census();
    series.push(p);
    console.log(line(p));
  }
  if ((t % snapEvery === 0 && snapshots.length < SNAPS) || t === steps) snapshots.push(w.snapshot());
}
const census = w.census();
if (census.residual !== 0) throw new Error('flesh lost or made');
const name = outName ?? `${w.cfg.control ? 'control-' : ''}seed-${seed}`;
const dir = new URL('../../runs/ideas-2026-12-24/hideout/', import.meta.url);
await Deno.mkdir(dir, { recursive: true });
await Deno.writeTextFile(new URL(`${name}.json`, dir), JSON.stringify({ key: 'hideout', seed, steps, settings: w.cfg, census, digest: w.digest(), seconds: Math.round((Date.now() - started) / 1000), series, snapshots }));
console.log(`done in ${Math.round((Date.now() - started) / 1000)} s: digest ${w.digest()}, wrote ${name}.json`);
