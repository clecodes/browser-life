/**
 * A plain film of one sheet, and plain stills. No captions, no labels, no colour for a family or a table.
 *
 *   node experiments/jigsaw/film.mjs film <seed> <out.mp4>          the film, from runs/ideas-2026-12-24/jigsaw/seed-<n>.json
 *   node experiments/jigsaw/film.mjs stills <seed> <folder>         first.png, last.png, control-last.png, pull.png
 *   node experiments/jigsaw/film.mjs blind <folder>                 run-1..4.png and control-1..4.png: the last saved sheet of each run
 *   node experiments/jigsaw/film.mjs sheet <run name> <out.png> [n] one saved sheet of one run file alone (the last, or the n-th)
 *
 * The film has two parts.
 *   1. The saved sheets in order (sweep 1,999, then six evenly spaced to the end), each running on for 120 sweeps, so
 *      two or three pulls are seen at each age. The yellow line is a pull: it follows the cheapest route as far as the
 *      pull reaches. Dark red is the gap left by cells that died.
 *   2. The first saved sheet on the left and the last on the right, both held still, and the same four pulls made on
 *      each: 200% of the side, down the picture and across it, from two seams. Nothing dies in this part.
 *
 * Needs Chrome and ffmpeg. One pass, one page.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const RUNS = 'runs/ideas-2026-12-24/jigsaw';
const [mode, a, b, c] = process.argv.slice(2);
const load = (name) => JSON.parse(readFileSync(`${RUNS}/${name}.json`, 'utf8'));
const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'jigsaw', fileName: 'jigsaw' } },
});
const code = bundle[0].output[0].code;
const SIDE = 768, GAP = 16, EDGE = 8, W = 2 * SIDE + GAP + 2 * EDGE, H = SIDE + 2 * EDGE, FPS = 30, PULL = 200;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent(`<canvas id="c" width="${W}" height="${H}"></canvas><canvas id="one" width="${SIDE}" height="${SIDE}"></canvas>`);
await page.addScriptTag({ content: code });
const png = (file, url) => { const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'); writeFileSync(file, buf); console.log(`${file}: ${Math.round(buf.length / 1024)} KB`); };
/** One sheet alone, nothing else: the same call for every still and every blind picture. */
const alone = (sheet) => page.evaluate(({ sheet, SIDE }) => {
  const c = document.getElementById('one'), g = c.getContext('2d');
  jigsaw.drawSheet(g, jigsaw.JigsawWorld.restore(sheet), 0, 0, SIDE);
  return c.toDataURL('image/png');
}, { sheet, SIDE });
/** Left and right sheets held still with one pull drawn on both, `part` of the way along (0 to 1). */
const pulls = [[0, 0], [1, 64], [0, 128], [1, 192]];
const setPair = (first, last) => page.evaluate(({ first, last, SIDE, GAP, EDGE, PULL, W, H }) => {
  const c = document.getElementById('c'), g = c.getContext('2d');
  const ws = [jigsaw.JigsawWorld.restore(first), jigsaw.JigsawWorld.restore(last)];
  window.costs = (dir, seam) => ws.map((w) => w.route(dir, seam).cost);
  window.pair = (dir, seam, part) => {
    g.fillStyle = '#0d1311'; g.fillRect(0, 0, W, H);
    ws.forEach((w, i) => {
      const r = w.route(dir, seam), reach = Math.min(r.cost, Math.floor((w.S * PULL) / 100));
      jigsaw.drawSheet(g, w, EDGE + i * (SIDE + GAP), EDGE, SIDE, r.cost < 0 ? undefined : { path: r.path, upto: Math.round(reach * part) });
    });
  };
}, { first, last, SIDE, GAP, EDGE, PULL, W, H });

if (mode === 'film') {
  const run = load(`seed-${a}`), sheets = run.sheets.filter((s) => s.step !== 249);
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', b], { stdio: ['pipe', 'inherit', 'inherit'] });
  const shoot = async (frames) => {
    for (let f = 0; f < frames; f += 10) {
      const shots = await page.evaluate((n) => Array.from({ length: n }, () => window.next()), Math.min(10, frames - f));
      for (const s of shots) if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain');
    }
  };
  // Part 1: each saved sheet runs on, one sweep a frame.
  for (const sheet of sheets) {
    await page.evaluate(({ sheet, SIDE, W, H }) => {
      const c = document.getElementById('c'), g = c.getContext('2d'), w = jigsaw.JigsawWorld.restore(sheet);
      let shown = null;
      window.next = () => {
        w.stepOnce();
        const t = w.last;
        if (t && t.step === w.step && t.cost >= 0) shown = { at: w.step, path: t.path, upto: Math.min(t.cost, t.pull) };
        const age = shown ? w.step - shown.at : 99;
        g.fillStyle = '#0d1311'; g.fillRect(0, 0, W, H);
        jigsaw.drawSheet(g, w, (W - SIDE) / 2, (H - SIDE) / 2, SIDE, shown && age < 24 ? { path: shown.path, upto: Math.round(shown.upto * Math.min(1, (age + 1) / 10)) } : undefined);
        return c.toDataURL('image/jpeg', 0.9);
      };
    }, { sheet, SIDE, W, H });
    await shoot(FPS * 4);
  }
  // Part 2: the same pulls on the first and the last sheet.
  await setPair(sheets[0], sheets[sheets.length - 1]);
  for (const [dir, seam] of pulls) {
    console.log(`pull ${PULL}% dir ${dir} seam ${seam}: route costs first, last = ${await page.evaluate(([d, s]) => window.costs(d, s), [dir, seam])} (side 256)`);
    await page.evaluate(({ dir, seam, FPS }) => {
      let f = 0;
      window.next = () => { window.pair(dir, seam, Math.min(1, f++ / (FPS * 3.5))); return document.getElementById('c').toDataURL('image/jpeg', 0.9); };
    }, { dir, seam, FPS });
    await shoot(FPS * 6);
  }
  ff.stdin.end();
  await once(ff, 'close');
} else if (mode === 'stills') {
  mkdirSync(b, { recursive: true });
  const run = load(`seed-${a}`), control = load(`control-seed-${a}`), sheets = run.sheets.filter((s) => s.step !== 249);
  png(`${b}/first.png`, await alone(sheets[0]));
  png(`${b}/last.png`, await alone(sheets[sheets.length - 1]));
  png(`${b}/control-last.png`, await alone(control.sheets[control.sheets.length - 1]));
  await setPair(sheets[0], sheets[sheets.length - 1]);
  png(`${b}/pull.png`, await page.evaluate(([d, s]) => { window.pair(d, s, 1); return document.getElementById('c').toDataURL('image/png'); }, pulls[0]));
} else if (mode === 'blind') {
  mkdirSync(a, { recursive: true });
  for (const kind of ['run', 'control']) for (const seed of [1, 2, 3, 4]) {
    const r = load(`${kind === 'run' ? '' : 'control-'}seed-${seed}`);
    png(`${a}/${kind}-${seed}.png`, await alone(r.sheets[r.sheets.length - 1]));
  }
} else if (mode === 'sheet') {
  const r = load(a);
  png(b, await alone(r.sheets[c === undefined ? r.sheets.length - 1 : Number(c)]));
} else console.log('film.mjs film <seed> <out.mp4> | stills <seed> <folder> | blind <folder> | sheet <run name> <out.png> [n]');
await browser.close();
