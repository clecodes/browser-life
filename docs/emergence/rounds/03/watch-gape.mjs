// Watch the Gape tank through the glass.
//   node docs/emergence/rounds/03/watch-gape.mjs look [seed]     a first look on a development seed
//   node docs/emergence/rounds/03/watch-gape.mjs days <seed>     days 1, 50, 100 and 200 in every arm, plain and with the inherited-mouth ring
//   node docs/emergence/rounds/03/watch-gape.mjs film <seed>     a short recording at day 200
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/r03-gape";
const [mode = "look", seed = "2"] = process.argv.slice(2);
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const skip = (page, days) => page.evaluate((d) => globalThis.tank.skip(d), days);
const overlay = (page) => page.evaluate(() => document.getElementById("overlay").click());

if (mode === "look")
  await watch({
    path: "/gape/?seed=" + seed,
    out,
    run: async (page, shot) => {
      await settle(page, 4000);
      await shot("look-start");
      await skip(page, 59);
      await settle(page);
      await shot("look-day60");
      await skip(page, 100);
      await settle(page);
      await shot("look-day160");
      await overlay(page);
      await settle(page, 500);
      await shot("look-day160-mouths");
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
if (mode === "days")
  for (const rule of ["gape", "no-slip", "no-prey", "slip-3", "clone"])
    await watch({
      path: "/gape/?seed=" + seed + "&quiet&rule=" + rule,
      out,
      run: async (page, shot) => {
        // Every frame is taken at the start of its day, at the same tick in
        // every arm.
        let at = 1;
        for (const day of [1, 50, 100, 200]) {
          if (day > at) await skip(page, day - at);
          at = day;
          await settle(page, 3000);
          await shot(rule + "-" + seed + "-day" + day);
          await overlay(page);
          await settle(page, 400);
          await shot(rule + "-" + seed + "-day" + day + "-mouths");
          await overlay(page);
        }
      },
    });
// Asked for by the visual review: the days before a tank empties, and one
// arm on one seed at day 200.
//   node docs/emergence/rounds/03/watch-gape.mjs late <seed> <day> [<day> ...]
//   node docs/emergence/rounds/03/watch-gape.mjs one <seed> <rule>
if (mode === "late" || mode === "one") {
  const rule = mode === "one" ? process.argv[4] : "gape";
  const list = mode === "one" ? [200] : process.argv.slice(4).map(Number);
  if (!["gape", "no-slip", "no-prey", "slip-3", "clone"].includes(rule))
    throw Error("Unknown rule " + rule);
  if (!list.length || list.some((d, i) => !(d > (i ? list[i - 1] : 1))))
    throw Error("Days must be whole, above 1 and rising");
  await watch({
    path: "/gape/?seed=" + seed + "&quiet&rule=" + rule,
    out,
    run: async (page, shot) => {
      let at = 1;
      for (const day of list) {
        await skip(page, day - at);
        at = day;
        await settle(page, 3000);
        await shot(rule + "-" + seed + "-day" + day);
        await overlay(page);
        await settle(page, 400);
        await shot(rule + "-" + seed + "-day" + day + "-mouths");
        await overlay(page);
      }
    },
  });
}
if (mode === "film")
  await watch({
    path: "/gape/?seed=" + seed + "&quiet&day=200",
    out,
    video: seed === "2" ? "gape-day200" : "gape-" + seed + "-day200",
    width: 960,
    height: 600,
    run: async (page) => {
      await page.evaluate(() => globalThis.tank.ready);
      await settle(page, 20000);
    },
  });
