/**
 * Opens the dev page in Chrome, lets a short run play through both passes, and fails on any page error.
 *
 *   node experiments/longshot/check-page.mjs <port> [out.png]
 *
 * Start the lab first: cd apps/lab && npx vite --port <port> --strictPort
 */
import { chromium } from '@playwright/test';

const [port, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 1500 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// A missing favicon is the lab's, not this page's; any other failed request counts.
page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
await page.goto(`http://localhost:${port}/longshot/`);
await page.fill('#steps', '3000');
await page.dispatchEvent('#steps', 'change');
await page.waitForFunction(() => !document.getElementById('game').hidden, null, { timeout: 120000 });
const stills = await page.locator('#stills .still').count();
await page.click('#stills .still >> nth=0');
await page.click('#stills .still >> nth=3');
await page.click('#check');
const score = await page.textContent('#score');
const line = await page.textContent('#line');
const shown = await page.textContent('#error');
if (out) await page.screenshot({ path: out, fullPage: true });
await page.check('#control');
await page.waitForFunction(() => document.getElementById('phase').textContent.startsWith('The shot'), null, { timeout: 120000 });
await page.click('#play');
const paused = await page.textContent('#step');
await page.waitForTimeout(400);
const still = await page.textContent('#step');
await browser.close();
console.log(`stills ${stills}; ${score}`);
console.log(line);
console.log(`control arm reached its shot; pause holds the step: ${paused === still}`);
if (errors.length || shown || stills !== 8 || paused !== still) { console.error('FAILED', errors, shown); process.exit(1); }
console.log('page ok');
