// Verify a parent and its actual offspring in the offline interactive gallery.
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1120, height: 700 } });
  p.setDefaultTimeout(180000);
  await p.context().setOffline(true);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  const url = pathToFileURL(
    resolve(process.argv[2] ?? "docs/neritic/Neritic.html"),
  ).href;
  await p.goto(url + "?paused=1&round=20&seed=2001&tick=39352");
  const state = () =>
    p.evaluate(() => JSON.parse(window.render_game_to_text()));
  await p.keyboard.press("n");
  for (let j = 0; j < 60 && (await state()).selected.id !== 676; j++)
    await p.locator("#next").click();
  assert.equal((await state()).selected.id, 676);
  assert.equal((await state()).selected.lobes.length, 4);
  await p.screenshot({ path: "output/parent.jpg" });
  await p.evaluate(() => window.advanceTime(1250));
  assert.equal((await state()).tick, 39367);
  assert.match(await p.innerText("#kin"), /732/);
  await p.locator("#kin").click();
  const offspring = (await state()).selected;
  assert.equal(offspring.id, 732);
  assert.equal(offspring.parent, 676);
  assert.equal(offspring.mass, 16);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "output/child.jpg" });
  assert.deepEqual(errors, []);
  console.log("Verified offline passage", offspring.id, offspring.word);
  await p.goto(url + "?paused=1&quiet=1&round=24&seed=2404&tick=1953&lens=89");
  assert.equal((await state()).lens, 89);
  assert.deepEqual((await state()).selected.fabric, [0, 1, 1, 1]);
  await p.screenshot({ path: "output/magnified.jpg" });
  await p.evaluate(() => window.advanceTime(1250));
  assert.deepEqual((await state()).selected.fabric, [0]);
  await p.keyboard.press("h");
  await p.locator("#kin").click();
  assert.equal((await state()).selected.id, 102);
  assert.deepEqual((await state()).selected.fabric, [1, 1, 1]);
  assert.deepEqual(errors, []);
  console.log("Mobile lens follows the second cut through 102");
} finally {
  await browser.close();
}
