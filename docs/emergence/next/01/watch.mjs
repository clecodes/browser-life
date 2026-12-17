// Watch the mirror tank through the glass, on the Kin page. Round 10's
// script, with the mirror tank among its rules and its own folder.
//   node docs/emergence/next/01/watch.mjs days <seed> <rule> <day> [<day> ...]   frames at the start of each day, plain and with the ring (Way of living), and the tank's own counts beside them
//   node docs/emergence/next/01/watch.mjs film <seed> <rule> <day> [rate] [seconds]   a recording from that day with the rings on, at 1, 4, 16 or 64 times the page's usual pace
//   node docs/emergence/next/01/watch.mjs notes <seed> <rule> <day>              one frame with the field notes open, to see the chart
// Rules: mirror, narrow, locked.
import { writeFileSync } from "node:fs";
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/n01-mirror";
const RULES = ["mirror", "narrow", "locked"];
const [mode = "days", seed = "1", rule = "mirror", ...rest] = process.argv.slice(2);
if (!RULES.includes(rule)) throw Error("Unknown rule " + rule);
const name = rule + "-" + seed;
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
// In steps of at most 4 days: one long call blocks the page for so long
// that the dev server's client reloads it.
const skip = async (page, days) => {
  for (let left = days; left > 0; left -= 4) await page.evaluate((d) => globalThis.tank.skip(d), Math.min(4, left));
};
const overlay = (page) => page.evaluate(() => document.getElementById("overlay").click());

if (mode === "days") {
  const list = rest.map(Number);
  if (!list.length || list.some((d, i) => !(d > (i ? list[i - 1] : 0)))) throw Error("Days must be whole, above 0 and rising");
  await watch({
    path: "/kin/?seed=" + seed + "&quiet&rule=" + rule,
    out,
    run: async (page, shot) => {
      let at = 1;
      for (const day of list) {
        if (day > at) await skip(page, day - at);
        at = day;
        await page.evaluate(() => globalThis.tank.pause(true));
        await settle(page, 1200);
        await shot(name + "-day" + day);
        // What the tank itself counts at this tick, for scoring a blind sort.
        const census = await page.evaluate(() => globalThis.tank.live.census());
        writeFileSync(out + "/" + name + "-day" + day + ".json", JSON.stringify(Object.fromEntries(census), null, 1) + "\n");
        await overlay(page);
        await settle(page, 400);
        await shot(name + "-day" + day + "-ways");
        await overlay(page);
        await page.evaluate(() => globalThis.tank.pause(false));
      }
    },
  });
}
if (mode === "film") {
  const day = Number(rest[0]),
    rate = Number(rest[1] ?? 1),
    seconds = Number(rest[2] ?? 20);
  if (!(day > 0)) throw Error("Give a day");
  await watch({
    path: "/kin/?seed=" + seed + "&quiet&rule=" + rule + "&day=" + day + "&rate=" + rate,
    out,
    video: name + "-day" + day,
    width: 960,
    height: 600,
    run: async (page) => {
      await page.evaluate(() => globalThis.tank.ready);
      await overlay(page);
      await settle(page, seconds * 1000);
      // The day the recording ended on, for the write-up.
      console.log("ended on day " + (await page.evaluate(() => Math.floor(globalThis.tank.live.stage.t / 960))));
    },
  });
}
if (mode === "notes") {
  const day = Number(rest[0]);
  if (!(day > 0)) throw Error("Give a day");
  await watch({
    path: "/kin/?seed=" + seed + "&rule=" + rule,
    out,
    run: async (page, shot) => {
      if (day > 1) await skip(page, day - 1);
      await page.evaluate(() => document.getElementById("guide").click());
      await settle(page, 1500);
      await page.evaluate(() => document.getElementById("history").scrollIntoView({ block: "center" }));
      await settle(page, 600);
      await shot(name + "-day" + day + "-notes");
    },
  });
}
