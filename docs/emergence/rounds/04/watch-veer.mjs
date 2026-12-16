// Watch the Veer tank through the glass.
//   node docs/emergence/rounds/04/watch-veer.mjs look [seed]            a first look on a development seed
//   node docs/emergence/rounds/04/watch-veer.mjs days <seed> <rule> <day> [<day> ...]   frames at the start of each day, plain and with the ring (Dive or rise; frames named -larger were taken with the first overlay, the pull on larger bodies)
//   node docs/emergence/rounds/04/watch-veer.mjs film <seed> <rule> <day>               a short recording from that day
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/r04-veer";
const RULES = ["veer", "plain", "shadow", "scramble", "no-prey", "gape", "remains"];
const [mode = "look", seed = "2", rule = "veer", ...rest] = process.argv.slice(2);
if (!RULES.includes(rule)) throw Error("Unknown rule " + rule);
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const skip = (page, days) => page.evaluate((d) => globalThis.tank.skip(d), days);
const overlay = (page) => page.evaluate(() => document.getElementById("overlay").click());

if (mode === "look")
  await watch({
    path: "/veer/?seed=" + seed,
    out,
    run: async (page, shot) => {
      await settle(page, 4000);
      await shot("look-start");
      await skip(page, 29);
      await settle(page);
      await shot("look-day30");
      await skip(page, 30);
      await settle(page);
      await shot("look-day60");
      await overlay(page);
      await settle(page, 500);
      await shot("look-day60-ring");
      await overlay(page);
      await page.click("#guide");
      await settle(page, 800);
      await shot("look-notes");
      await page.click("#guide");
      // Follow the body with the widest mouth.
      await page.evaluate(() => {
        const t = globalThis.tank;
        const list = [...t.live.stage.bodies];
        t.follow(list.sort((a, c) => c.oil * c.mouth - a.oil * a.mouth)[0]);
      });
      await settle(page, 3000);
      await shot("look-follow");
    },
  });
if (mode === "days") {
  const list = rest.map(Number);
  if (!list.length || list.some((d, i) => !(d > (i ? list[i - 1] : 0)))) throw Error("Days must be whole, above 0 and rising");
  await watch({
    path: "/veer/?seed=" + seed + "&quiet&rule=" + rule,
    out,
    run: async (page, shot) => {
      let at = 1;
      for (const day of list) {
        if (day > at) await skip(page, day - at);
        at = day;
        await settle(page, 3000);
        await shot(rule + "-" + seed + "-day" + day);
        await overlay(page);
        await settle(page, 400);
        await shot(rule + "-" + seed + "-day" + day + "-dive");
        await overlay(page);
      }
    },
  });
}
if (mode === "film") {
  const day = Number(rest[0]);
  if (!(day > 0)) throw Error("Give a day");
  await watch({
    path: "/veer/?seed=" + seed + "&quiet&rule=" + rule + "&day=" + day,
    out,
    video: rule + "-" + seed + "-day" + day,
    width: 960,
    height: 600,
    run: async (page) => {
      await page.evaluate(() => globalThis.tank.ready);
      await settle(page, 20000);
    },
  });
}
