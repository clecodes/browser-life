// node tools/neritic/check-estuary.mjs [standalone HTML path] [first round] [last round]
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { pool } from "../../apps/lab/src/estuary/pool.ts";
import { studies } from "../../apps/lab/src/estuary/studies.ts";
import { W, H } from "../../apps/lab/src/tidepool/water.ts";

const url = pathToFileURL(
  resolve(process.argv[2] ?? "docs/neritic/Estuary.html"),
).href;
const first = Number(process.argv[3] ?? studies[0].round);
const last = Number(process.argv[4] ?? studies.at(-1).round);
const included = studies.filter((s) => first <= s.round && s.round <= last);
assert(included.length, "Empty study range");

function compare(a) {
  const g = pool(a.round, a.seed, a.mode);
  while (g.t < a.tick) g.step();
  g.check();
  assert.deepEqual(
    [a.births, a.deaths, a.count, a.material],
    [g.births, g.deaths, g.nodes.length, g.matter()],
    `Browser disagrees with Node in round ${a.round} at tick ${a.tick}`,
  );
  return g;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 700 },
  });
  page.setDefaultTimeout(15000);
  await page.context().setOffline(true);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (req) => {
    const asset = req.url().split("?")[0];
    if (asset !== url && /^(?:https?|file):/.test(asset)) errors.push(asset);
  });
  const state = () =>
    page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const click = (selector) => page.locator(selector).click();
  const gallery = page.locator("#studies button");
  async function fits(selector) {
    const clipped = await page.evaluate((sel) => {
      const bounds = document.querySelector(sel).getBoundingClientRect();
      return (
        bounds.width <= 0 ||
        bounds.height <= 0 ||
        bounds.left < 0 ||
        bounds.top < 0 ||
        bounds.right > innerWidth ||
        bounds.bottom > innerHeight
      );
    }, selector);
    assert(!clipped, `Missing or clipped ${selector}`);
  }
  await page.goto(url + "?paused=1");
  const initial = await state();
  assert.equal(initial.round, studies.at(-1).round);
  assert.equal(initial.tick, 0);
  assert.equal(initial.seed, 1);
  assert.equal(initial.mode, "live");
  assert.equal(await gallery.count(), studies.length);
  await fits("nav");
  await fits(".tools");
  await page.keyboard.press("n");
  assert.equal((await state()).selected, 1);
  await click("#next");
  await page.keyboard.press("l");
  assert.equal((await state()).lens, 2);
  await click("#hide");
  assert((await state()).quiet);
  await page.mouse.click(400, 300);
  assert(!(await state()).quiet);
  await click("#leave");
  await click("#overlay");
  assert((await state()).overlay);
  await page.keyboard.press("o");
  assert(!(await state()).overlay);
  await click("#rate");
  assert.equal((await state()).rate, 4);
  await page.evaluate(() => window.advanceTime(1000));
  assert.equal((await state()).tick, 12);
  await click("#reset");
  assert((await state()).tick < 12);

  for (const [i, s] of included.entries()) {
    await click("#gallery");
    await gallery.nth(studies.indexOf(s)).click();
    const current = await state();
    assert.equal(current.round, s.round);
    assert.equal(current.world, s.name);
    await click("#guide");
    assert.equal(await page.textContent("#question"), s.question);
    assert.equal(await page.textContent("#finding"), s.result);
    if (s.caption) {
      assert.equal(await page.textContent("#caption"), s.caption);
      await click("#replay");
      await page.locator("#seeking").waitFor({ state: "hidden" });
      const a = await state();
      assert.equal(a.round, s.round);
      assert.equal(a.mode, "live");
      assert.equal(a.seed, s.seed);
      assert(a.tick >= s.tick);
      if (s.follow)
        assert.equal(a.lens, s.follow, `Round ${s.round} guide lens`);
    } else await click("#guide");

    await click("#experiment");
    assert.deepEqual(
      await page.locator("#mode option").allTextContents(),
      s.arms,
    );
    const seed = s.round * 100 + 2;
    const mode = ["off", "clone", "redraw"][i % 3];
    await page.fill("#seed", String(seed));
    await page.selectOption("#mode", mode);
    await click("#setup button");
    await click("#play");
    await page.evaluate(() => window.advanceTime(20000));
    const a = await state();
    assert(a.paused && a.tick >= 240);
    assert.deepEqual([a.round, a.seed, a.mode], [s.round, seed, mode]);
    compare(a);
    console.log("Checked", s.round, s.name, mode);
  }

  // Reproduce film.mjs's silent seek and its first 16 frame advances.
  const clip = studies.find((s) => s.follow && s.caption && s.tick >= 16);
  assert(clip, "Need a film with a lens subject");
  const { round, seed, follow, tick } = clip;
  await page.goto(
    `${url}?round=${round}&seed=${seed}&tick=${tick - 16}&paused=1&quiet=1&lens=${follow}`,
  );
  const before = await state();
  assert.deepEqual(
    [before.round, before.seed, before.tick, before.lens],
    [round, seed, tick - 16, follow],
  );
  assert(before.paused && before.quiet);
  assert(await page.locator("nav").isHidden());
  const frames = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const start = canvas.toDataURL("image/jpeg");
    for (let i = 0; i < 16; i++) window.advanceTime(1000 / 12);
    return (
      start.startsWith("data:image/jpeg") &&
      start !== canvas.toDataURL("image/jpeg")
    );
  });
  assert(frames, "Expected changing JPEG frames");
  const after = await state();
  assert.equal(after.tick, tick);
  assert.equal(after.lens, follow);
  const g = compare(after);

  const width = 390,
    height = 844;
  await page.setViewportSize({ width, height });
  await page.keyboard.press("h");
  await fits("nav");
  await fits(".tools");
  await fits("#focus");
  await click("#field-lens");
  assert.equal((await state()).lens, null);
  await click("#leave");
  // Tap the filmed cell in portrait overview, in CSS pixels from the glass edges.
  const subject = g.nodes.find((n) => n.id === follow);
  assert(subject);
  await page.mouse.click(
    width * (0.04 + (0.92 * subject.x) / W),
    height * (0.88 - (0.68 * subject.y) / H),
  );
  assert.equal((await state()).selected, follow);
  await click("#gallery");
  await fits("#atlas");
  await gallery.first().click();
  assert.equal((await state()).round, studies[0].round);
  await click("#experiment");
  await fits("#lab");
  await fits("#setup button");
  if (first <= 49 && last >= 49) {
    for (const sealed of [false, true]) {
      await page.goto(
        url +
          "?round=49&seed=4903&tick=6888&paused=1&lens=159" +
          (sealed ? "&joint=sealed" : ""),
      );
      assert.equal((await state()).lens, sealed ? null : 159);
    }
  }
  if (first <= 60 && last >= 60) {
    for (const miss of [false, true]) {
      await page.goto(
        url +
          "?round=60&seed=6001&tick=17472&paused=1&lens=456" +
          (miss ? "&morsel=miss" : ""),
      );
      const info = await state();
      assert.equal(info.lens, 456);
      assert.equal(info.omitted, miss);
      await fits("#focus");
      assert.match(
        await page.textContent("#history"),
        miss ? /Buds 0 · Took 0/ : /Buds 1 · Took 1/,
      );
      if (!miss) {
        await click("#child");
        assert.equal((await state()).selected, 480);
      }
    }
  }
  if (first <= 61 && last >= 61) {
    await page.goto(url + "?round=61&seed=6101&paused=1&tick=240");
    assert((await state()).blades > 0);
    await fits("#compare");
    await click("#compare");
    await page.evaluate(() => window.advanceTime(81000));
    const rooted = await state();
    assert.equal(rooted.material, 546);
    assert(rooted.paused && rooted.tick === 16640 && rooted.blades > 0);
    assert.deepEqual(rooted.trial, { side: "retain", rooted: 5, adrift: 2 });
    await fits("#trial");
    await click("#release");
    const adrift = await state();
    assert.deepEqual(adrift.trial, { side: "release", rooted: 5, adrift: 2 });
    assert.equal(adrift.blades, 0);
    assert.equal(adrift.material, rooted.material);
    await click("#retain");
    assert.deepEqual(await state(), rooted);
    await click("#end-trial");
    assert.equal((await state()).trial, null);

    await click("#guide");
    await click("#move-groves");
    await page.evaluate(() => window.advanceTime(0));
    const left = await state();
    assert(left.paused && left.tick === 23040 && left.seed === 6151);
    assert.deepEqual(left.trial, { side: "left", successful: [31, 9] });
    await fits("#trial");
    await click("#release");
    assert.deepEqual((await state()).trial, {
      side: "right",
      successful: [2, 25],
    });
    await click("#play");
    await click("#cancel");
    assert.equal((await state()).trial, null);
    console.log("Matched Meadow dusk and planting comparisons");
  }
  assert.deepEqual(errors, []);
  console.log(
    "Verified offline controls, guide, film, mobile layout and browser totals",
    url,
  );
} finally {
  await browser.close();
}
