import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.context().setOffline(true);
  await page.goto(
    pathToFileURL(resolve(process.argv[2] ?? "docs/neritic/Descent.html")).href,
  );
  const events = await page.innerText("#cuts");
  for (const s of ["90 → 102", "102 → 122", "MNM", "NMNM"])
    assert.ok(events.includes(s), s);
  await page.screenshot({ path: "output/descent.png" });
  for (const width of [1120, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const options = await page.locator("#round option").allTextContents();
    console.log(width, options.length);
    assert.equal(options.length, Number(process.argv[3] ?? 10));
    for (const label of options) {
      await page.selectOption("#round", { label });
      assert.ok(await page.locator("#warning").isHidden());
      assert.ok((await page.locator("#plates svg").count()) > 0);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
      for (const a of ["#watch", "#follow"])
        assert.ok(
          (await page.getAttribute(a, "href")).includes("Neritic.html"),
        );
    }
  }
  await page.goto(page.url().split("#")[0] + "#round=40&seed=4004&id=425");
  await page.locator("#forks").waitFor();
  for (const [mode, last] of [
    ["second", "XSXS"],
    ["terminal", "XXXX"],
    ["normal", "XSXSX"],
  ]) {
    await page.selectOption("#fork", mode);
    const tail = page.locator(".beads").last();
    assert.equal((await tail.innerText()).replace(/[^XS]/g, ""), last);
    assert.equal(await tail.locator(".old").count(), 1);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
  }
  await page.setViewportSize({ width: 1120, height: 800 });
  await page.locator("#forks").screenshot({ path: "output/forks.png" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
