// Shared browser observer. Each round has a short script that imports this.
// From the checkout root, with a dev server on EMERGENCE_PORT (default 5391):
//   node docs/emergence/rounds/01/watch-shallows.mjs
import { chromium } from "@playwright/test";
import { mkdirSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

export const base =
  "http://127.0.0.1:" + (process.env.EMERGENCE_PORT || "5391");

// run(page, shot) drives the page. shot(name) saves <out>/<name>.jpg.
// With video set, a recording of the whole visit is saved as <out>/<video>.webm.
export async function watch({
  path,
  out,
  run,
  video,
  width = 1440,
  height = 900,
}) {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const tmp = join(out, ".video");
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    ...(video
      ? { recordVideo: { dir: tmp, size: { width, height } } }
      : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(base + path, { waitUntil: "load" });
  const shot = (name) =>
    page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 82 });
  try {
    await run(page, shot);
  } finally {
    await context.close();
    await browser.close();
    if (video) {
      for (const f of readdirSync(tmp))
        renameSync(join(tmp, f), join(out, video + ".webm"));
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  if (errors.length) throw Error("Page errors\n" + errors.join("\n"));
}
