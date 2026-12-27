// Opens the dev page, uses every control once and saves a picture: node experiments/heirloom/check-page.mjs <port> <out.png>
import { chromium } from '@playwright/test';

const [port, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1000, height: 1250 } });
const bad = [];
p.on('pageerror', (e) => bad.push(String(e)));
p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && bad.push(m.text()));
const step = async () => Number((await p.textContent('#step')).replaceAll(',', ''));
await p.goto(`http://localhost:${port}/heirloom/`);
await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 30);
await p.click('#pause');
const held = await step();
await p.waitForTimeout(300);
if ((await step()) !== held) bad.push('pause did not hold');
await p.fill('#seed', '6');
await p.click('#control');
await p.waitForTimeout(300); // the count on the page is redrawn each frame
if ((await step()) !== 0) bad.push('the control toggle did not start again');
await p.click('#pause');
await p.click('#skip');
await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) >= 20000, null, { timeout: 60000 });
await p.waitForTimeout(500);
console.log(`step ${await p.textContent('#step')}, animals ${await p.textContent('#animals')}, births ${await p.textContent('#births')}, crushed ${await p.textContent('#crushed')}, errors ${JSON.stringify(bad)}`);
await p.screenshot({ path: out });
await b.close();
if (bad.length) process.exit(1);
