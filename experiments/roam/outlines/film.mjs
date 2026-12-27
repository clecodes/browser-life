/**
 * Six worlds side by side, one for each drawn body: first at a pace the eye can follow, then speeded up.
 *
 *   node experiments/roam/outlines/film.mjs runs/roam-outlines/drawn.json runs/roam-outlines/release film.mp4
 *
 * Needs ffmpeg and Chrome. Reads the .film files release.ts wrote (one byte a tile).
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [drawnFile, dir, out] = process.argv.slice(2);
const SLOW = 240, EVERY = 3, FAST = 100, SIZE = 128, HOLD = 60, SKIP = 720;
const drawn = JSON.parse(readFileSync(drawnFile, 'utf8')).drawn;
const films = drawn.map((_, i) => readFileSync(`${dir}/body${i + 1}-salt0-101.film`));
const frames = films[0].length / (SIZE * SIZE);
if (!Number.isInteger(frames) || films.some((f) => f.length !== films[0].length)) throw new Error('films differ in length');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
await page.setContent('<body style="margin:0"><canvas id="c" width="1280" height="960"></canvas></body>');
await page.evaluate(({ arts, SIZE }) => {
  const g = document.getElementById('c').getContext('2d');
  const T = 3, P = SIZE * T;
  const text = (s, x, y, size, col, weight = 400) => { g.font = `${weight} ${size}px system-ui`; g.fillStyle = col; g.fillText(s, x, y); };
  window.draw = (panels, head, note) => {
    g.fillStyle = '#0d1311'; g.fillRect(0, 0, 1280, 960);
    text(head, 32, 34, 22, '#e6ebe8', 600);
    g.textAlign = 'right'; text(note, 1248, 34, 17, '#93a09a'); g.textAlign = 'left';
    panels.forEach((b64, k) => {
      const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const X = 32 + (k % 3) * 416, Y = 104 + Math.floor(k / 3) * 456;
      g.fillStyle = '#111917'; g.fillRect(X, Y, P, P);
      let mine = 0, all = 0;
      const at = (x, y) => b[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const v = b[y * SIZE + x];
        if (v < 8) { if (v) { g.fillStyle = ['', '#14201e', '#172724', '#1a2f2a'][v]; g.fillRect(X + x * T, Y + y * T, T, T); } continue; }
        all++;
        const guest = v & 4;
        if (guest) mine++;
        // Untied sides show a dark line, so bodies that touch stay apart.
        g.fillStyle = guest ? '#ffb347' : '#4f6f86';
        g.fillRect(X + x * T, Y + y * T, v & 1 ? T : T - 1, v & 2 ? T : T - 1);
        if (at(x + 1, y) >= 8 && at(x, y + 1) >= 8 && (v & 3) === 3) g.fillRect(X + x * T, Y + y * T, T, T);
      }
      const rows = arts[k].split('/');
      const u = Math.min(6, 48 / rows.length);
      g.fillStyle = '#ffb347';
      rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') g.fillRect(X + x * u, Y - 52 + y * u, u - 0.7, u - 0.7); }));
      const pct = all ? (100 * mine) / all : 0;
      text(mine === 0 ? 'gone' : `${pct < 1 ? '<1' : Math.round(pct)}% of living cells`, X + 60, Y - 20, 19, mine === 0 ? '#ee6f57' : '#e6ebe8', 600);
    });
  };
}, { arts: drawn.map((o) => o.art), SIZE });

const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '24', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const put = async (f) => {
  const slow = f <= SLOW;
  const step = slow ? f * EVERY : (f - SLOW) * FAST + Math.floor(SKIP / FAST) * FAST;
  const panels = films.map((b) => b.subarray(f * SIZE * SIZE, (f + 1) * SIZE * SIZE).toString('base64'));
  const url = await page.evaluate((a) => { window.draw(...a); return document.getElementById('c').toDataURL('image/jpeg', 0.92); },
    [panels, 'Orange: the drawn body. Blue: bricks.', `${step.toLocaleString('en-US')} steps since the last one was added${slow ? '' : ', speeded up'}`]);
  const jpg = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
  return jpg;
};
let last;
for (let f = 0; f < frames; f++) last = await put(f);
for (let i = 0; i < HOLD; i++) if (!ff.stdin.write(last)) await new Promise((r) => ff.stdin.once('drain', r));
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await browser.close();
