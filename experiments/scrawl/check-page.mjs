// Opens the dev page, lets it run, tries the buttons, and saves a picture. Needs the lab's vite on the given port.
//   node experiments/scrawl/check-page.mjs <port> <out.png>
import { chromium } from '@playwright/test';

const [port, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 900, height: 1300 } });
const bad = [];
p.on('pageerror', (e) => bad.push(String(e)));
p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
await p.goto(`http://localhost:${port}/scrawl/`);
const step = async () => Number((await p.textContent('#step')).replaceAll(',', ''));
await p.click('#skip');
await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 20000, null, { timeout: 60000 });
await p.click('#pause');
const a = await step();
await p.waitForTimeout(300);
const paused = (await step()) === a;
await p.screenshot({ path: out });
await p.check('#control');
await p.waitForTimeout(300);
console.log(JSON.stringify({ step: a, paused, pens: await p.textContent('#pens'), ink: await p.textContent('#ink'), residual: await p.textContent('#residual'), afterControlToggle: await step(), errors: bad }));
await b.close();
