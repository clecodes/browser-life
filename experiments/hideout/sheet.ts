/**
 * The blind sheet and the note's stills, from the saved full runs. Plain pictures: no text, no border, no legend.
 *
 *   deno run -A --no-lock experiments/hideout/sheet.ts [prefix]
 *
 * Writes runs/ideas-2026-12-24/hideout/blind/run-1.png to run-4.png (the end of the full runs on seeds 1 to 4) and
 * control-1.png to control-4.png (the end of the control runs), all drawn the same way at the same size.
 * Also prints, for each, the step and file size. With a prefix (for example rough-) it reads <prefix>seed-<n>.json and
 * <prefix>control-seed-<n>.json and writes to blind-<prefix without the dash>/ instead, so the first sheet is never replaced.
 */
import { HideoutWorld } from '../../apps/lab/src/hideout/kernel.ts';
import { worldPng } from './png.ts';

const dir = new URL('../../runs/ideas-2026-12-24/hideout/', import.meta.url);
const prefix = Deno.args[0] ?? '';
const folder = prefix ? `blind-${prefix.replace(/-$/, '')}` : 'blind';
await Deno.mkdir(new URL(`${folder}/`, dir), { recursive: true });
for (const [from, to] of [['seed', 'run'], ['control-seed', 'control']]) {
  for (const seed of [1, 2, 3, 4]) {
    const run = JSON.parse(await Deno.readTextFile(new URL(`${prefix}${from}-${seed}.json`, dir)));
    const w = HideoutWorld.restore(run.snapshots.at(-1));
    if (w.step !== run.steps) throw new Error(`${from}-${seed}: the last snapshot is not the end of the run`);
    const png = await worldPng(w, 2);
    await Deno.writeFile(new URL(`${folder}/${to}-${seed}.png`, dir), png);
    console.log(`${folder}/${to}-${seed}.png: step ${w.step}, ${w.cfg.width * 2} by ${w.cfg.height * 2}, ${Math.round(png.length / 1024)} KB`);
  }
}
