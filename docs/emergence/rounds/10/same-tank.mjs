// Is the tank on the page the tank the panel measured?
//   node docs/emergence/rounds/10/same-tank.mjs <seed> <rule> <day> [<day> ...]
// Opens the Kin page, pauses it, steps it tick by tick to the end of each
// day and compares the page's own counts with the panel's line for that seed
// and arm on that day: bodies, hunters and sippers. (The medians are printed
// and not compared: the page shows the upper of two middle values and the
// panel their mean.) The page draws a frame about once a tank day on the way,
// so a drawing rule that changed anything in the water would be likely to
// show here as a count that differs. It is not a frame at every tick.
import { readFileSync } from "node:fs";
import { watch } from "../../tools/watch.mjs";

const DAY = 960;
const [seed = "1001", rule = "narrow", ...rest] = process.argv.slice(2);
const days = rest.map(Number);
if (!days.length || days.some((d, i) => !(d > (i ? days[i - 1] : 0)))) throw Error("Days must be whole, above 0 and rising");
const line = readFileSync("docs/emergence/rounds/10/panel.jsonl", "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .find((l) => l.seed === Number(seed) && l.arm === rule && !l.copy);
if (!line) throw Error("No panel line for " + rule + " " + seed);

let bad = 0;
await watch({
  path: "/kin/?seed=" + seed + "&quiet&rule=" + rule,
  out: "docs/emergence/evidence/r10-kin",
  run: async (page) => {
    await page.evaluate(() => globalThis.tank.pause(true));
    for (const day of days) {
      // In pieces, with a frame drawn between them.
      for (;;) {
        const left = await page.evaluate(
          ([until, most]) => {
            const live = globalThis.tank.live;
            for (let i = 0; i < most && live.stage.t < until; i++) live.step();
            return until - live.stage.t;
          },
          [day * DAY, DAY],
        );
        if (left <= 0) break;
        await page.waitForTimeout(40);
      }
      const rows = await page.evaluate(() => globalThis.tank.live.census().map(([, v]) => v));
      const page5 = [rows[0], rows[1], rows[2], rows[4], rows[5]].map(Number);
      const i = day - 1;
      const panel = [line.n[i], line.ways[i][0], line.ways[i][1], line.mouth[i], line.adult[i]];
      const same = [0, 1, 2].every((k) => page5[k] === panel[k]);
      if (!same) bad++;
      console.log(rule + " " + seed + " end of day " + day + ": page " + page5.join(", ") + " · panel " + panel.join(", ") + " · " + (same ? "same" : "DIFFERENT"));
    }
  },
});
if (bad) throw Error(bad + " days differ");
