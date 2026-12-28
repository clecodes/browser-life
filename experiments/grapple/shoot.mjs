/** Stills of the page, and its errors. node experiments/grapple/shoot.mjs <start option> <skip steps> <out.png> [port] */
import { chromium } from '@playwright/test';
const [start, skip, out, port = '5377'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
const wrong = [];
page.on('pageerror', (e) => wrong.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); });
await page.goto(`http://localhost:${port}/grapple/`);
await page.waitForFunction(() => window.grapple);
if (start) { await page.selectOption('#start', start); }
await page.click('#fight');
await page.evaluate((n) => { const w = window.grapple.world; for (let i = 0; i < n; i++) w.stepOnce(); }, Number(skip));
await page.waitForTimeout(2500);
await page.screenshot({ path: out });
console.log(await page.evaluate(() => { const w = window.grapple.world; return { step: w.step, bodies: w.bodies.length, residual: w.residual(), torn: w.torn }; }), 'errors:', wrong);
await browser.close();
