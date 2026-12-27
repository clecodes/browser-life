// Build and record from verified local frames. Requires Playwright and ffmpeg for recording only.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
const base = 'experiments/softroam/steering-refills', dir = 'runs/softroam/refills/';
const read = (name) => JSON.parse(readFileSync(dir + name + '.json', 'utf8'));
const family = read('family'), films = {};
for (const site of [1219, 1358, 937]) {
  const arm = read('frames-' + site), actual = family.selected.find((s) => s.site === site);
  for (const [k, v] of Object.entries(arm)) {
    assert.deepEqual(v.result, actual.results[k]);
    assert.equal(v.frames.length, 321);
    v.frames.forEach((f, i) => assert.equal(f.step, i + actual.point.step));
    for (const b of v.result.births) {
      const born = v.frames[b.step - actual.point.step].cells.find((c) => c[0] === b.child);
      if (b.atSite) assert.equal(born[3], b.generation);
    }
  }
  films[site] = { ...arm, id: actual.id };
}
const nets = Object.fromEntries(family.networks.map((n) => [n.id, n]));
assert.deepEqual(nets[7815].net.with(13, -16), nets[7979].net);
assert.deepEqual(nets[7815].paths[1].path, nets[7979].paths[3].path);
assert.equal(family.kept.final[3], 108);
assert.equal(family.removed.births, 0);
const watch = dir + 'watch.html';
const html = readFileSync(base + '-watch.html', 'utf8');
writeFileSync(watch, html.replace('__DATA__', () => JSON.stringify({ films, nets })));
if (process.argv[2] !== 'record') process.exit(0);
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
      dir + (quiet ? 'four-generations-unlabelled.mp4' : 'four-generations.mp4'),
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = once(sink, 'exit');
    let frames = 0;
    try {
      if (quiet) {
        await page.locator('#quiet').check();
        await page.locator('#crowd').uncheck();
      }
      for (const i of quiet ? [0] : [0, 1, 2, 3, 4, 5]) {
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
          const n = t === max ? 34 : t === 0 ? 18 : max === 40 ? (t === 4 ? 16 : t % 2 ? 2 : 3) : 1;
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
