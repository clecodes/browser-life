/**
 * Plain films and stills of a lens world, from the snapshots a full run saved. No captions, no painted labels.
 * The light is drawn bending in every picture, in the control's too.
 *
 *   node experiments/lens/film.mjs film <run.json> <out.mp4>
 *       The world as it began, then five of the saved snapshots, each run on live for about two swings of the sun:
 *       clips of equal length with a moment of dark between them, under 60 seconds in all.
 *   node experiments/lens/film.mjs still <run.json> <which> <out.png> [width, default 800]
 *       One frozen picture. <which> is `start`, `end` or a snapshot number from 0. The sun is put straight overhead.
 *   node experiments/lens/film.mjs blind <run folder>
 *       <folder>/blind/run-1..4.png and control-1..4.png: the END of seed-<n>.json and control-seed-<n>.json, all
 *       drawn by the same code at the same size with the sun straight overhead.
 *
 * Needs Chrome and ffmpeg. Run one at a time.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const [mode, a, b, c, d] = process.argv.slice(2);
const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'lens', fileName: 'lens' } },
});
const code = bundle[0].output[0].code;
const browser = await chromium.launch({ channel: 'chrome' });
const open = async (wide) => {
  const page = await browser.newPage();
  await page.setContent(`<canvas id="c" width="${wide}" height="${Math.round((wide * 2) / 3)}"></canvas>`);
  await page.addScriptTag({ content: code });
  return page;
};
const load = (file) => JSON.parse(readFileSync(file, 'utf8'));
/** One frozen picture of a saved state (or of the start, when snap is null), the sun straight overhead. */
const still = async (run, snap, out, wide) => {
  const page = await open(wide);
  const url = await page.evaluate(({ settings, snap }) => {
    const w = snap ? lens.LensWorld.restore(snap) : new lens.LensWorld(settings);
    const el = document.getElementById('c');
    lens.drawWorld(el.getContext('2d'), w, el.width, el.height, 0);
    return el.toDataURL('image/png');
  }, { settings: run.settings, snap });
  writeFileSync(out, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  await page.close();
};

if (mode === 'film') {
  // Six clips: the start, then early, early, a sixth of the way, half way and the end. One cast of light a frame.
  const run = load(a), FPS = 30, PER = 8, n = run.snapshots.length;
  const clips = [null, ...[...new Set([0, 2, 3, 5, n - 1].filter((i) => i < n))].map((i) => run.snapshots[i])];
  const frames = Math.min(240, Math.floor((58 * FPS) / clips.length) - 8);
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '30', '-movflags', '+faststart', b], { stdio: ['pipe', 'inherit', 'inherit'] });
  const page = await open(960);
  const put = async (shots) => { for (const s of shots) if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain'); };
  for (const snap of clips) {
    await page.evaluate(({ settings, snap, PER }) => {
      const w = snap ? lens.LensWorld.restore(snap) : new lens.LensWorld(settings);
      const el = document.getElementById('c'), g = el.getContext('2d');
      window.next = () => { for (let k = 0; k < PER; k++) w.stepOnce(); lens.drawWorld(g, w, el.width, el.height); return el.toDataURL('image/jpeg', 0.9); };
      window.dark = () => { g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, el.width, el.height); return el.toDataURL('image/jpeg', 0.9); };
    }, { settings: run.settings, snap, PER });
    for (let f = 0; f < frames; f += 10) await put(await page.evaluate((n) => Array.from({ length: n }, () => window.next()), Math.min(10, frames - f)));
    await put(await page.evaluate(() => Array.from({ length: 8 }, () => window.dark())));
  }
  ff.stdin.end();
  await once(ff, 'close');
  console.log(`${clips.length} clips of ${frames} frames, starting at steps ${clips.map((s) => (s ? s.step : 0)).join(', ')}`);
} else if (mode === 'still') {
  const run = load(a);
  const snap = b === 'start' ? null : b === 'end' ? run.snapshots[run.snapshots.length - 1] : run.snapshots[Number(b)];
  await still(run, snap, c, Number(d ?? 800));
} else if (mode === 'blind') {
  mkdirSync(`${a}/blind`, { recursive: true });
  for (const [from, to] of [['seed', 'run'], ['control-seed', 'control']]) for (const n of [1, 2, 3, 4]) {
    const run = load(`${a}/${from}-${n}.json`), end = run.snapshots[run.snapshots.length - 1];
    if (end.step !== run.steps) console.log(`${from}-${n}: ended early, at step ${end.step}`);
    await still(run, end, `${a}/blind/${to}-${n}.png`, 800);
  }
} else throw new Error('film, still or blind');
await browser.close();
