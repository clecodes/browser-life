// Does the offline Kin page open the mirror tank from its own link?
//   node docs/emergence/next/01/checks/offline-mirror.mjs <the offline gallery's directory>
// Opens kin.html from disk with the network blocked, follows the link in its
// notes, and checks that the tank that starts is the mirror tank on seed
// 1101 and that it runs.
import { chromium } from "@playwright/test";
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
const page = await context.newPage();
page.on("pageerror", (e) => problems.push(String(e)));
await page.goto(pathToFileURL(resolve(dir, "kin.html")).href);
await page.waitForTimeout(1000);
const first = await page.evaluate(() => document.getElementById("tank").textContent);
const href = await page.evaluate(() => document.querySelector('a[href*="rule=mirror"]')?.href);
if (!href) problems.push("no link to the mirror tank");
else {
  await page.goto(href);
  await page.waitForTimeout(2000);
  const state = await page.evaluate(() => ({
    tank: document.getElementById("tank").textContent,
    rule: document.querySelector('#rules button[aria-pressed="true"]')?.dataset.id,
    steps: globalThis.tank?.live.stage.t,
    bodies: globalThis.tank?.live.stage.bodies.length,
  }));
  console.log("opens on " + first + "; the link gives " + JSON.stringify(state));
  if (first !== "Tank 1001") problems.push("the page does not open on Kin's own tank");
  if (state.tank !== "Tank 1101" || state.rule !== "mirror") problems.push("the link does not start the mirror tank on seed 1101");
  if (!(state.steps > 0) || !(state.bodies > 0)) problems.push("the mirror tank does not run");
}
await browser.close();
if (problems.length) throw Error(problems.join("\n"));
console.log("the offline Kin page opens the mirror tank");
