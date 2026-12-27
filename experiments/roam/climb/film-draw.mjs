/**
 * Draws the film from film-data.ts: a slowed close-up of a few moments, each named outline in its own colour and
 * everything else dimmed, beside a chart of who holds the world over the whole run.
 *
 *   node experiments/roam/climb/film-draw.mjs <dir with data.json> captions.json
 *
 * captions.json is one line of text a chapter. Writes film.mp4 (needs ffmpeg and Chrome).
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [dir, captionFile] = process.argv.slice(2);
const data = JSON.parse(readFileSync(`${dir}/data.json`, 'utf8'));
const captions = JSON.parse(readFileSync(captionFile, 'utf8'));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent('<body style="margin:0"><canvas id="c" width="1280" height="800"></canvas></body>');
await page.evaluate(({ data, captions }) => {
  const g = document.getElementById('c').getContext('2d');
  const COL = ['#2f3633', '#56605b', '#e9b949', '#5fb0f0', '#ee6f57', '#8ddc84'];
  const V = data.view, T = 728 / V, X = 24, Y = 48;
  const text = (s, x, y, size, col, weight = 400) => { g.font = `${weight} ${size}px system-ui`; g.fillStyle = col; g.fillText(s, x, y); };
  const wrap = (s, x, y, size, col, width) => {
    g.font = `400 ${size}px system-ui`;
    let line = '';
    for (const word of s.split(' ')) {
      if (g.measureText(`${line} ${word}`).width > width) { text(line, x, y, size, col); y += size * 1.35; line = word; } else line = line ? `${line} ${word}` : word;
    }
    text(line, x, y, size, col);
  };
  // `from` and `p`: the chart's cursor is part way from the last chapter to this one, and the picture waits.
  window.draw = (k, f, skipFrom, p) => {
    const ch = data.chapters[k];
    const fr = ch.frames[f];
    const step = skipFrom === null ? fr.step : skipFrom + (ch.step - skipFrom) * p;
    g.fillStyle = '#0d1311'; g.fillRect(0, 0, 1280, 800);
    g.globalAlpha = skipFrom === null ? 1 : 0.12 + 0.88 * Math.max(0, (p - 0.8) / 0.2);
    for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
      const c = fr.row[y * V + x];
      const px = X + x * T, py = Y + y * T;
      if (typeof c === 'number') { if (c > 0) { g.fillStyle = ['', '#111c1c', '#13211f', '#152623'][c]; g.fillRect(px, py, T, T); } continue; }
      const same = (dx, dy) => { const o = x + dx < 0 || x + dx >= V || y + dy < 0 || y + dy >= V ? c : fr.row[(y + dy) * V + x + dx]; return typeof o !== 'number' && o[0] === c[0]; };
      const l = same(-1, 0) ? 0 : 1.5, r = same(1, 0) ? 0 : 1.5, u = same(0, -1) ? 0 : 1.5, d = same(0, 1) ? 0 : 1.5;
      g.fillStyle = COL[c[1]];
      g.fillRect(px + l, py + u, T - l - r + (r ? 0 : 0.5), T - u - d + (d ? 0 : 0.5));
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#26302c'; g.strokeRect(X, Y, 728, 728);
    text(skipFrom === null ? 'Close-up, slowed down' : 'Skipping ahead…', X, 34, 16, '#93a09a');
    const RX = 784;
    text(`Step ${(Math.round(step / 100) * 100).toLocaleString('en-US')}`, RX, 44, 30, '#e6ebe8', 600);
    wrap(captions[k], RX, 80, 19, skipFrom === null ? '#e6ebe8' : '#66716c', 470);
    // The named outlines, drawn to one scale, with how much of the living world each holds right now.
    const at = skipFrom === null ? fr.share : data.shares[Math.min(data.shares.length - 1, Math.round(step / 1000))];
    data.forms.forEach((form, i) => {
      const y0 = 200 + i * 72;
      const rows = form.art.split('/');
      g.fillStyle = COL[i + 2];
      rows.forEach((row, y) => [...row].forEach((cc, x) => { if (cc === '#') g.fillRect(RX + x * 10, y0 + y * 10, 9.5, 9.5); }));
      text(form.name, RX + 70, y0 + 20, 18, '#e6ebe8', 600);
      g.fillStyle = '#1a2421'; g.fillRect(RX + 70, y0 + 30, 330, 10);
      g.fillStyle = COL[i + 2]; g.fillRect(RX + 70, y0 + 30, 330 * at[i + 2], 10);
      text(`${Math.round(100 * at[i + 2])}%`, RX + 412, y0 + 41, 18, '#e6ebe8');
    });
    g.fillStyle = COL[1]; g.fillRect(RX, 492, 14, 14);
    text('Grey: half-grown bodies, lone cells and rare shapes', RX + 24, 504, 15, '#93a09a');
    // Who holds the world, start to finish.
    const CX = RX, CY = 560, W = 470, H = 190, N = data.shares.length - 1;
    text('Share of all living cells, whole run', CX, CY - 14, 15, '#93a09a');
    g.save();
    g.beginPath(); g.rect(CX, CY, (W * step) / data.steps, H); g.clip();
    g.fillStyle = '#1c2522'; g.fillRect(CX, CY, W, H);
    const base = data.shares.map(() => 0);
    data.forms.forEach((_, i) => {
      g.beginPath();
      data.shares.forEach((r, n) => { const x = CX + (W * n) / N, y = CY + H * (1 - base[n]); n ? g.lineTo(x, y) : g.moveTo(x, y); });
      for (let n = N; n >= 0; n--) { base[n] += data.shares[n][i + 2]; g.lineTo(CX + (W * n) / N, CY + H * (1 - base[n])); }
      g.fillStyle = COL[i + 2]; g.fill();
    });
    g.restore();
    g.strokeStyle = '#26302c'; g.strokeRect(CX, CY, W, H);
    g.fillStyle = '#e6ebe8'; g.fillRect(CX + (W * step) / data.steps - 1, CY, 2, H);
    text('0', CX, CY + H + 20, 13, '#93a09a');
    g.textAlign = 'right'; text(data.steps.toLocaleString('en-US'), CX + W, CY + H + 20, 13, '#93a09a'); g.textAlign = 'left';
  };
}, { data, captions });

const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '24', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', `${dir}/film.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
const put = async (args) => {
  const url = await page.evaluate((a) => { window.draw(...a); return document.getElementById('c').toDataURL('image/jpeg', 0.95); }, args);
  if (!ff.stdin.write(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
};
const SKIP = 60;
for (let k = 0; k < data.chapters.length; k++) {
  const from = k === 0 ? 0 : data.chapters[k - 1].frames.at(-1).step;
  for (let i = 0; i < SKIP; i++) await put([k, 0, from, i / SKIP]);
  for (let f = 0; f < data.chapters[k].frames.length; f++) await put([k, f, null, 0]);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await browser.close();
