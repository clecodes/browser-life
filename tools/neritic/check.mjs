// node tools/neritic/check.mjs [URL or standalone HTML path] [first] [last]
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { worlds } from "../../apps/lab/src/neritic/catalogue.ts";
import { episodes } from "../../apps/lab/src/neritic/episodes.ts";
import { tank } from "../../apps/lab/src/neritic/model.ts";
const arg = process.argv[2] || "http://localhost:5847/neritic/";
const url = arg.includes("://") ? arg : pathToFileURL(resolve(arg)).href;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 700 },
  });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (url.startsWith("file:")) {
    await page.context().setOffline(true);
    page.on("request", (req) => {
      if (/^https?:/.test(req.url())) errors.push(req.url());
    });
  }
  const state = () =>
    page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const click = (id) => page.locator("#" + id).click({ timeout: 30000 });
  await page.goto(url + "?paused=1");
  assert.equal((await state()).round, worlds.length);
  await page.keyboard.press("n");
  assert.equal((await state()).selected.id, 1);
  await click("next");
  assert.equal((await state()).selected.id, 2);
  await click("leave");
  await click("rate");
  assert.equal((await state()).rate, 4);
  await click("hide");
  await page.mouse.click(400, 300);
  assert.equal((await state()).quiet, false);
  const first = Number(process.argv[3] ?? 1),
    last = Number(process.argv[4] ?? worlds.length);
  assert(1 <= first && first <= last && last <= worlds.length);
  for (let i = first; i <= last; i++) {
    await click("gallery");
    await page
      .locator("#studies button")
      .nth(i - 1)
      .click();
    assert.equal((await state()).round, i);
    await click("guide");
    const ev = episodes[i];
    if (ev) {
      await click("replay");
      await page
        .locator("#seeking")
        .waitFor({ state: "hidden", timeout: 180000 });
      const a = await state();
      assert.equal(a.seed, ev.seed);
      assert.ok(a.tick >= ev.tick - 15);
    } else await click("guide");
    await click("experiment");
    await page.fill("#seed", String(i * 100 + 1));
    await page.selectOption("#mode", "off");
    await page.click("#setup button");
    await click("play");
    await page.evaluate(() => window.advanceTime(180000));
    const a = await state();
    assert.ok(a.paused && a.round === i && a.mode === "off" && a.tick >= 2160);
    const g = tank(i, a.seed, a.mode);
    while (g.t < a.tick) g.step();
    assert.deepEqual(
      [a.births, a.deaths, a.count, a.matter, a.sediment],
      [g.births, g.deaths, g.movers.length, g.matter(), g.sediment],
    );
    await click("reset");
    assert.ok((await state()).tick < 30);
    console.log("checked", i);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await click("gallery");
  await page.locator("#studies button").first().click();
  assert.equal((await state()).round, 1);
  assert.deepEqual(errors, []);
  console.log(
    "Verified gallery, replay, inspect, hide, controls, browser vs Node totals, mobile selection",
    { first, last },
    url,
  );
} finally {
  await browser.close();
}
