/**
 * A plain film of one hideout run, made from its saved snapshots: no captions, no labels, no added colour.
 *
 *   node experiments/hideout/film.mjs <run.json> <out.mp4> [seconds per snapshot, default 6] [strikes per frame, default 4]
 *
 * The film visits each saved snapshot in turn, from the founders to the end of the run. At each it restores the world
 * and lets it run on, so what moves on screen is the world itself: an animal goes when the eye catches it and a young
 * one settles near its parent. Then the world is held still and the ground is swapped under the same animals: every
 * band's ground moves one band along and back, then all of it turns plain and back.
 *
 * Needs Chrome and ffmpeg. At most 60 seconds.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const [from, out, secondsArg, perArg] = process.argv.slice(2);
if (!from || !out) throw new Error('usage: film.mjs <run.json> <out.mp4> [seconds per snapshot] [strikes per frame]');
const run = JSON.parse(readFileSync(from, 'utf8'));
const FPS = 30, SECONDS = Number(secondsArg ?? 6), PER = Number(perArg ?? 4);
const HOLD = [[0, 1.5], [1, 3], [0, 2], [3, 3], [0, 2.5]]; // layout, seconds: the ground swaps, world held still
const total = run.snapshots.length * SECONDS + HOLD.reduce((n, h) => n + h[1], 0);
if (total > 60) throw new Error(`the film would run ${total} seconds; at most 60`);

const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'hideout', fileName: 'hideout' } },
});
const code = bundle[0].output[0].code;
const browser = await chromium.launch({ channel: 'chrome' });
const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const page = await browser.newPage();
await page.setContent('<canvas id="c" width="1024" height="768"></canvas>');
await page.addScriptTag({ content: code });
const shoot = async (frames) => {
  for (let f = 0; f < frames; f += 10) {
    const shots = await page.evaluate((n) => Array.from({ length: n }, () => window.next()), Math.min(10, frames - f));
    for (const s of shots) if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain');
  }
};

for (const snapshot of run.snapshots) {
  await page.evaluate(({ snapshot, PER }) => {
    const w = window.w = hideout.HideoutWorld.restore(snapshot);
    const c = document.getElementById('c'), g = c.getContext('2d');
    window.next = () => { for (let k = 0; k < PER; k++) w.stepOnce(); hideout.drawWorld(g, w, c.width, c.height); return c.toDataURL('image/jpeg', 0.93); };
  }, { snapshot, PER });
  await shoot(FPS * SECONDS);
}
for (const [layout, seconds] of HOLD) {
  await page.evaluate((layout) => {
    const w = window.w, c = document.getElementById('c'), g = c.getContext('2d');
    w.setLayout(layout);
    hideout.drawWorld(g, w, c.width, c.height);
    const still = c.toDataURL('image/jpeg', 0.93);
    window.next = () => still;
  }, layout);
  await shoot(Math.round(FPS * seconds));
}
ff.stdin.end();
await once(ff, 'close');
await browser.close();
console.log(`${out}: ${total} seconds from ${run.snapshots.length} snapshots of seed ${run.seed}${run.settings.control ? ' (control)' : ''}`);
