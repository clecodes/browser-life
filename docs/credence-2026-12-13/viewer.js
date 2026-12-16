// node docs/credence-2026-12-13/viewer.js /path/to/Credence.html
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export default async function checkViewer(page) {
  const select = (id, value) => page.selectOption("#" + id, value);
  const click = (id) => page.click("#" + id);
  const txt = (id) => page.locator("#" + id).innerText();
  const check = async (id, part) => {
    const s = await txt(id);
    if (!s.includes(part)) throw Error(id + " missing " + part + " in " + s);
  };
  const seek = (t) =>
    page.locator("#seek").evaluate((e, t) => {
      e.value = String(t);
      e.dispatchEvent(new Event("input"));
    }, t);
  const now = async (t) => {
    if (+(await page.locator("#seek").inputValue()) !== t)
      throw Error("expected tick " + t);
  };

  await page.waitForFunction(() =>
    document.querySelector("#clock").textContent.includes("937"),
  );
  await check("focus", "Child");
  await check("origin", "1806");
  await check("inspect", "Parent rule");
  await check("caption", "join");
  await check("findings", "+0.34");
  await click("prev");
  await now(929);
  await check("caption", "contradicts");
  await click("next");
  await now(937);
  await click("otherSide");
  await now(937);
  await check("caption", "refuse");
  await check("change", "undone");
  await select("stops", "1014");
  await check("caption", "join");
  await click("mainSide");
  await now(1014);
  await click("replay");
  await page.waitForFunction(
    () => document.querySelector("#play").textContent === "Play",
  );
  await now(882);
  await seek(870);
  await check("focus", "flight");
  await seek(874);
  await check("focus", "Landed");
  await click("end");
  await now(2400);
  await check("focus", "discharged");
  for (const [name, tick] of [
    ["inherit", 1088],
    ["forget", 1066],
  ]) {
    await select("example", name);
    await now(tick);
    await check("inspect", "Refuse");
    await click("otherSide");
    await now(tick);
    await check("inspect", "Join");
    await click("step");
    await click("step");
    await check("caption", "breaks");
    await click("mainSide");
    await now(tick + 2);
  }
  await select("view", "full");
  await click("trails");
  for (const name of ["charge", "outcome", "rule", "reliance", "memory"])
    await select("layer", name);
  await click("trails");
  await select("example", "conflict");
  const box = await page.locator("#tank").boundingBox();
  let picked = false;
  for (let dy = -8; dy < 16 && !picked; dy += 4) {
    await page.mouse.click(
      box.x + box.width * 0.5,
      box.y + box.height * 0.47 + dy,
    );
    picked = await page.locator("#return").isVisible();
  }
  if (!picked) throw Error("could not pick a projected edge");
  const selected = await txt("focus");
  await click("otherSide");
  await check("focus", selected.slice(0, 4));
  await click("mainSide");
  await check("focus", selected);
  await seek(0);
  await check("focus", "Link absent");
  await click("return");
  await page.fill("#population", "11128");
  await select("water", "steady");
  await page.click("#form .green");
  await check("seedLabel", "111281");
  await check("outcomes", "Passage 1");
  if (await page.locator("#compare").isVisible())
    throw Error("unexpected undo in population");
  await page.locator("#passages button").last().click();
  await check("seedLabel", "111288");
  await click("end");
  await check("scores", "37,402");
  await check("clock", "usually");
  await select("water", "shifting");
  await page.fill("#population", "11001");
  await page.locator("#passages button").nth(4).click();
  await check("seedLabel", "110015");
  await click("end");
  await click("play");
  await page.waitForFunction(
    () => Number(document.querySelector("#seek").value) > 0,
  );
  await click("play");
  await click("help");
  await click("close");
  await select("metric", "cap");
  await check("charts", "2.14");
  await select("metric", "one");
  await check("charts", "23.4%");
  await select("metric", "fade");
  await check("charts", "26.5%");
  await select("metric", "gain");
  await check("charts", "29.5%");
  await select("example", "conflict");
  await now(937);
  if (await txt("error")) throw Error(await txt("error"));
  for (const width of [320, 375, 768, 1080, 1440]) {
    await page.setViewportSize({ width, height: 1010 });
    await page.waitForTimeout(70);
    if (await page.evaluate(() => document.body.scrollWidth > innerWidth))
      throw Error("overflow at " + width);
  }

  return "All three mutations, replay, controls, live inspection, population banks, evidence and responsive layouts passed";
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  if (!process.argv[2])
    throw Error("Supply the path of the offline HTML export");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      offline: true,
      viewport: { width: 1440, height: 1010 },
    });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("requestfailed", (r) => errors.push(r.url().slice(0, 64)));
    await page.goto(pathToFileURL(resolve(process.argv[2])).href);
    const message = await checkViewer(page);
    if (errors.length) throw Error(errors.join("\n"));
    console.log(message);
  } finally {
    await browser.close();
  }
}
