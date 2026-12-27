/**
 * Plain pictures and a plain film of a saved carpet: ink on paper, no captions, no labels, no colour.
 * Reads runs/ideas-2026-12-24/scrawl/<run>.json and <run>.carpet, as written by look.ts. Needs ffmpeg for the film.
 *
 *   node experiments/scrawl/film.mjs film <run> <out.mp4> [stretches=6] [seconds each=10] [rows a frame=3]
 *       The view climbs the carpet, oldest first, through evenly spaced stretches from the first rows to the last.
 *       `stretches` may instead be a list of first rows, such as 0,60000,end ("end" is the last stretch of the carpet).
 *       Between stretches there is a hard cut. A cut is the only thing in the film that is not carpet.
 *   node experiments/scrawl/film.mjs strip <run> <out.png> <first row> <rows a column> [columns=1] [zoom=1]
 *       Carpet laid out in columns: each column reads upwards, and the next column to the right carries on.
 *   node experiments/scrawl/film.mjs ages <run> <out.png> [rows=512] [columns=4] [zoom=1]
 *       Evenly spaced stretches from the first rows (left) to the last (right).
 *   node experiments/scrawl/film.mjs ends <out.png> <rows> <zoom> <run> <run> ...
 *       The last rows of several runs side by side.
 *   node experiments/scrawl/film.mjs blind <out folder> <run prefix> <control prefix> <seed,seed,...>
 *       One picture of the end of each run, all made the same way: run-<n>.png and control-<n>.png.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { beside, Carpet, png } from './carpet.mjs';

const DIR = new URL('../../runs/ideas-2026-12-24/scrawl/', import.meta.url).pathname;
const [mode, ...rest] = process.argv.slice(2);

function load(run) {
  const about = JSON.parse(readFileSync(`${DIR}${run}.json`, 'utf8'));
  return new Carpet(new Uint8Array(readFileSync(`${DIR}${about.carpet}`)), about.settings.width);
}
const save = (path, picture) => { writeFileSync(path, png(picture)); console.log(`${path}: ${picture.width} x ${picture.height}`); };
/** Evenly spaced first rows for `n` stretches of `rows`, from the first rows of the carpet to its last. */
const spaced = (carpet, n, rows) => Array.from({ length: n }, (_, i) => Math.round(((carpet.rows - rows) * i) / Math.max(1, n - 1)));

if (mode === 'film') {
  const [run, out, stretches = '6', seconds = '10', perFrame = '3'] = rest;
  const carpet = load(run);
  const FPS = 60, ZOOM = 2, HIGH = 720, speed = Number(perFrame);
  const frames = FPS * Number(seconds), seen = HIGH / ZOOM, rows = frames * speed + seen;
  const wide = carpet.width * ZOOM;
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${wide}x${HIGH}`, '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const starts = stretches.includes(',') ? stretches.split(',').map((v) => (v === 'end' ? carpet.rows - rows : Number(v))) : spaced(carpet, Number(stretches), rows);
  for (const from of starts) {
    const tall = carpet.picture(from, from + rows, ZOOM);
    for (let f = 0; f < frames; f++) {
      const top = tall.height - HIGH - f * speed * ZOOM;
      if (!ff.stdin.write(tall.gray.subarray(top * wide, (top + HIGH) * wide))) await once(ff.stdin, 'drain');
    }
  }
  ff.stdin.end();
  await once(ff, 'close');
  console.log(`${out}: stretches of ${rows} rows starting at rows ${starts.join(', ')} of ${carpet.rows}`);
} else if (mode === 'strip') {
  const [run, out, first, rows, columns = '1', zoom = '1'] = rest;
  const carpet = load(run);
  save(out, beside(Array.from({ length: Number(columns) }, (_, i) => carpet.picture(Number(first) + i * Number(rows), Number(first) + (i + 1) * Number(rows), Number(zoom)))));
} else if (mode === 'ages') {
  const [run, out, rows = '512', columns = '4', zoom = '1'] = rest;
  const carpet = load(run);
  save(out, beside(spaced(carpet, Number(columns), Number(rows)).map((from) => carpet.picture(from, from + Number(rows), Number(zoom)))));
} else if (mode === 'ends') {
  const [out, rows, zoom, ...runs] = rest;
  save(out, beside(runs.map((run) => { const c = load(run); return c.picture(c.rows - Number(rows), c.rows, Number(zoom)); })));
} else if (mode === 'blind') {
  const [folder, runPrefix, controlPrefix, seeds] = rest;
  mkdirSync(folder, { recursive: true });
  // The same rule for both sets: the last 600 rows, two pixels a square.
  for (const seed of seeds.split(',')) {
    for (const [prefix, name] of [[runPrefix, 'run'], [controlPrefix, 'control']]) {
      const c = load(`${prefix}${seed}`);
      save(`${folder}/${name}-${seed}.png`, c.picture(c.rows - 600, c.rows, 2));
    }
  }
} else {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0]);
  process.exit(2);
}
