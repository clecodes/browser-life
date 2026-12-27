/**
 * Opens the dev-only /tape/ page in Chrome, forks early, waits, ticks the control, and saves a screenshot.
 *
 *   cd apps/lab && npx vite --port 5310 --strictPort      (in another shell)
 *   node experiments/tape/check-page.mjs <out.png> [saved run file to load]
 */
import { chromium } from '@playwright/test';

const [out, runFile] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1320, height: 1000 } });
const bad = [];
page.on('pageerror', (e) => bad.push(String(e)));
// The lab has no favicon, so Chrome logs one 404 on every page.
page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && bad.push(m.text()));
const number = async (id) => Number((await page.textContent(`#${id}`)).replaceAll(',', ''));
await page.goto('http://localhost:5310/tape/');
await page.fill('#forkStep', '400');
await page.dispatchEvent('#forkStep', 'change');
await page.waitForFunction(() => Number(document.getElementById('since').textContent.replaceAll(',', '')) > 600, null, { timeout: 60000 });
const plain = { step: await number('step'), since: await number('since'), distinct: await page.textContent('#distinct'), residual: await page.textContent('#residual') };
await page.check('#cut');
await page.waitForFunction(() => Number(document.getElementById('since').textContent.replaceAll(',', '')) > 300, null, { timeout: 60000 });
const control = { since: await number('since'), kinds: await page.textContent('#kinds'), residual: await page.textContent('#residual') };
let loaded = null;
if (runFile) {
  await page.setInputFiles('#file', runFile);
  await page.waitForFunction(() => !document.getElementById('saved').disabled, null, { timeout: 60000 });
  await page.selectOption('#saved', { index: 5 });
  await page.waitForTimeout(1500);
  loaded = { step: await number('step'), since: await number('since'), distinct: await page.textContent('#distinct'), kinds: await page.textContent('#kinds'), residual: await page.textContent('#residual'), cut: await page.isChecked('#cut') };
}
await page.click('#play');
await page.screenshot({ path: out });
console.log(JSON.stringify({ plain, control, loaded, error: await page.textContent('#error'), bad }));
await browser.close();
if (bad.length || plain.residual !== '0' || control.residual !== '0') process.exit(1);
