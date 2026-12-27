/**
 * Plain pictures of a dance meadow from the snapshots look.ts saved: no captions, no labels, one colour.
 *
 *   node experiments/dance/film.mjs film <run.json> <out.mp4> [seconds a snapshot, default 9]
 *       each saved snapshot in turn, run on from where it was saved (at most 60 seconds in all)
 *   node experiments/dance/film.mjs still <run.json> <out.png> [which snapshot, default the last] [pixels, default 800]
 *       one snapshot as it was saved, not run on
 *   node experiments/dance/film.mjs blind <folder of run files> <out folder>
 *       the end of seed-1..4.json as run-1..4.png and of control-seed-1..4.json as control-1..4.png, all made the same way
 *
 * A still is the whole meadow with the glow lying on it at that step (the last 384 steps of every flight), saved with
 * at most 64 colours to keep the file small. Needs Chrome and ffmpeg. One pass, nothing in parallel.
 */
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const [mode, runFile, out, a, b] = process.argv.slice(2);
if (!['film', 'still', 'blind'].includes(mode) || !out) { console.error('see the top of this file'); process.exit(2); }
const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'dance', fileName: 'dance' } },
});
const code = bundle[0].output[0].code;
const browser = await chromium.launch({ channel: 'chrome' });
const open = async (size) => {
  const page = await browser.newPage();
  await page.setContent(`<canvas id="c" width="${size}" height="${size}"></canvas>`);
  await page.addScriptTag({ content: code });
  return page;
};
const load = (file) => JSON.parse(readFileSync(file, 'utf8'));

async function still(page, snap, file) {
  const png = await page.evaluate((s) => {
    const c = document.getElementById('c');
    dance.drawMeadow(c.getContext('2d'), dance.DanceWorld.restore(s), c.width, c.height);
    return c.toDataURL('image/png');
  }, snap);
  writeFileSync(`${file}.full.png`, Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'));
  const ff = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', `${file}.full.png`, '-vf', 'split[a][b];[a]palettegen=max_colors=64:stats_mode=single[p];[b][p]paletteuse=dither=none', '-f', 'image2', `${file}.small.png`], { stdio: 'inherit' });
  if (ff.status !== 0) throw new Error('ffmpeg failed');
  renameSync(`${file}.small.png`, file);
  spawnSync('rm', ['-f', `${file}.full.png`]);
}

if (mode === 'still') {
  const run = load(runFile);
  await still(await open(Number(b ?? 800)), run.snapshots[a === undefined ? run.snapshots.length - 1 : Number(a)], out);
} else if (mode === 'blind') {
  mkdirSync(out, { recursive: true });
  const page = await open(800);
  for (const [from, to] of [['seed', 'run'], ['control-seed', 'control']]) {
    for (const n of [1, 2, 3, 4]) {
      const run = load(`${runFile}/${from}-${n}.json`);
      const last = run.snapshots[run.snapshots.length - 1];
      if (last.step !== run.steps) throw new Error(`${from}-${n} has no snapshot of its end`);
      await still(page, last, `${out}/${to}-${n}.png`);
    }
  }
} else {
  const run = load(runFile);
  const FPS = 30, PER = 4, seconds = Math.min(Number(a ?? 9), Math.floor(60 / run.snapshots.length));
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const page = await open(960);
  for (const snap of run.snapshots) {
    await page.evaluate(({ snap, PER }) => {
      const c = document.getElementById('c'), g = c.getContext('2d');
      const w = dance.DanceWorld.restore(snap);
      window.next = () => { for (let k = 0; k < PER; k++) w.stepOnce(); dance.drawMeadow(g, w, c.width, c.height); return c.toDataURL('image/jpeg', 0.92); };
    }, { snap, PER });
    for (let f = 0; f < FPS * seconds; f += 10) {
      const shots = await page.evaluate(() => Array.from({ length: 10 }, () => window.next()));
      for (const s of shots) if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain');
    }
  }
  ff.stdin.end();
  await once(ff, 'close');
}
await browser.close();
