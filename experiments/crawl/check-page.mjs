import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 1200, height: 800 } }); const bad = []; p.on('pageerror', (e) => bad.push(String(e))); p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
await p.goto('http://127.0.0.1:5197/crawl/'); await p.click('#skip'); await p.click('#skip'); await p.waitForFunction(() => Number(document.getElementById('step').textContent.replaceAll(',', '')) > 203000, null, { timeout: 60000 }); await p.click('#follow'); await p.waitForTimeout(1500);
console.log(await p.textContent('#step'), await p.textContent('#bodies'), await p.textContent('#travel'), await p.textContent('#follow'), bad); await p.screenshot({ path: process.argv[2] }); await b.close();
