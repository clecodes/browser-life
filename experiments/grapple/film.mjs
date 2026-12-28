/**
 * Two plain films from the page's own drawing, at real speed.
 *   node experiments/grapple/film.mjs <start option> <steps first> <seconds> <out.mp4> [port]
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from '@playwright/test';
const [start, first, seconds, out, port = '5377'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(`http://localhost:${port}/grapple/`); await page.waitForFunction(() => window.grapple);
await page.click('#pause'); await page.selectOption('#start', start);
await page.evaluate((n) => { const w = window.grapple.world; while (w.step < n) w.stepOnce(); }, Number(first));
await page.click('#fight');
const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-i', '-', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
for (let f = 0; f < Number(seconds) * 30; f++) {
  const s = await page.evaluate(() => new Promise((done) => { const w = window.grapple.world; w.stepOnce(); w.stepOnce(); requestAnimationFrame(() => requestAnimationFrame(() => done(document.getElementById('tank').toDataURL('image/jpeg', 0.92)))); }));
  if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain');
}
ff.stdin.end(); await once(ff, 'close'); await browser.close();
