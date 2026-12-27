// Opens the dev page (start vite on port 5304 first), lets it run, tries the buttons and saves a picture.
//   node experiments/lens/check-page.mjs <out.png>
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1240, height: 1000 } });
const bad = [];
p.on('pageerror', (e) => bad.push(String(e)));
p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
await p.goto('http://localhost:5304/lens/');
await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 200, null, { timeout: 60000 });
await p.click('#pause');
const at = await p.textContent('#step');
await p.waitForTimeout(400);
const paused = (await p.textContent('#step')) === at;
await p.screenshot({ path: process.argv[2] });
await p.click('#straight');
await p.click('#pause');
await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 100, null, { timeout: 60000 });
console.log(JSON.stringify({ step: at, paused, drops: await p.textContent('#drops'), control: await p.isChecked('#straight'), errors: bad }));
await b.close();
