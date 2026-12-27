/**
 * Plain pictures of a desert from the snapshots that look.ts saved: no captions, no labels, no colour but sand and rock.
 *
 *   node experiments/barchan/film.mjs film <look.json> <out.mp4> [seconds per snapshot = 9] [steps per frame = 16000]
 *       one clip from each saved snapshot, in order: the world is restored and run on while it is filmed
 *   node experiments/barchan/film.mjs start <look.json> <out.mp4> [seconds = 30] [steps per frame = 16000]
 *       the same world from its first step (it is made again from the seed and settings in the file, not from a snapshot)
 *   node experiments/barchan/film.mjs still <look.json> <which: 0..5 or last> <out.png> [width = 768]
 *       one snapshot as it was saved
 *   node experiments/barchan/film.mjs strip <look.json> <out.png> [width = 768]
 *       the first, third and last snapshots one above the other
 *
 * Needs Chrome and ffmpeg. Run one at a time.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const [mode, file, ...rest] = process.argv.slice(2);
const look = JSON.parse(readFileSync(file, 'utf8'));
const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'barchan', fileName: 'barchan' } },
});
const code = bundle[0].output[0].code;
const browser = await chromium.launch({ channel: 'chrome' });
const open = async (wide, high) => {
  const page = await browser.newPage();
  await page.setContent(`<canvas id="c" width="${wide}" height="${high}"></canvas>`);
  await page.addScriptTag({ content: code });
  return page;
};
const png = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

if (mode === 'film' || mode === 'start') {
  const [out, seconds = mode === 'start' ? '30' : '9', per = '16000'] = rest;
  const FPS = 30, frames = FPS * Number(seconds);
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const page = await open(1152, 576);
  for (const snap of mode === 'start' ? [null] : look.snapshots) {
    await page.evaluate(({ snap, per, settings }) => {
      const w = snap ? barchan.BarchanWorld.restore(barchan.unpackSnapshot(snap)) : new barchan.BarchanWorld(settings);
      const c = document.getElementById('c'), g = c.getContext('2d');
      window.next = () => { w.run(per); barchan.drawDesert(g, w, c.width, c.height); return c.toDataURL('image/jpeg', 0.9); };
    }, { snap, per: Number(per), settings: look.settings });
    for (let f = 0; f < frames; f += 10) {
      const shots = await page.evaluate(() => Array.from({ length: 10 }, () => window.next()));
      for (const s of shots) if (!ff.stdin.write(png(s))) await once(ff.stdin, 'drain');
    }
  }
  ff.stdin.end();
  await once(ff, 'close');
} else if (mode === 'still' || mode === 'strip') {
  const which = mode === 'still' ? [rest[0] === 'last' ? look.snapshots.length - 1 : Number(rest[0])] : [0, 2, look.snapshots.length - 1];
  const out = mode === 'still' ? rest[1] : rest[0];
  const wide = Number((mode === 'still' ? rest[2] : rest[1]) ?? 768), high = wide / 2;
  const page = await open(wide, high * which.length);
  const url = await page.evaluate(({ snaps, wide, high }) => {
    const c = document.getElementById('c'), g = c.getContext('2d');
    const one = document.createElement('canvas');
    one.width = wide; one.height = high;
    snaps.forEach((snap, k) => {
      const w = barchan.BarchanWorld.restore(barchan.unpackSnapshot(snap));
      barchan.drawDesert(one.getContext('2d'), w, wide, high);
      g.drawImage(one, 0, k * high);
    });
    return c.toDataURL('image/png');
  }, { snaps: which.map((k) => look.snapshots[k]), wide, high });
  // Fewer colours, so the file is small. The picture is the same.
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-i', '-', '-filter_complex', 'split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  ff.stdin.end(png(url));
  await once(ff, 'close');
} else throw new Error('film, still or strip');
await browser.close();
