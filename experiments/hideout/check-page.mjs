/**
 * Open the dev page in Chrome, use each control once, and save a screenshot. The dev server must be running.
 *
 *   node experiments/hideout/check-page.mjs <port> <out.png>
 */
import { chromium } from '@playwright/test';

const [port, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1100, height: 1100 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://localhost:${port}/hideout/`);
await page.fill('#seed', '5'); // a screen seed, so that checking the page is not a look at seeds 1 to 4
await page.dispatchEvent('#seed', 'change');
await page.waitForFunction(() => Number(document.getElementById('step').textContent.replace(/,/g, '')) > 300);
await page.click('#skip');
await page.waitForFunction(() => Number(document.getElementById('step').textContent.replace(/,/g, '')) > 20000, null, { timeout: 60000 });
const home = await page.textContent('#layout');
await page.click('#ground');
const moved = await page.textContent('#layout');
await page.click('#pause');
const paused = await page.textContent('#pause');
await page.screenshot({ path: out });
await page.selectOption('#kind', 'rough');
await page.waitForFunction(() => Number(document.getElementById('step').textContent.replace(/,/g, '')) < 20000);
await page.selectOption('#control', 'lot');
await page.waitForFunction(() => Number(document.getElementById('step').textContent.replace(/,/g, '')) < 20000);
console.log(JSON.stringify({ home, moved, paused, caught: await page.textContent('#caught'), errors }));
await browser.close();
