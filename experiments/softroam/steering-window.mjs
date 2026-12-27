// Build and record from verified local frames. Requires Playwright and ffmpeg for recording only.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
// The input bundles come from the verified local cameras. No simulation or grading happens in the player.
const folder = process.argv[2];
if (!/^[a-z0-9-]+$/.test(folder)) throw Error('supply the name of a Soft Roam film directory');
const dir = 'runs/softroam/' + folder + '/';
const load = (f) => JSON.parse(readFileSync(dir + f + '.json', 'utf8'));
const shots = load('scenes'), info = load('notes');
assert(shots.length);
for (const shot of shots) {
  assert.equal(shot.left.frames.length, shot.right.frames.length);
  for (const lane of [shot.left, shot.right]) {
    lane.frames.forEach((f, i) => assert.equal(f.step, shot.start + i));
    for (const birth of lane.births) assert(birth.step > shot.start && birth.step < shot.start + lane.frames.length);
  }
}
const watch = dir + 'watch.html';
const template = readFileSync('experiments/softroam/steering-window.html', 'utf8');
const payload = JSON.stringify({ ...info, shots }).replaceAll('<', '\\u003c');
writeFileSync(watch, template.replace('__DATA__', () => payload));
if (process.argv[3] !== 'record') process.exit(0);
const { chromium } = await import('@playwright/test');
const browser = await chromium.launch({
  ...(process.env.BL_CHROME_PATH ? { executablePath: process.env.BL_CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--disable-gpu', '--disable-accelerated-2d-canvas'],
});
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(watch).href);
  await page.locator('#scene option').last().waitFor({ state: 'attached', timeout: 6000 });
  for (const quiet of [false, true]) {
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
      '3',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      dir + (quiet ? 'unlabelled.mp4' : 'film.mp4'),
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = once(sink, 'exit');
    let frames = 0;
    try {
      if (quiet) {
        await page.locator('#trails').uncheck();
        await page.locator('#quiet').check();
        await page.locator('#crowd').uncheck();
      }
      for (const i of quiet ? [0] : (info.record ?? shots.map((_, i) => i))) {
        console.log('Recording scene', i + 1);
        const max = await page.evaluate((index) => {
          choose(index);
          return +time.max;
        }, i);
        for (let t = 0; t <= max; t++) {
          const encoded = await page.evaluate((step) => {
            paint(step);
            return board.toDataURL('image/jpeg', .96).split(',')[1];
          }, t);
          const bytes = Buffer.from(encoded, 'base64');
          const n = t === max ? 34 : t === 0 ? 18 : max === 40 ? (t === 4 ? 16 : t % 2 ? 2 : 3)
            : info.halfSpeed?.includes(i) ? 2 : 1;
          for (let k = 0; k < n; k++) {
            if (!sink.stdin.write(bytes)) await once(sink.stdin, 'drain');
            frames++;
          }
        }
      }
    } finally {
      sink.stdin.end();
    }
    if ((await done)[0] !== 0 || errors.length) throw Error('recording failed ' + errors.join());
    console.log({ quiet, frames, seconds: frames / 24 });
  }
} finally {
  await browser.close();
}
