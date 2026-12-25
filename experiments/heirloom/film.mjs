/**
 * A plain film and plain stills of Heirloom tanks, from the snapshots look.ts saved. No captions, no labels, no
 * colour for a family: the drawing is the page's own (apps/lab/src/heirloom/draw.ts).
 *
 *   node experiments/heirloom/film.mjs film <run.json> <out.mp4> [seconds a part, default 8]
 *       The tank from its start, then from six saved moments spread evenly over the time it had animals (the last
 *       one is the last saved moment with any animal alive), eight seconds each (480 steps), a blink between.
 *   node experiments/heirloom/film.mjs stills <runs dir> <docs dir>
 *       Four stills into <docs dir>, and the blind sheet into <runs dir>/blind: run-1..4.png and control-1..4.png.
 *       Every tank of the full runs died out, so the end of a run is an empty tank. The blind sheet and the stills
 *       are drawn at one common step instead: the latest readout at which all eight tanks still held at least 20
 *       animals (compare.ts prints the same step).
 *
 * Needs Chrome and ffmpeg.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const [mode, a, b, seconds] = process.argv.slice(2);
if (!['film', 'stills'].includes(mode) || !a || !b) throw new Error('usage: film.mjs film <run.json> <out.mp4> | stills <runs dir> <docs dir>');
const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'heirloom', fileName: 'heirloom' } },
});
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
await page.addScriptTag({ content: bundle[0].output[0].code });
const load = (file) => JSON.parse(readFileSync(file, 'utf8'));

if (mode === 'film') {
  const run = load(a), SIZE = 1080, FPS = 30, SECONDS = Number(seconds ?? 8), PER = 2;
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-movflags', '+faststart', b], { stdio: ['pipe', 'inherit', 'inherit'] });
  const send = async (s) => { if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain'); };
  const living = run.snapshots.filter((x) => x.animals.length > 0), parts = Math.min(6, living.length);
  const picks = Array.from({ length: parts }, (_, k) => living[Math.round(((k + 1) * living.length) / parts) - 1]);
  console.log(`parts: the start, then steps ${picks.map((x) => `${x.step} (${x.animals.length} animals)`).join(", ")}`);
  // null stands for the tank as it starts.
  for (const shot of [null, ...picks]) {
    await page.evaluate(({ shot, settings, SIZE, PER }) => {
      const c = document.getElementById('c'), g = c.getContext('2d');
      c.width = c.height = SIZE;
      const w = shot ? heirloom.HeirloomWorld.restore(shot) : new heirloom.HeirloomWorld(settings);
      window.next = () => { for (let k = 0; k < PER; k++) w.stepOnce(); heirloom.drawWorld(g, w, SIZE); return c.toDataURL('image/jpeg', 0.9); };
      window.blank = () => { g.fillStyle = '#000'; g.fillRect(0, 0, SIZE, SIZE); return c.toDataURL('image/jpeg', 0.9); };
    }, { shot, settings: run.settings, SIZE, PER });
    for (let f = 0; f < FPS * SECONDS; f += 10) for (const s of await page.evaluate(() => Array.from({ length: 10 }, () => window.next()))) await send(s);
    const dark = await page.evaluate(() => window.blank());
    for (let f = 0; f < 6; f++) await send(dark);
  }
  ff.stdin.end();
  await once(ff, 'close');
} else {
  /** Writes one picture. A docs still has a size limit: it is drawn again a little smaller until it fits. */
  const png = async (file, fn, arg, limit = Infinity) => {
    for (let size = arg.size ?? arg.width; ; size = Math.round(size * 0.9)) {
      const s = await page.evaluate(fn, arg.size ? { ...arg, size } : { ...arg, width: size });
      const bytes = Buffer.from(s.slice(s.indexOf(',') + 1), 'base64');
      if (bytes.length > limit) continue;
      writeFileSync(file, bytes);
      console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB at ${size} px`);
      return;
    }
  };
  /** One saved moment of a tank, drawn as the page draws it. */
  const tank = ({ shot, size }) => {
    const c = document.getElementById('c'), g = c.getContext('2d');
    c.width = c.height = size;
    heirloom.drawWorld(g, heirloom.HeirloomWorld.restore(shot), size);
    return c.toDataURL('image/png');
  };
  /** Several tanks side by side in one picture, a gap between. */
  const tanks = ({ shots, settings, size, across }) => {
    const c = document.getElementById('c'), g = c.getContext('2d'), gap = 12, down = Math.ceil(shots.length / across);
    c.width = across * size + (across - 1) * gap; c.height = down * size + (down - 1) * gap;
    g.fillStyle = '#14110d'; g.fillRect(0, 0, c.width, c.height);
    shots.forEach((shot, i) => {
      const w = shot ? heirloom.HeirloomWorld.restore(shot) : new heirloom.HeirloomWorld(settings);
      if (!shot) for (let t = 0; t < 100; t++) w.stepOnce();
      g.save(); g.translate((i % across) * (size + gap), Math.floor(i / across) * (size + gap));
      heirloom.drawWorld(g, w, size); g.restore();
    });
    return c.toDataURL('image/png');
  };
  /** Rows of outlines from one tank's end: the three largest groups of close relatives (mother and daughter left out,
   *  2 to 4 births apart from the row's first animal), then a row of animals that share no ancestor in four mothers. */
  const families = ({ shot, width, per }) => {
    const w = heirloom.HeirloomWorld.restore(shot), all = w.animals;
    const groups = all.map((x) => [x, ...all.filter((y) => { const d = heirloom.birthsApart(x, y); return y !== x && d >= 2 && d <= 4; })]).sort((p, q) => q.length - p.length);
    const rows = [], used = new Set();
    for (const grp of groups) {
      if (rows.length === 3) break;
      if (grp.some((x) => used.has(x.id))) continue;
      grp.forEach((x) => used.add(x.id));
      rows.push(grp.slice(0, per));
    }
    const strangers = [];
    for (const x of all) if (strangers.length < per && strangers.every((y) => heirloom.birthsApart(x, y) === 0)) strangers.push(x);
    rows.push(strangers);
    const c = document.getElementById('c'), g = c.getContext('2d');
    c.width = width; c.height = Math.round((width / per) * rows.length);
    heirloom.drawRows(g, rows.map((row) => row.map((x) => x.r)), c.width, c.height);
    return c.toDataURL('image/png');
  };
  const runs = [1, 2, 3, 4].map((s) => load(`${a}/seed-${s}.json`)), controls = [1, 2, 3, 4].map((s) => load(`${a}/control-seed-${s}.json`));
  const lastPopulated = (r) => Math.max(0, ...r.series.filter((x) => x.step > 0 && x.animals >= 20).map((x) => x.step));
  const common = Math.min(...[...runs, ...controls].map(lastPopulated));
  const at = (r) => { const shot = r.snapshots.find((x) => x.step === common); if (!shot) throw new Error(`no snapshot at step ${common}`); return shot; };
  console.log(`common step ${common}: animals ${runs.map((r) => at(r).animals.length).join(" ")} and, control, ${controls.map((r) => at(r).animals.length).join(" ")}`);
  mkdirSync(`${a}/blind`, { recursive: true });
  mkdirSync(b, { recursive: true });
  for (let i = 0; i < 4; i++) {
    await png(`${a}/blind/run-${i + 1}.png`, tank, { shot: at(runs[i]), size: 800 });
    await png(`${a}/blind/control-${i + 1}.png`, tank, { shot: at(controls[i]), size: 800 });
  }
  // The life of the first tank: its start, then a third and two thirds of the way through the time it had animals,
  // then the last saved moment with any animal alive.
  const living = runs[0].snapshots.filter((x) => x.animals.length > 0);
  const life = [null, ...[1, 2, 3].map((k) => living[Math.round((k * living.length) / 3) - 1])];
  console.log(`life of the first tank: the start, then steps ${life.slice(1).map((x) => `${x.step} (${x.animals.length} animals)`).join(", ")}`);
  await png(`${b}/life-of-a-tank.png`, tanks, { shots: life, settings: runs[0].settings, size: 560, across: 2 }, 290_000);
  await png(`${b}/families.png`, families, { shot: at(runs[0]), width: 1200, per: 8 }, 290_000);
  await png(`${b}/families-control.png`, families, { shot: at(controls[0]), width: 1200, per: 8 }, 290_000);
  await png(`${b}/four-tanks.png`, tanks, { shots: runs.map(at), settings: runs[0].settings, size: 560, across: 2 }, 290_000);
}
await browser.close();
