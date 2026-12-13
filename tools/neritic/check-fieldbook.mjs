// Exercise the packaged file paths with networking disabled.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const file = process.argv[2] ?? "docs/neritic/Fieldbook.html";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 840 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve(file)).href);
  assert.deepEqual(errors, []);
  assert.equal(await page.locator("#strip button").count(), 11);
  assert.match(await page.innerText("#reading"), /Day 364/);
  assert.match(await page.innerText("#depth"), /79.5%/);
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: "output/fieldbook.jpg",
      quality: 87,
      fullPage: true,
    });
  for (let i = 0; i < 11; i++) {
    await page.locator("#strip button").nth(i).click();
    await page.evaluate(async () => {
      const v = document.querySelector("video");
      await v.play();
      v.pause();
      if (Math.abs(v.duration - 3.5) > 0.1)
        throw Error("Unexpected film length");
    });
  }
  assert.equal(
    await page.evaluate(() =>
      Array.from(document.images).every(
        (im) => im.complete && im.naturalWidth > 0,
      ),
    ),
    true,
  );
  for (const seed of ["1001", "1002", "1003", "1004", "1005", "1006"]) {
    await page.selectOption("#tank", seed);
    for (const arm of [
      "live",
      "off",
      "clone",
      "redraw",
      "instant",
      "scramble",
    ]) {
      await page.selectOption("#control", arm);
      assert.match(await page.innerText("#reading"), /Day 112/);
      assert.equal(
        await page.locator("#depth").isVisible(),
        ["live", "off", "clone"].includes(arm),
      );
    }
  }
  await page.selectOption("#control", "live");
  await page.selectOption("#metric", "4");
  assert.match(await page.innerText("#reading"), /Highest generation 39/);
  await page.locator("#cursor").press("Home");
  assert.match(await page.innerText("#reading"), /Day 1 /);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: "output/mobile-field.jpg",
      quality: 87,
      fullPage: true,
    });
  await page.locator("#strip button").first().click();
  await page.click("#enter");
  await page.waitForFunction(
    () => typeof window.render_game_to_text === "function",
  );
  const state = await page.evaluate(() =>
    JSON.parse(window.render_game_to_text()),
  );
  assert.equal(state.seed, 104);
  assert.equal(state.round, 1);
  assert.ok(state.tick >= 2133);
  assert.deepEqual(errors, []);
  console.log(
    "Offline field book verified, including 11 clips, 37 runs, mobile width and linked replay.",
  );
} finally {
  await browser.close();
}
