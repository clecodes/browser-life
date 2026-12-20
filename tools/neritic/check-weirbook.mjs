// node tools/neritic/check-weirbook.mjs [path to extracted Weirbook.html]
// RELEASE=1 requires all ten studies, the sixth watch and standalone files.
// SNAPSHOTS=1 saves desktop and phone views in output/playwright/.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { studies as estuary } from "../../apps/lab/src/estuary/studies.ts";

const file = pathToFileURL(
  resolve(process.argv[2] ?? "docs/neritic/Weirbook.html"),
);
const has = (path) => existsSync(new URL(path, file));
const modes = ["live", "off", "clone", "redraw"];
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.context().setOffline(true);
  await page.goto(file.href);
  assert.deepEqual(errors, []);
  const { studies, metrics } = JSON.parse(await page.textContent("#data"));
  const ids = [
    ...Array.from({ length: 10 }, (_, i) => String(i + 51)),
    "sixth-watch",
  ];
  const ready = (id) => has(`plates/${id}.jpg`) && has(`plates/${id}.mp4`);
  const complete = (id) => {
    const round = id === "sixth-watch" ? 60 : Number(id);
    const entry = estuary.find((s) => s.round === round);
    return (
      ready(id) &&
      has(`rounds/${round}.md`) &&
      has(`data/${id}.jsonl`) &&
      entry &&
      entry.result !== "Observation in progress"
    );
  };
  assert.deepEqual(
    studies.map((s) => s.id),
    process.env.RELEASE ? ids : ids.filter(complete),
  );
  assert.equal(await page.locator("#strip button").count(), studies.length);
  for (const path of [
    "Neritic.html",
    "Estuary.html",
    "Tidebook.html",
    "Fieldbook.html",
    "Descent.html",
    "../shallows/day.png",
    "README-VI.md",
    "SYNTHESIS-VI.md",
    "REPLAY-VI.md",
  ]) {
    assert.equal(await page.locator(`a[href="${path}"]`).count(), 1, path);
    if (process.env.RELEASE) {
      assert.ok(has(path), path);
      assert.ok(await page.isVisible(`a[href="${path}"]`), path);
    }
  }
  assert.deepEqual(metrics, [
    "Living cells",
    "Family labels",
    "Births to date",
    "Deaths to date",
    "Highest generation",
  ]);
  if (!studies.length) {
    assert.equal(await page.isVisible("main"), false);
    console.log("No completed studies. Checked archive links only.");
  }
  const app = "Estuary.html";
  for (const width of studies.length ? [1220, 390, 320] : []) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(file.href + "#" + studies[0].id);
    await page.reload();
    for (const [i, study] of studies.entries()) {
      const { id, round, seed, tick } = study;
      const watch = id === "sixth-watch";
      const meta = estuary.find((s) => s.round === round);
      assert.equal(round, watch ? 60 : Number(id));
      if (studies.length > 1)
        await page.locator("#strip button").nth(i).click();
      assert.equal(await page.innerText("#title"), study.title);
      if (!watch) {
        assert.equal(study.title, meta.name);
        for (const key of ["question", "result", "caption"])
          assert.equal(study[key], meta[key]);
        if (process.env.RELEASE)
          assert.notEqual(study.result, "Observation in progress");
      }
      assert.equal(await page.getAttribute("#raw", "href"), `data/${id}.jsonl`);
      assert.equal(
        await page.getAttribute("#journal", "href"),
        `rounds/${round}.md`,
      );
      assert.ok(has(`rounds/${round}.md`));
      const rows = readFileSync(new URL(`data/${id}.jsonl`, file), "utf8")
        .trim()
        .split(/\r?\n/)
        .flatMap((line) => JSON.parse(line));
      assert.equal(seed, watch ? 1 : meta.seed);
      assert.equal(
        tick,
        watch ? (rows[0].filmTick ?? rows[0].tick) : meta.tick,
      );
      assert.deepEqual(study.arms, watch ? ["live"] : modes);
      assert.deepEqual(study.labels, meta.arms.slice(0, study.arms.length));
      if (watch && rows[0].caption)
        assert.equal(study.caption, rows[0].caption);
      assert.equal(await page.isVisible("#seed"), !watch);
      assert.equal(await page.isVisible("#delta"), !watch);
      assert.equal(
        await page.locator("#seed").inputValue(),
        String(study.seed),
      );
      const lens = !watch && ready("lens" + id) && meta.follow;
      assert.equal(await page.isVisible("#lens"), !!lens);
      if (process.env.RELEASE && !watch && (meta.follow || ready("lens" + id)))
        assert.ok(lens, "Missing lens subject " + id);
      for (const view of lens ? [id, "lens" + id] : [id]) {
        if (view !== id) await page.click("#lens");
        assert.equal(
          new URL(page.url()).hash,
          "#" + id + (view === id ? "" : "/" + view),
        );
        const path = "plates/" + view;
        assert.equal(await page.getAttribute("#clip", "src"), path + ".mp4");
        assert.equal(await page.getAttribute("#clip", "poster"), path + ".jpg");
        assert.equal(await page.getAttribute("#photo", "href"), path + ".jpg");
        assert.equal(await page.getAttribute("#film", "href"), path + ".mp4");
        const replay = new URL(await page.getAttribute("#enter", "href"), file);
        assert.equal(replay.pathname, new URL(app, file).pathname);
        assert.deepEqual(Object.fromEntries(replay.searchParams), {
          round: String(round),
          seed: String(seed),
          tick: String(tick),
          quiet: "1",
          mode: "live",
          ...(view === id ? {} : { lens: String(meta.follow) }),
        });
        if (width > 400) {
          if (view !== id) {
            await page.waitForFunction(() => {
              const v = document.querySelector("video");
              return v.readyState >= 2 && !v.seeking;
            });
            assert.ok(
              await page.evaluate(() => {
                const v = document.querySelector("video");
                return v.paused && Math.abs(v.currentTime - 0.5) < 0.01;
              }),
              "A camera change should preserve the paused frame",
            );
          }
          await page.evaluate(async () => {
            const v = document.querySelector("video");
            const image = new Image();
            image.src = v.poster;
            await image.decode();
            await v.play();
            v.pause();
            if (!(v.duration > 0 && Number.isFinite(v.duration)))
              throw Error("Film did not play");
            v.currentTime = 0.5;
          });
        }
      }
      if (lens) await page.click("#wide");
      if (process.env.SNAPSHOTS && i === 0) {
        await page.reload();
        await page.screenshot({
          path: `output/playwright/weirbook-${width}.png`,
          fullPage: true,
        });
      }
      await page.evaluate(
        ({ study, app, metrics }) => {
          const el = (id) => document.getElementById(id);
          const replay = el("enter").href;
          const choose = (name, value) => {
            el(name).value = value;
            el(name).dispatchEvent(
              new Event(name === "day" ? "input" : "change"),
            );
          };
          if (+el("day").value !== study.days) throw Error("Stale day");
          if (
            Array.from(el("metric").options).some(
              (option, i) => option.text !== metrics[i],
            )
          )
            throw Error("Wrong census schema");
          for (const s of Object.keys(study.series)) {
            choose("seed", s);
            for (const [m] of metrics.entries()) {
              choose("metric", m);
              for (const d of [1, Math.ceil(study.days / 2), study.days]) {
                choose("day", d);
                if (
                  el("chart").querySelectorAll("polyline").length !==
                    study.arms.length ||
                  /NaN|undefined|Infinity/.test(el("chart").innerHTML)
                )
                  throw Error("Invalid chart");
                for (const [n, arm] of study.arms.entries()) {
                  const value = study.series[s][n][d - 1][m];
                  const diff = value - study.series[s][0][d - 1][m];
                  const link = el("keys").children[n],
                    q = new URL(link.href);
                  if (
                    !link.textContent.includes(study.labels[n]) ||
                    +link.querySelector("b").textContent !== value ||
                    (n > 0 &&
                      +link.querySelector("small").textContent !== diff) ||
                    el("reading").textContent !== "Day " + d ||
                    !q.pathname.endsWith("/" + app) ||
                    q.searchParams.get("mode") !== arm ||
                    +q.searchParams.get("round") !== study.round ||
                    +q.searchParams.get("tick") !== d * 960 ||
                    q.searchParams.get("seed") !== s ||
                    el("enter").href !== replay
                  )
                    throw Error(
                      "Incorrect reading or replay for " +
                        arm +
                        " on seed " +
                        s,
                    );
                }
              }
            }
          }
          if (document.documentElement.scrollWidth > innerWidth)
            throw Error("Page overflow");
        },
        { study, app, metrics },
      );
      assert.equal(
        rows.length,
        Object.keys(study.series).length * study.arms.length,
      );
      for (const row of rows)
        assert.deepEqual(
          study.series[row.seed][study.arms.indexOf(row.arm)],
          row.census.map((d) => d.slice(1, 6)),
        );
    }
    await page.evaluate(async () => {
      for (const image of document.images) await image.decode();
    });
    const first = studies[0];
    const view = first.follow ? "lens" + first.id : first.id;
    await page.goto(
      file.href + "#" + first.id + (first.follow ? "/" + view : ""),
    );
    await page.reload();
    assert.equal(
      await page.getAttribute("#clip", "src"),
      "plates/" + view + ".mp4",
    );
    await page.locator("#day").press("Home");
    assert.equal(await page.innerText("#reading"), "Day 1");
    await page.click("#chart");
    assert.notEqual(await page.innerText("#reading"), "Day 1");
    assert.equal(await page.isDisabled("#prev"), true);
    if (studies.length > 1) {
      await page.locator("#strip button").first().press("End");
      assert.equal(await page.isDisabled("#next"), true);
      await page.locator("#strip button").last().press("Home");
      await page.click("#next");
      assert.equal(new URL(page.url()).hash, "#" + studies[1].id);
      await page.click("#prev");
      assert.equal(new URL(page.url()).hash, "#" + first.id);
    }
    console.log(
      width,
      "px ·",
      studies.length,
      "films and census panels checked offline",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
