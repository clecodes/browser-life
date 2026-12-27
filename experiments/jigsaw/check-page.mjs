// Opens the dev page, lets it run, flips the knock-out, and saves a picture. node experiments/jigsaw/check-page.mjs <port> <out.png>
import { chromium } from '@playwright/test';
const [port, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 900, height: 1250 } }); const bad = [];
p.on('pageerror', (e) => bad.push(String(e))); p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
await p.goto(`http://localhost:${port}/jigsaw/`);
const num = async (id) => Number((await p.textContent(`#${id}`)).replaceAll(',', ''));
await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 260, null, { timeout: 60000 });
const first = { step: await num('step'), cells: await num('cells'), tears: await p.textContent('#tears'), strength: await p.textContent('#strength') };
await p.click('#pause'); const s1 = await num('step'); await p.waitForTimeout(400); const paused = (await num('step')) === s1; await p.click('#pause');
await p.screenshot({ path: out });
await p.check('#control'); await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 60, null, { timeout: 60000 });
console.log(JSON.stringify({ first, paused, controlRestarted: (await num('step')) < first.step + 400, errors: bad }));
await b.close();
