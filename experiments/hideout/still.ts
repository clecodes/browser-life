/**
 * Stills from a saved run: the world's own picture, no captions.
 *
 *   deno run -A --no-lock experiments/hideout/still.ts <run.json> <out.png> [--snap <n>] [--layout <0|1|2|3>] [--zoom <n>] [--screen <seed>]
 *
 * --snap picks one of the run's saved snapshots (0 is the start; the default is the last, the end of the run).
 * --screen reads a one-setting screen file (screen-<n>.json) and takes the end of that seed's run.
 * --layout swaps the ground under the same animals first: 1 or 2 moves every band's ground along, 3 is plain ground.
 */
import { HideoutWorld } from '../../apps/lab/src/hideout/kernel.ts';
import { worldPng } from './png.ts';

const args = [...Deno.args];
const take = (flag: string) => { const i = args.indexOf(flag); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const snap = take('--snap'), layout = take('--layout'), zoom = Number(take('--zoom') ?? 2), screenSeed = take('--screen');
const [from, out] = args;
if (!from || !out) throw new Error('usage: still.ts <run.json> <out.png> [--snap <n>] [--layout <0|1|2|3>] [--zoom <n>]');
const run = JSON.parse(await Deno.readTextFile(from));
// A full run keeps a list of snapshots; a plant run keeps its end; a screen file keeps the end of each seed's run.
const saved = screenSeed !== undefined ? run.rows[0].perSeed.find((p: { seed: number }) => p.seed === Number(screenSeed)).end : run.snapshots ? run.snapshots.at(snap === undefined ? -1 : Number(snap)) : run.end;
const w = HideoutWorld.restore(saved);
if (layout !== undefined) w.setLayout(Number(layout));
const png = await worldPng(w, zoom);
await Deno.writeFile(out, png);
console.log(`${out}: step ${w.step}, layout ${w.layout}, ${Math.round(png.length / 1024)} KB`);
