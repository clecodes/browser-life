// Open every page of an offline gallery from disk, with the network blocked,
// and fail on any page error or request.
//   node docs/emergence/tools/offline-check.mjs <directory>
import { chromium } from "@playwright/test";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dir = resolve(process.argv[2]);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const problems = [];
await context.route(/^https?:/, (route) => {
  problems.push("network request " + route.request().url());
  return route.abort();
});
for (const file of readdirSync(dir).filter((f) => f.endsWith(".html"))) {
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(file + ": " + e));
  page.on("console", (m) => m.type() === "error" && problems.push(file + ": " + m.text()));
  await page.goto(pathToFileURL(resolve(dir, file)).href);
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => ({
    canvas: Boolean(document.querySelector("canvas")),
    worlds: document.querySelectorAll("#experiments li").length,
    images: [...document.images].filter((i) => !i.naturalWidth && i.src).length,
    steps: globalThis.tank?.live.stage.t,
  }));
  console.log(file, JSON.stringify(state));
  if (state.images) problems.push(file + ": an image did not load");
  await page.close();
}
await browser.close();
if (problems.length) throw Error(problems.join("\n"));
console.log("offline gallery works with no network");
