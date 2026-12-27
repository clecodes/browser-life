/**
 * Plain pictures of suitor worlds from the runs that look.ts saved: no captions, no labels, one ink.
 *
 *   node experiments/suitor/film.mjs film <out.mp4> [--control] [--short] [--dir <runs dir>] [--seeds 1,2,3,4]
 *       Four tanks, two by two, at matched steps: the founders, then each of the six saved states, run on live.
 *       Each tank shows the square quarter of itself that holds the most suitors when the clip starts.
 *   node experiments/suitor/film.mjs stills <out dir> [--dir <runs dir>] [--seeds 1,2,3,4]
 *       lineups-choice.png and lineups-control.png (every suitor at the end, a band a tank), through-time.png (a row a
 *       tank, the commonest outline at 16 looks, choice above control), tanks-end.png (the film's last view, still).
 *   node experiments/suitor/film.mjs blind <out dir> [--dir <runs dir>] [--seeds 1,2,3,4]
 *       run-<n>.png and control-<n>.png: the whole tank at the end of each run, drawn the same way.
 *
 * Needs Chrome and ffmpeg.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const args = process.argv.slice(2);
const take = (flag, fallback) => { const i = args.indexOf(flag); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const dir = take('--dir', 'runs/ideas-2026-12-24/suitor');
const seeds = take('--seeds', '1,2,3,4').split(',').map(Number);
const flag = (name) => { const i = args.indexOf(name); if (i >= 0) args.splice(i, 1); return i >= 0; };
const controlFilm = flag('--control');
const short = flag('--short'); // one second a clip, to try the tool
const [mode, out] = args;
if (!['film', 'stills', 'blind'].includes(mode) || !out) throw new Error('usage: film.mjs film <out.mp4> | stills <dir> | blind <dir>');

const load = (arm, seed) => JSON.parse(readFileSync(`${dir}/${arm}seed-${seed}.json`, 'utf8'));
const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'suitor', fileName: 'suitor' } },
});
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
await page.addScriptTag({ content: bundle[0].output[0].code });
await page.evaluate(() => {
  const c = document.getElementById('c');
  window.g = c.getContext('2d');
  // `gutter` fills the picture with a paler line colour first, so that tanks drawn side by side are seen to be apart.
  window.size = (w, h, gutter = false) => { c.width = w; c.height = h; g.fillStyle = gutter ? '#39434b' : suitor.PAPER; g.fillRect(0, 0, w, h); };
  window.png = () => c.toDataURL('image/png');
  window.unhex = (s) => Int32Array.from({ length: suitor.FRAME }, (_, y) => parseInt(s.slice(y * 6, y * 6 + 6), 16));
  // Every suitor's outline, in the order the animals are kept (oldest first).
  window.suitorsOf = (w) => w.animals.filter((a) => a.sex === suitor.SUITOR).map((a) => a.rows);
  // The corner of the square of this side that holds the most standing suitors.
  window.busiest = (w, side) => {
    const n = w.cfg.size;
    let best = -1, at = { x: 0, y: 0, side };
    for (let y = 0; y < n; y += 16) for (let x = 0; x < n; x += 16) {
      let k = 0;
      for (const a of w.animals) if (a.sex === suitor.SUITOR && ((a.x - x + n) % n) < side - 12 && ((a.x - x + n) % n) >= 12 && ((a.y - y + n) % n) < side - 6 && ((a.y - y + n) % n) >= 18) k++;
      if (k > best) { best = k; at = { x, y, side }; }
    }
    return at;
  };
});
const save = async (name) => {
  const url = await page.evaluate(() => png());
  const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  writeFileSync(`${out}/${name}`, bytes);
  console.log(`${out}/${name}: ${Math.round(bytes.length / 1024)} KB`);
};
const SIDE = 532, GAP = 8, VIEW = 133; // a tank's square on the film, and the part of the world it shows at 4 to 1
const place = (k) => ({ x: GAP / 2 + (k % 2) * (SIDE + GAP), y: GAP / 2 + (k >> 1) * (SIDE + GAP) });

if (mode === 'film') {
  const runs = seeds.map((s) => load(controlFilm ? 'control-' : '', s));
  const FPS = 30;
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  await page.evaluate(({ w, h }) => size(w, h, true), { w: 2 * (SIDE + GAP), h: 2 * (SIDE + GAP) });
  const chapters = [{ seconds: short ? 1 : 5, states: runs.map((r) => ({ founders: r.settings })) }];
  for (let k = 0; k < runs[0].snapshots.length; k++) chapters.push({ seconds: short ? 1 : 9, states: runs.map((r) => ({ snapshot: r.snapshots[k] })) });
  for (const ch of chapters) {
    await page.evaluate(({ states, places, SIDE, VIEW }) => {
      const worlds = states.map((s) => (s.snapshot ? suitor.SuitorWorld.restore(s.snapshot) : new suitor.SuitorWorld(s.founders)));
      const views = worlds.map((w) => busiest(w, VIEW));
      const c = document.getElementById('c');
      window.next = () => {
        worlds.forEach((w, k) => { w.stepOnce(); suitor.drawWorld(g, w, places[k].x, places[k].y, SIDE, views[k]); });
        return c.toDataURL('image/jpeg', 0.93);
      };
    }, { states: ch.states, places: seeds.map((_, k) => place(k)), SIDE, VIEW });
    for (let f = 0; f < FPS * ch.seconds; f += 10) {
      const shots = await page.evaluate(() => Array.from({ length: 10 }, () => window.next()));
      for (const s of shots) if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain');
    }
  }
  ff.stdin.end();
  await once(ff, 'close');
  console.log(`${out}: ${chapters.reduce((n, c) => n + c.seconds, 0)} seconds`);
} else if (mode === 'blind') {
  mkdirSync(out, { recursive: true });
  for (const [arm, name] of [['', 'run'], ['control-', 'control']]) for (const seed of seeds) {
    const r = load(arm, seed);
    await page.evaluate(({ snapshot }) => { size(768, 768); suitor.drawWorld(g, suitor.SuitorWorld.restore(snapshot), 0, 0, 768); }, { snapshot: r.snapshots.at(-1) });
    await save(`${name}-${seed}.png`);
  }
} else {
  mkdirSync(out, { recursive: true });
  const both = [['', 'choice'], ['control-', 'control']].map(([arm, name]) => ({ name, runs: seeds.map((s) => load(arm, s)) }));
  // Every suitor at the end, a block a tank, ten in a row.
  for (const { name, runs } of both) {
    await page.evaluate(({ ends }) => {
      const tanks = ends.map((s) => suitorsOf(suitor.SuitorWorld.restore(s)));
      const scale = 3, across = 16, gap = 24;
      const sizes = tanks.map((t) => suitor.lineupSize(t.length, across, scale));
      size(sizes[0].wide + 2 * gap, sizes.reduce((n, s) => n + s.high + gap, gap));
      let y = gap;
      tanks.forEach((t, k) => { suitor.drawLineup(g, t, across, gap, y, scale); y += sizes[k].high + gap; });
    }, { ends: runs.map((r) => r.snapshots.at(-1)) });
    await save(`lineups-${name}.png`);
  }
  // The commonest outline at 16 looks through each run: a row a tank, the chosen runs above the control runs.
  await page.evaluate(({ rows }) => {
    const scale = 3, across = 16, gap = 18;
    const one = suitor.lineupSize(across, across, scale);
    size(one.wide + 2 * gap, rows.length * one.high + gap * 3);
    rows.forEach((r, k) => suitor.drawLineup(g, r.map(unhex), across, gap, gap + k * one.high + (k >= rows.length / 2 ? gap : 0), scale));
  }, {
    rows: both.flatMap(({ runs }) => runs.map((r) => {
      const n = r.series.length - 1;
      return Array.from({ length: 16 }, (_, i) => r.series[Math.round(((i + 1) * n) / 16)].looks[0]?.[0] ?? '0'.repeat(144));
    })),
  });
  await save('through-time.png');
  // The four chosen tanks at the end, as the film frames them.
  await page.evaluate(({ ends, places, SIDE, VIEW, total }) => {
    size(total, total, true);
    ends.forEach((s, k) => { const w = suitor.SuitorWorld.restore(s); suitor.drawWorld(g, w, places[k].x, places[k].y, SIDE, busiest(w, VIEW)); });
  }, { ends: both[0].runs.map((r) => r.snapshots.at(-1)), places: seeds.map((_, k) => place(k)), SIDE, VIEW, total: 2 * (SIDE + GAP) });
  await save('tanks-end.png');
}
await browser.close();
