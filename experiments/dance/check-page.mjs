// Opens the dev page, presses its buttons, and saves a screenshot. Needs the dev server on the port given.
//   node experiments/dance/check-page.mjs <port> <out.png>
import { chromium } from '@playwright/test';

const [port, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1000, height: 1250 } });
const bad = [];
p.on('pageerror', (e) => bad.push(String(e)));
p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
await p.goto(`http://localhost:${port}/dance/`);
await p.click('#skip');
await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 100_000, null, { timeout: 60_000 });
await p.waitForTimeout(800);
const before = await p.textContent('#step');
await p.click('#pause');
await p.waitForTimeout(300);
const paused = await p.textContent('#step');
await p.waitForTimeout(300);
const still = await p.textContent('#step');
await p.screenshot({ path: out });
await p.check('#control');
await p.waitForTimeout(300);
console.log(JSON.stringify({ before, paused, still, pausedHolds: paused === still, afterControlToggle: await p.textContent('#step'), learned: await p.textContent('#learned'), errors: bad }));
await b.close();
