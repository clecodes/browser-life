// Exercise the packaged file paths with networking disabled.
// node tools/neritic/check-fieldbook.mjs [path to extracted Fieldbook.html]
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { variants } from "../../apps/lab/src/neritic/variants.ts";
const file = pathToFileURL(
  resolve(process.argv[2] ?? "docs/neritic/Fieldbook.html"),
);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 840 },
  });
  page.setDefaultTimeout(180000);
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
  const groups = new Map();
  for (const [i, study] of studies.entries()) {
    const n = Math.ceil(study.round / 10);
    if (!groups.has(n)) groups.set(n, i);
  }
  const starts = [...groups.values()];
  assert.equal(await page.locator("#programmes button").count(), starts.length);
  assert.equal(
    await page.getAttribute("#raw", "href"),
    "data/" + studies[starts.at(-1)].id + ".jsonl",
  );
  assert.equal(await page.locator("#comparison").count(), 1);
  for (const [path] of notes) assert(existsSync(new URL(path, file)), path);
  for (const name of ["README-IV.md", "REPLAY-IV.md", "SYNTHESIS-IV.md"])
    if (existsSync(new URL(name, file)))
      assert(
        notes.some(([path]) => path === name),
        "Missing note " + name,
      );
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: "output/fieldbook.jpg",
      quality: 87,
      fullPage: true,
    });
  const split = studies.findIndex(
    (s) => s.id === "24" && s.closeups?.length === 2,
  );
  if (split >= 0) {
    // Start on the close-up itself, even when a later programme is open.
    await page.goto(file.href + "#24/edge24");
    await page.reload();
    assert.match(
      await page.getAttribute("#enter", "href"),
      /tick=1953&lens=89/,
    );
    assert.equal(await page.getAttribute("#clip", "src"), "plates/edge24.mp4");
    await page.getByRole("button", { name: "Full tank" }).click();
    assert.equal(await page.getAttribute("#clip", "src"), "plates/24.mp4");
    assert.equal(new URL(page.url()).hash, "#24");
  }
  const selectGroup = (i) => page.locator("#programmes button").nth(i).click();
  await selectGroup(0);
  assert.match(await page.innerText("#reading"), /Day 364/);
  assert.match(await page.innerText("#depth"), /79.5%/);
  // Traverse each available programme boundary in both directions, even
  // when the following programme has only one completed observation.
  for (let j = 1; j < starts.length; j++) {
    const first = starts[j];
    await selectGroup(j);
    await page.click("#back");
    assert.equal(
      await page.getAttribute("#raw", "href"),
      "data/" + studies[first - 1].id + ".jsonl",
    );
    await page.click("#forward");
    assert.equal(
      await page.getAttribute("#raw", "href"),
      "data/" + studies[first].id + ".jsonl",
    );
    assert.ok(await page.locator("#bed-help").isVisible());
  }
  let count = 0;
  for (const [i, study] of studies.entries()) {
    if (starts.includes(i)) await selectGroup(starts.indexOf(i));
    await page.locator("#strip button").nth(i).click();
    assert.equal(await page.title(), study.title + " · Neritic field book");
    assert.equal(new URL(page.url()).hash, "#" + study.id);
    assert.equal(
      await page.locator("#programmes [aria-pressed=true]").count(),
      1,
    );
    assert.equal(await page.locator("#strip [aria-pressed=true]").count(), 1);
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
    for (const view of study.closeups ?? []) {
      await page.getByRole("button", { name: view.name, exact: true }).click();
      assert.equal(new URL(page.url()).hash, "#" + study.id + "/" + view.file);
      const linked = new URL(await page.getAttribute("#enter", "href"), file);
      assert.equal(+linked.searchParams.get("tick"), view.tick - 15);
      assert.equal(+linked.searchParams.get("lens"), view.body);
      assert.equal(
        await page.getAttribute("#clip", "src"),
        "plates/" + view.file + ".mp4",
      );
      await page.evaluate(async () => {
        const v = document.querySelector("video");
        await v.play();
        v.pause();
        if (!Number.isFinite(v.duration) || Math.abs(v.duration - 3.5) > 0.1)
          throw Error("Failed close-up playback");
      });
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
    if (study.round >= 31) {
      assert.deepEqual(study.variants, variants[study.round]);
      assert((await page.innerText("#moment")).includes(study.variants.live));
      const seeds = new Set(rows.map((row) => row.seed));
      assert.equal(seeds.size, study.extended ? 1 : 4);
      assert(seeds.has(study.seed));
      for (const seed of seeds)
        assert.deepEqual(
          rows
            .filter((r) => r.seed === seed)
            .map((r) => r.arm)
            .sort(),
          study.extended ? ["live"] : ["clone", "live", "off", "redraw"],
        );
      if (study.extended) {
        assert.equal(study.id, "fourth-watch");
        assert.equal(study.seed, 1);
        assert.equal(study.tick, source[0].filmTick);
      }
    }
    if (study.extended) {
      assert.equal(source.length, 1);
      const row = source[0];
      assert.equal(study.seed, row.seed);
      assert.equal(study.title, "After " + row.days + " days");
      assert.equal(
        study.tick,
        row.filmTick ??
          (study.round === 20 ? row.quarters?.at(-1)?.last?.[0] : undefined) ??
          row.tick,
      );
    }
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
    await page.evaluate(
      ({ round, extended, variants }) => {
        const el = (id) => document.getElementById(id);
        const filmed = el("enter").href;
        const choose = (id, v) => {
          el(id).value = v;
          el(id).dispatchEvent(new Event("change"));
        };
        for (const seed of Array.from(el("tank").options)) {
          choose("tank", seed.value);
          for (const condition of Array.from(el("control").options)) {
            choose("control", condition.value);
            if (variants && condition.textContent !== variants[condition.value])
              throw Error("Incorrect condition label");
            if (el("run").hidden !== (!variants || !!extended))
              throw Error("Incorrect chart replay visibility");
            if (!el("run").hidden) {
              const query = new URL(el("run").href).searchParams;
              if (
                +query.get("round") !== round ||
                query.get("seed") !== seed.value ||
                query.get("mode") !== condition.value ||
                query.has("tick") ||
                el("enter").href !== filmed
              )
                throw Error("Chart and film replays are mixed up");
            }
            for (const metric of Array.from(el("metric").options)) {
              choose("metric", metric.value);
              if (
                /NaN|undefined|Infinity/.test(
                  el("series").getAttribute("d") + el("reading").textContent,
                )
              )
                throw Error("Nonfinite census");
              if (
                condition.value !== "live" &&
                metric.value !== "7" &&
                !el("comparison").getAttribute("d")
              )
                throw Error("Empty paired series");
            }
            if (el("legend").hidden !== (condition.value === "live"))
              throw Error("Missing paired series");
          }
        }
      },
      {
        round: study.round,
        extended: study.extended,
        variants: study.variants,
      },
    );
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
  for (let j = 1; j < starts.length; j++) {
    await selectGroup(j);
    await page.selectOption("#control", "off");
    await page.selectOption("#metric", "0");
    assert.ok(await page.locator("#legend").isVisible());
    assert.ok(await page.getAttribute("#comparison", "d"));
    assert.equal(
      await page.innerText("#treatment"),
      studies[starts[j]].control,
    );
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
  const latest = studies.findLast((s) => s.round >= 31 && !s.extended);
  if (latest) {
    await page.goto(file.href + "#" + latest.id);
    await page.reload();
    assert.equal(
      await page.getAttribute("#raw", "href"),
      "data/" + latest.id + ".jsonl",
    );
    const other = panels[latest.id].find((row) => row.seed !== latest.seed);
    await page.selectOption("#tank", String(other.seed));
    await page.selectOption("#control", "redraw");
    await page.click("#run");
    await page.waitForFunction(
      () => typeof window.render_game_to_text === "function",
    );
    const selected = await page.evaluate(() =>
      JSON.parse(window.render_game_to_text()),
    );
    assert.equal(selected.round, latest.round);
    assert.equal(selected.seed, other.seed);
    assert.equal(selected.mode, "redraw");
    await page.goto(file.href);
  }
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
