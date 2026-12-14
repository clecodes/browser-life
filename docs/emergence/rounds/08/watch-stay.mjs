// Watch the Stay tank through the glass.
//   node docs/emergence/rounds/08/watch-stay.mjs days <seed> <rule> <founder mouth|0> <day> [<day> ...]   frames at the start of each day, plain and with the ring (Line of descent)
//   node docs/emergence/rounds/08/watch-stay.mjs film <seed> <rule> <founder mouth|0> <day>               a short recording from that day
// A founder mouth of 0 means the usual founder.
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/r08-stay";
const RULES = ["live", "stop", "size", "mouth", "both", "size-eaters", "size-rest", "mouth-eaters", "mouth-rest"];
const [mode = "days", seed = "1", rule = "live", mouth = "0", ...rest] = process.argv.slice(2);
if (!RULES.includes(rule)) throw Error("Unknown rule " + rule);
const start = +mouth ? "&mouth=" + +mouth : "";
const name = rule + (+mouth ? "-m" + +mouth : "") + "-" + seed;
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
    path: "/stay/?seed=" + seed + "&quiet&rule=" + rule + start,
    out,
    run: async (page, shot) => {
      let at = 1;
      for (const day of list) {
        if (day > at) await skip(page, day - at);
        at = day;
        await settle(page, 3000);
        await shot(name + "-day" + day);
        await overlay(page);
        await settle(page, 400);
        await shot(name + "-day" + day + "-lines");
        await overlay(page);
      }
    },
  });
}
if (mode === "film") {
  const day = Number(rest[0]);
  if (!(day > 0)) throw Error("Give a day");
  await watch({
    path: "/stay/?seed=" + seed + "&quiet&rule=" + rule + start + "&day=" + day,
    out,
    video: name + "-day" + day,
    width: 960,
    height: 600,
    run: async (page) => {
      await page.evaluate(() => globalThis.tank.ready);
      await settle(page, 20000);
    },
  });
}
