/**
 * Plain films and stills of a followed line, drawn from the frames look.ts saved. Nothing is simulated here.
 * No captions, no labels, and no colour that is not a material in the world.
 *
 *   node experiments/longshot/film.mjs film  <shot.json> <out.mp4> [stills-dir]
 *   node experiments/longshot/film.mjs strip <out-dir> <name=shot.json> [<name=shot.json> ...]
 *
 * film:  the whole shot at 30 frames a second, every body on the line for the same time, then the founder's outline
 *        beside the last body's for three seconds. At most 60 seconds. With a stills dir it also writes the eight
 *        ordering stills in true order (still-1.png to still-8.png), the same eight shuffled with the key apart
 *        (shuffled/), a sheet of the eight (sheet.png) and the closing pair (pair.png).
 * strip: one picture per shot, <out-dir>/<name>.png: the eight stills in true order, left to right, nothing else.
 *
 * Needs Chrome and ffmpeg.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const [mode, ...rest] = process.argv.slice(2);
if (mode !== 'film' && mode !== 'strip') { console.error('usage: film.mjs film <shot.json> <out.mp4> [stills-dir] | strip <out-dir> <name=shot.json>...'); process.exit(2); }

const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'longshot', fileName: 'longshot' } },
});
const code = bundle[0].output[0].code;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
await page.addScriptTag({ content: code });
const png = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
const lastFrameOf = (shot, link) => shot.frames[link * shot.per + shot.per - 1];

if (mode === 'strip') {
  const [dir, ...items] = rest;
  mkdirSync(dir, { recursive: true });
  for (const item of items) {
    const [name, file] = item.split('=');
    const shot = JSON.parse(readFileSync(file, 'utf8'));
    const eight = shot.stills.map((link) => lastFrameOf(shot, link));
    const url = await page.evaluate((frames) => {
      const c = document.getElementById('c');
      c.width = frames.length * longshot.PANEL_W; c.height = longshot.PANEL_H;
      longshot.drawStrip(c.getContext('2d'), frames.map(longshot.unpackFrame));
      return c.toDataURL('image/png');
    }, eight);
    writeFileSync(`${dir}/${name}.png`, png(url));
    console.log(`${dir}/${name}.png  ${Math.round(png(url).length / 1024)} KB`);
  }
} else {
  const [file, out, stillsDir] = rest;
  const shot = JSON.parse(readFileSync(file, 'utf8'));
  // The film's numbers come from the same constants the frame budget in the kernel is made from.
  const { FPS, HOLD, FADE, PAIR, SECONDS, scale } = await page.evaluate((extent) => ({
    FPS: longshot.FILM_FPS, HOLD: longshot.FILM_HOLD, FADE: longshot.FILM_FADE, PAIR: longshot.FILM_PAIR, SECONDS: longshot.FILM_SECONDS,
    scale: longshot.filmScale(extent[0], extent[1]),
  }), shot.extent);
  const total = shot.frames.length + HOLD + FADE + PAIR;
  if (total > SECONDS * FPS) throw new Error(`the film would run ${(total / FPS).toFixed(1)} seconds; the limit is ${SECONDS}`);
  // Both ends as the film shows them: each at the end of its turn in front of the camera.
  const pair = [shot.looks[0].last, shot.looks[shot.looks.length - 1].last];
  await page.evaluate(() => { const c = document.getElementById('c'); c.width = longshot.FILM_W; c.height = longshot.FILM_H; });
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const write = async (urls) => { for (const u of urls) if (!ff.stdin.write(png(u))) await once(ff.stdin, 'drain'); };
  for (let i = 0; i < shot.frames.length; i += 30) {
    await write(await page.evaluate(({ batch, scale }) => {
      const c = document.getElementById('c'), g = c.getContext('2d');
      return batch.map((p) => { longshot.drawFrame(g, longshot.unpackFrame(p), 0, 0, c.width, c.height, scale); return c.toDataURL('image/jpeg', 0.92); });
    }, { batch: shot.frames.slice(i, i + 30), scale }));
  }
  // Hold the last frame, fade to the founder beside the last body, hold that.
  await write(await page.evaluate(({ frame, pair, HOLD, FADE, PAIR, scale }) => {
    const c = document.getElementById('c'), g = c.getContext('2d');
    const end = document.createElement('canvas'); end.width = c.width; end.height = c.height;
    longshot.drawPair(end.getContext('2d'), pair[0], pair[1], c.width, c.height);
    const shotEnd = document.createElement('canvas'); shotEnd.width = c.width; shotEnd.height = c.height;
    longshot.drawFrame(shotEnd.getContext('2d'), longshot.unpackFrame(frame), 0, 0, c.width, c.height, scale);
    const out = [];
    for (let k = 0; k < HOLD + FADE + PAIR; k++) {
      g.globalAlpha = 1; g.drawImage(shotEnd, 0, 0);
      g.globalAlpha = Math.max(0, Math.min(1, (k - HOLD + 1) / FADE)); g.drawImage(end, 0, 0);
      g.globalAlpha = 1;
      out.push(c.toDataURL('image/jpeg', 0.92));
    }
    return out;
  }, { frame: shot.frames[shot.frames.length - 1], pair, HOLD, FADE, PAIR, scale }));
  ff.stdin.end();
  await once(ff, 'close');
  console.log(`${out}  ${(total / FPS).toFixed(1)} s, ${shot.looks.length} bodies on the line, ${shot.per} frames each, ${scale} pixels a tile`);

  if (stillsDir) {
    mkdirSync(`${stillsDir}/shuffled`, { recursive: true });
    const eight = shot.stills.map((link) => lastFrameOf(shot, link));
    const made = await page.evaluate(({ eight, pair, scale }) => {
      const c = document.getElementById('c'), g = c.getContext('2d');
      const stills = eight.map((p) => { longshot.drawFrame(g, longshot.unpackFrame(p), 0, 0, c.width, c.height, scale); return c.toDataURL('image/png'); });
      longshot.drawPair(g, pair[0], pair[1], c.width, c.height);
      const pairUrl = c.toDataURL('image/png');
      // The sheet: the eight at a quarter of the film's size, four to a row, in true order.
      const s = document.createElement('canvas'); s.width = c.width; s.height = c.height / 2;
      const sg = s.getContext('2d');
      const one = document.createElement('canvas'); one.width = c.width; one.height = c.height;
      eight.forEach((p, k) => {
        longshot.drawFrame(one.getContext('2d'), longshot.unpackFrame(p), 0, 0, c.width, c.height, scale);
        sg.drawImage(one, (k % 4) * (c.width / 4), Math.floor(k / 4) * (c.height / 4), c.width / 4, c.height / 4);
      });
      return { stills, pairUrl, sheet: s.toDataURL('image/png') };
    }, { eight, pair, scale });
    made.stills.forEach((u, k) => writeFileSync(`${stillsDir}/still-${k + 1}.png`, png(u)));
    writeFileSync(`${stillsDir}/pair.png`, png(made.pairUrl));
    writeFileSync(`${stillsDir}/sheet.png`, png(made.sheet));
    // The same eight under letters, shuffled by a fixed rule of the seed; the key is in its own file.
    const order = made.stills.map((_, k) => k);
    let h = (shot.settings.seed * 2654435761 + (shot.settings.control ? 977 : 0)) >>> 0;
    for (let i = order.length - 1; i > 0; i--) { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + i) >>> 0; const j = h % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    if (order.every((v, i) => v === i)) order.reverse();
    order.forEach((k, slot) => writeFileSync(`${stillsDir}/shuffled/${'abcdefgh'[slot]}.png`, png(made.stills[k])));
    writeFileSync(`${stillsDir}/shuffled/key.json`, JSON.stringify({ note: 'letter -> place in the true order, 1 is the founder', key: Object.fromEntries(order.map((k, slot) => ['abcdefgh'[slot], k + 1])) }, null, 1));
    console.log(`${stillsDir}/: still-1..${made.stills.length}.png, sheet.png, pair.png, shuffled/`);
  }
}
await browser.close();
