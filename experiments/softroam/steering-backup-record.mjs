// Run from this checkout with the path to the generated evidence directory.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const dir = resolve(process.argv[2]);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(dir + '/watch.html').href);
  await page.locator('#scene option').last().waitFor({ state: 'attached', timeout: 7000 });
  const sink = spawn('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    '24',
    '-c:v',
    'mjpeg',
    '-i',
    'pipe:0',
    '-an',
    '-c:v',
    'libx264',
    '-threads',
    '2',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    dir + '/when-a-signal-goes-quiet.mp4',
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = once(sink, 'exit');
  let frames = 0;
  async function send(buf, n) {
    for (let j = 0; j < n; j++) if (!sink.stdin.write(buf)) await once(sink.stdin, 'drain');
    frames += n;
  }
  try {
    const schedule = await page.evaluate(() => {
      const lineup = [
        data.founders[0],
        ...data.dev,
        ...data.fresh.flatMap((f) => f.clips.map((_, i) => all[f.start + i])),
        data.trials[5],
        data.founders[1],
        data.trials[4],
        ...data.trials.slice(0, 4),
        food,
      ];
      return lineup.map((s) => all.indexOf(s));
    });
    for (const i of schedule) {
      const max = await page.evaluate((i) => {
        scene.value = i;
        choose();
        return +time.max;
      }, i);
      let final;
      for (let t = 0; t <= max; t += 1) {
        const b64 = await page.evaluate((t) => {
          paint(t);
          return board.toDataURL('image/jpeg', .96).split(',')[1];
        }, t);
        final = Buffer.from(b64, 'base64');
        await send(final, max === 40 ? (t < 4 ? (i === 1 ? 17 : 6) : 2) : 1);
      }
      await send(final, 22);
    }
  } finally {
    sink.stdin.end();
  }
  if ((await done)[0] !== 0 || errors.length) throw Error('recording failed ' + errors.join());
  console.log({ frames, seconds: frames / 24 });
} finally {
  await browser.close();
}
