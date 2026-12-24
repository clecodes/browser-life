/**
 * Plain films of a crawl world: no captions, no colours, no charts.
 *
 *   node experiments/crawl/film.mjs world <seed> <out.mp4> <step,step,...>   the busiest stretch at each of those steps
 *   node experiments/crawl/film.mjs each <steps> <out.mp4> <seed,seed,...>   one lane a world, its middling body alone
 *
 * Needs Chrome and ffmpeg. "Middling" is the body of median speed, not the best.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const [mode, a, out, list] = process.argv.slice(2);
const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: new URL('film-entry.ts', import.meta.url).pathname, formats: ['iife'], name: 'crawl', fileName: 'crawl' } },
});
const code = bundle[0].output[0].code;
const FPS = 60, SECONDS = 10, PER = 10;
const browser = await chromium.launch({ channel: 'chrome' });
const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const open = async () => {
  const page = await browser.newPage();
  await page.setContent('<canvas id="c" width="1280" height="600"></canvas>');
  await page.addScriptTag({ content: code });
  return page;
};
const shoot = async (page, frames) => {
  for (let f = 0; f < frames; f += 10) {
    const shots = await page.evaluate(() => Array.from({ length: 10 }, () => window.next()));
    for (const s of shots) if (!ff.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(ff.stdin, 'drain');
  }
};

if (mode === 'world') {
  const page = await open();
  const starts = list.split(',').map(Number);
  // A clip runs on for 6,000 steps.
  if (starts.some((s, i) => i && s < starts[i - 1] + PER * FPS * SECONDS)) throw new Error('clips must start at least 6,000 steps apart');
  for (const at of starts) {
    await page.evaluate(({ seed, at, PER }) => {
      const w = window.w ??= new crawl.CrawlWorld({ seed });
      while (w.step < at) w.stepOnce();
      const W = w.cfg.width, across = 28;
      let best = -1, mid = 0;
      for (let x = 0; x < W; x += 2) {
        const n = w.bodies.filter((b) => Math.abs(((b.middle() - x) % W + 1.5 * W) % W - W / 2) < across / 2 - 3).length;
        if (n > best) { best = n; mid = x; }
      }
      const c = document.getElementById('c'), g = c.getContext('2d');
      window.next = () => { for (let k = 0; k < PER; k++) w.stepOnce(); crawl.drawWorld(g, w, { at: mid, across }, c.width, c.height); return c.toDataURL('image/jpeg', 0.92); };
    }, { seed: Number(a), at, PER });
    await shoot(page, FPS * SECONDS);
  }
} else {
  // Each world runs in its own page, so they run side by side; then its middling body is laid down alone in its lane.
  const found = await Promise.all(list.split(',').map(async (seed) => {
    const page = await open();
    return page.evaluate(({ seed, steps }) => {
      const w = new crawl.CrawlWorld({ seed });
      while (w.step < steps) w.stepOnce();
      const was = new Map(w.bodies.map((b) => [b.id, b.middle()]));
      for (let k = 0; k < 2000; k++) w.stepOnce();
      const v = w.bodies.filter((b) => was.has(b.id)).map((b) => ({ d: b.middle() - was.get(b.id), g: b.genome })).sort((p, q) => Math.abs(p.d) - Math.abs(q.d));
      const m = v[v.length >> 1];
      return { d: m.d, g: m.g };
    }, { seed: Number(seed), steps: Number(a) });
  }));
  console.log(JSON.stringify(found.map((f) => ({ d: f.d, points: f.g.points.length, wires: f.g.wires }))));
  const page = await open();
  await page.evaluate(({ found, PER }) => {
    const c = document.getElementById('c'), g = c.getContext('2d'), cfg = crawl.defaultCrawlConfig();
    const unit = 72, lane = c.height / found.length;
    const bodies = found.map(({ d, g: genome }) => {
      const m = structuredClone(genome);
      if (d < 0) for (const p of m.points) p[0] = -p[0]; // all drawn heading right; a mirror image crawls the same
      return new crawl.Body(m, 2);
    });
    window.next = () => {
      for (const b of bodies) for (let k = 0; k < PER; k++) b.move(cfg);
      g.fillStyle = '#0d1311'; g.fillRect(0, 0, c.width, c.height);
      bodies.forEach((b, i) => {
        const base = lane * (i + 1) - 24;
        g.fillStyle = '#1b2320'; g.fillRect(0, base, c.width, 18);
        const wide = c.width / unit;
        crawl.drawBody(g, b, Math.floor((b.middle() + 2) / (wide + 4)) * (wide + 4), base, unit, 0.5);
      });
      return c.toDataURL('image/jpeg', 0.92);
    };
  }, { found, PER });
  await shoot(page, FPS * 20);
}
ff.stdin.end();
await once(ff, 'close');
await browser.close();
