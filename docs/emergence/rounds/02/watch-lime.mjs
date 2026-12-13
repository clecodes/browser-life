// Watch the Lime tank through the glass.
//   node docs/emergence/rounds/02/watch-lime.mjs look            a first look on a development seed
//   node docs/emergence/rounds/02/watch-lime.mjs days <seed>     days 1, 50, 100 and 200 in five arms, plain and with the inheritance overlay
//   node docs/emergence/rounds/02/watch-lime.mjs film <seed>     a short recording at day 100
//   node docs/emergence/rounds/02/watch-lime.mjs rings <seed>    after the visual review: day 200 at the two short-lime levels, with the
//                                                                overlay as a ring only and bites on bodies drawn as strokes
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/r02-lime";
const [mode = "look", seed = "2"] = process.argv.slice(2);
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const skip = (page, days) => page.evaluate((d) => globalThis.tank.skip(d), days);
const overlay = (page) => page.evaluate(() => document.getElementById("overlay").click());

if (mode === "look")
  await watch({
    path: "/lime/?seed=" + seed,
    out,
    run: async (page, shot) => {
      await settle(page, 4000);
      await shot("look-start");
      await skip(page, 11);
      await settle(page);
      await shot("look-day12");
      await skip(page, 48);
      await settle(page);
      await shot("look-day60");
      await overlay(page);
      await settle(page, 500);
      await shot("look-day60-recipes");
      await overlay(page);
      await page.click("#guide");
      await settle(page, 800);
      await shot("look-notes");
      await page.click("#guide");
      // Follow a body that is full and waiting for lime, if there is one.
      await page.evaluate(() => {
        const t = globalThis.tank;
        const list = [...t.live.stage.bodies];
        const b = list.find((m) => m.oil >= m.adult) ?? list.sort((a, c) => c.bone - a.bone)[0];
        t.follow(b);
      });
      await settle(page, 3000);
      await shot("look-follow");
    },
  });
if (mode === "days")
  for (const rule of ["lime-3", "lime-27", "clone-k", "idle", "shuffle"])
    await watch({
      path: "/lime/?seed=" + seed + "&quiet&rule=" + rule,
      out,
      run: async (page, shot) => {
        // Every frame is taken at the start of its day, which is near noon,
        // at the same tick in every arm.
        let at = 1;
        for (const day of [1, 50, 100, 200]) {
          if (day > at) await skip(page, day - at);
          at = day;
          await settle(page, 3000);
          await shot(rule + "-day" + day);
          await overlay(page);
          await settle(page, 400);
          await shot(rule + "-day" + day + "-recipes");
          await overlay(page);
        }
      },
    });
if (mode === "film")
  await watch({
    path: "/lime/?seed=" + seed + "&quiet&day=100",
    out,
    video: "lime-day100",
    width: 960,
    height: 600,
    run: async (page) => {
      await page.evaluate(() => globalThis.tank.ready);
      await settle(page, 20000);
    },
  });
if (mode === "rings")
  for (const rule of ["lime-1", "lime-3"])
    await watch({
      path: "/lime/?seed=" + seed + "&quiet&rule=" + rule,
      out,
      run: async (page, shot) => {
        await skip(page, 199);
        await settle(page, 3000);
        await shot(rule + "-day200-strokes");
        await overlay(page);
        await settle(page, 400);
        await shot(rule + "-day200-rings");
      },
    });
