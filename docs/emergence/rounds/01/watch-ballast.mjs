// Watch the Ballast tank through the glass: a first look, then the same seed
// at days 1, 30, 100 and 208, the same days with no variation, and a short
// recording of an evolved tank.
//   node docs/emergence/rounds/01/watch-ballast.mjs [look|days|film|rings]
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/r01-ballast";
const mode = process.argv[2] ?? "look";
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const skip = (page, days) =>
  page.evaluate((d) => globalThis.tank.skip(d), days);

if (mode === "look")
  await watch({
    path: "/ballast/?seed=1",
    out,
    run: async (page, shot) => {
      await settle(page, 4000);
      await shot("look-start");
      await skip(page, 4);
      await settle(page);
      await shot("look-day5");
      await page.click("#guide");
      await settle(page, 800);
      await shot("look-notes");
      await page.click("#guide");
      // Follow whichever body carries the most bone.
      await page.evaluate(() => {
        const t = globalThis.tank;
        const b = [...t.live.stage.bodies].sort((a, c) => c.bone - a.bone)[0];
        t.follow(b);
      });
      await settle(page, 3000);
      await shot("look-follow");
    },
  });
if (mode === "days")
  for (const rule of ["evolve", "clone"])
    await watch({
      path: "/ballast/?seed=101&quiet&rule=" + rule,
      out,
      run: async (page, shot) => {
        // Every frame is taken at the start of its day, which is near noon,
        // at the same tick in both arms.
        let at = 1;
        for (const day of [1, 30, 100, 208]) {
          if (day > at) await skip(page, day - at);
          at = day;
          await settle(page, 3000);
          await shot(rule + "-day" + day);
        }
        // The same moment with rings coloured by inherited type.
        await page.evaluate(() => document.getElementById("overlay").click());
        await settle(page, 400);
        await shot(rule + "-day208-types");
        if (rule === "evolve") {
          await page.evaluate(() => document.getElementById("overlay").click());
          await page.keyboard.press("h");
          await page.evaluate(() => {
            const t = globalThis.tank;
            const b = [...t.live.stage.bodies].sort((a, c) => c.bone - a.bone)[0];
            t.follow(b);
          });
          await settle(page, 3000);
          await shot("evolve-day208-follow");
        }
      },
    });
if (mode === "film")
  await watch({
    path: "/ballast/?seed=101&quiet&day=30",
    out,
    video: "ballast-day30",
    width: 960,
    height: 600,
    run: async (page) => {
      await page.evaluate(() => globalThis.tank.ready);
      await settle(page, 20000);
    },
  });
console.log("saved to " + out);
// Added in round 2, when the shared overlay became a ring only: one frame to
// confirm this finished world still reads.
if (mode === "rings")
  await watch({
    path: "/ballast/?seed=101&quiet&rule=evolve",
    out,
    run: async (page, shot) => {
      await skip(page, 99);
      await settle(page, 3000);
      await page.evaluate(() => document.getElementById("overlay").click());
      await settle(page, 400);
      await shot("evolve-day100-rings");
    },
  });
