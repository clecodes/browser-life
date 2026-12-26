/**
 * A film and a trail picture of a dish (docs/moves-2026-12-26/PROMPT.md, "film first"): the lab page's own picture, frame by frame, and the still that draws
 * each outer cell's path over its last 400 steps. A probe: it scores nothing.
 *
 *   deno run -A --no-lock experiments/softroam/moves-film.ts --from dish.bin.gz --out runs/softroam/moves/films/name [--ov '{...}'] [--give food+fast] [--run 400] [--steps 1600] [--every 4] [--side 768]
 *   deno run -A --no-lock experiments/softroam/moves-film.ts --founders 1 --run 60000 --out ... --ov '{"moves":1}'
 *
 * --from: a kept dish, woken under --ov (a dish kept without `moves` wakes with the still network). --founders: a dish from identical founders (BODIES_WORLD
 * with --ov over it). --give: half of the bodies get this hand network (moves-versus.ts) and every copy error is switched off. --run: steps before the film.
 * Writes out/frames/f00000.png ..., out/film.mp4 when ffmpeg is there, out/trail.png (the trail picture at the last step) and out/trail-first.png (at the
 * first frame). Prints the paths.
 */
import { gunzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { SoftRoamSession } from '../../apps/lab/src/softroam/view.ts';
import { roamHash, type SoftRoamConfig } from '../../apps/lab/src/softroam/kernel.ts';
import { BODIES_WORLD } from '../../apps/lab/src/softroam/inner.ts';
import { encodePng } from '../bodies/png.ts';
import { named } from './moves-versus.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
for (const k of Object.keys(a)) if (!['from', 'founders', 'out', 'ov', 'give', 'run', 'steps', 'every', 'side'].includes(k)) throw new Error(`unknown option --${k}`);
const ov: Partial<SoftRoamConfig> = JSON.parse(a.ov ?? '{}');
const off: Partial<SoftRoamConfig> = a.give ? { mut: 0, jobMut: 0, traitMut: 0, planMut: 0, movesMut: 0 } : {};
const scale = Math.round(Number(a.side ?? 768) / 64);
const seed = a.founders ? Number(a.founders) : 0;
const session = a.from
  ? new SoftRoamSession({ seed: 1, start: 'inner', overrides: { ...ov, ...off } }, scale, new Uint8Array(gunzipSync(readFileSync(a.from))))
  : new SoftRoamSession({ seed, start: 'inner', overrides: { ...BODIES_WORLD, ...ov } }, scale);
const w = session.world;
if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
if (a.give) {
  const give = named(a.give);
  const first = new Map<number, number>();
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) first.set(w.body[c], Math.min(first.get(w.body[c]) ?? Infinity, w.cid[c]));
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    const outer = w.hostOf[c] >= 0 ? w.hostOf[c] : c;
    if (roamHash(77, 0, first.get(w.body[outer])!, 1) & 1) w.setMoves(c, give);
  }
}
const run = Number(a.run ?? 400), steps = Number(a.steps ?? 1600), every = Number(a.every ?? 4);
const out = a.out;
rmSync(`${out}/frames`, { recursive: true, force: true });
mkdirSync(`${out}/frames`, { recursive: true });
const side = w.size * scale;
for (let done = 0; done < run; ) { const n = Math.min(1000, run - done); session.advance(n, 1e9); done += n; }
if (!session.trails) throw new Error('this dish has no moves: nothing to trail');
writeFileSync(`${out}/trail-first.png`, encodePng(1024, 1024, session.trails.picture(w, 1024)));
let n = 0;
for (let s = 0; s <= steps; s += every) {
  if (s > 0) session.advance(every, 1e9);
  const f = session.frame('garden', 1);
  writeFileSync(`${out}/frames/f${String(n++).padStart(5, '0')}.png`, encodePng(side, side, new Uint8Array(f.pixels.buffer, f.pixels.byteOffset, f.pixels.length)));
}
writeFileSync(`${out}/trail.png`, encodePng(1024, 1024, session.trails.picture(w, 1024)));
let film = '(no ffmpeg: frames only)';
try {
  const r = new Deno.Command('ffmpeg', { args: ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${out}/frames/f%05d.png`, '-pix_fmt', 'yuv420p', '-crf', '20', `${out}/film.mp4`] }).outputSync();
  if (r.success) { film = `${out}/film.mp4`; rmSync(`${out}/frames`, { recursive: true, force: true }); }
} catch { /* frames stay */ }
console.log(`FILM seed ${w.cfg.seed} steps ${w.step - steps} to ${w.step} (${n} frames, one every ${every} steps): ${film} | trail pictures ${out}/trail-first.png ${out}/trail.png | residual ${w.census().residual}`);
