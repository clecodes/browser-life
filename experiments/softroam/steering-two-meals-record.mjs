// Run from this checkout with the path to the generated evidence directory.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const dir = resolve(process.argv[2]);
const quiet = process.argv[3] === '--quiet';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(dir + '/watch.html').href);
  await page.locator('#scene option').last().waitFor({ state: 'attached', timeout: 7000 });
  if (quiet) {
    await page.locator('#quiet').check();
    await page.locator('#crowd').uncheck();
  }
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
    ...(quiet ? ['-vf', 'crop=1368:536:36:188'] : []),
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
    dir + (quiet ? '/two-meals-unlabelled.mp4' : '/two-meals.mp4'),
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = once(sink, 'exit');
  let frames = 0;
  async function send(buf, n) {
    for (let j = 0; j < n; j++) if (!sink.stdin.write(buf)) await once(sink.stdin, 'drain');
    frames += n;
  }
  try {
    // Same timeline as the local player, with a hold when contact ends.
    const schedule = await page.evaluate(() => typeof confirmation === 'undefined' ? null : confirmation?.schedule)
      ?? [[0, 'output'], [1, 'output'], [2], [3], [5], [6, 'reset'], [7, 'reset'], [1, 'restore']];
    for (const [index, arm = 'output'] of quiet ? schedule.slice(0, 2) : schedule) {
      const [max, split, matched] = await page.evaluate(([i, a]) => {
        scene.value = String(i);
        mode.value = a;
        choose();
        return [+time.max, branch, garden];
      }, [index, arm]);
      for (let t = 0; t <= max; t++) {
        const jpg = await page.evaluate((step) => {
          paint(step);
          return board.toDataURL('image/jpeg', .97).split(',')[1];
        }, t);
        await send(
          Buffer.from(jpg, 'base64'),
          t === max ? 33 : t === 0 ? 18 : t === split && !matched ? 17 : t % 2 ? 2 : 3,
        );
      }
    }
  } finally {
    sink.stdin.end();
  }
  if ((await done)[0] !== 0 || errors.length) throw Error('recording failed ' + errors.join());
  console.log({ frames, seconds: frames / 24 });
} finally {
  await browser.close();
}
