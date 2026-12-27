/**
 * One body in one or more worlds, a JSON line a seed; the first seed can be filmed.
 *
 *   deno run -A --no-lock experiments/roam/outlines/release-job.ts '{"setting":{...},"resident":[...],"guest":[...],
 *     "art":"####/#..#","seeds":[101,102],"salt":0,"film":"file.bin"}'
 */
import type { Setting } from '../climb/spread.ts';
import { cellsOf } from './lot.ts';
import { release } from './release.ts';

const j = JSON.parse(Deno.args[0]) as { setting: Setting; resident: number[]; guest: number[]; art: string; seeds: number[]; salt?: number; film?: string };
const outline = cellsOf(j.art);
j.seeds.forEach((seed, k) => {
  const file = j.film && k === 0 ? Deno.openSync(j.film, { write: true, create: true, truncate: true }) : null;
  const r = release(j.setting, j.resident, j.guest, outline, seed, j.salt ?? 0, file ? (b) => { for (let at = 0; at < b.length;) at += file.writeSync(b.subarray(at)); } : undefined);
  file?.close();
  console.log(JSON.stringify(r));
});
