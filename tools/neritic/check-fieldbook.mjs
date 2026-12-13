// Exercise the packaged file paths with networking disabled.
// node tools/neritic/check-fieldbook.mjs [path to extracted Fieldbook.html]
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const file = pathToFileURL(
  resolve(process.argv[2] ?? "docs/neritic/Fieldbook.html"),
);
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
  await page.goto(file.href);
  assert.deepEqual(errors, []);
  const { studies, tanks, panels, notes } = JSON.parse(
    await page.textContent("#data"),
  );
  assert.equal(await page.locator("#strip button").count(), studies.length);
  assert.equal(tanks.length, 37);
  for (const [path] of notes) assert(existsSync(new URL(path, file)), path);
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: "output/fieldbook.jpg",
      quality: 87,
      fullPage: true,
    });
  const selectGroup = (i) => page.locator("#programmes button").nth(i).click();
  await selectGroup(0);
  assert.match(await page.innerText("#reading"), /Day 364/);
  assert.match(await page.innerText("#depth"), /79.5%/);
  // Traverse the programme boundary in both directions.
  if (Object.keys(panels).length) {
    await selectGroup(1);
    await page.click("#back");
    assert.equal(
      await page.getAttribute("#raw", "href"),
      "data/overnight.jsonl",
    );
    await page.click("#forward");
    assert.ok(await page.locator("#bed-help").isVisible());
    await selectGroup(0);
  }
  let count = 0;
  for (const [i, study] of studies.entries()) {
    if (study.round === 11) await selectGroup(1);
    await page.locator("#strip button").nth(i).click();
    await page.evaluate(async () => {
      const v = document.querySelector("video");
      await v.play();
      v.pause();
      if (Math.abs(v.duration - 3.5) > 0.1)
        throw Error("Unexpected film length");
    });
    for (const id of ["raw", "paper", "enter"]) {
      const url = new URL(await page.getAttribute("#" + id, "href"), file);
      assert(existsSync(url), url.href);
      if (id === "enter") {
        assert.equal(+url.searchParams.get("round"), study.round);
        assert.equal(+url.searchParams.get("seed"), study.seed);
      }
    }
    if (study.round <= 10) continue;
    // Compare the embedded daily values with the actual archive in the kit.
    const source = readFileSync(
      new URL("data/" + study.id + ".jsonl", file),
      "utf8",
    )
      .trim()
      .split("\n")
      .flatMap((line) => JSON.parse(line));
    const rows = panels[study.id];
    assert.equal(rows.length, source.length);
    for (const [j, row] of rows.entries()) {
      assert.equal(row.seed, source[j].seed);
      assert.equal(row.arm, source[j].arm);
      assert.deepEqual(
        row.census,
        source[j].census.map(([_, n, f, b, d, g, forms, bed]) => [
          n,
          f,
          b,
          d,
          g,
          null,
          forms,
          bed,
        ]),
      );
      count++;
    }
    // Exercise all controls without requiring pointer events on disabled
    // singleton selects such as the independent extended replay.
    await page.evaluate(() => {
      const el = (id) => document.getElementById(id);
      const choose = (id, v) => {
        el(id).value = v;
        el(id).dispatchEvent(new Event("change"));
      };
      for (const seed of Array.from(el("tank").options)) {
        choose("tank", seed.value);
        for (const condition of Array.from(el("control").options)) {
          choose("control", condition.value);
          for (const metric of Array.from(el("metric").options)) {
            choose("metric", metric.value);
            if (
              /NaN|undefined|Infinity/.test(
                el("series").getAttribute("d") + el("reading").textContent,
              )
            )
              throw Error("Nonfinite census");
          }
          if (el("legend").hidden !== (condition.value === "live"))
            throw Error("Missing paired series");
        }
      }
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
  await selectGroup(0);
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
  if (count) {
    await selectGroup(1);
    await page.selectOption("#control", "off");
    assert.ok(await page.locator("#legend").isVisible());
  }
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
  await selectGroup(0);
  await page.click("#enter");
  await page.waitForFunction(
    () => typeof window.render_game_to_text === "function",
  );
  await page.locator("#seeking").waitFor({ state: "hidden", timeout: 90000 });
  const state = await page.evaluate(() =>
    JSON.parse(window.render_game_to_text()),
  );
  assert.equal(state.seed, 104);
  assert.equal(state.round, 1);
  assert.ok(state.tick >= 2133);
  assert.deepEqual(errors, []);
  console.log(
    "Offline field book verified, including",
    studies.length,
    "clips,",
    tanks.length + count,
    "runs, mobile width and linked replay.",
  );
} finally {
  await browser.close();
}
