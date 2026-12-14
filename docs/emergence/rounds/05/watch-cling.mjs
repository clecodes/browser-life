// Watch the Cling tank through the glass.
//   node docs/emergence/rounds/05/watch-cling.mjs planted <seed> <rule> <hold> <mouth> <day> [<day> ...]   the experimenter's planted tank (gate 3)
//   node docs/emergence/rounds/05/watch-cling.mjs days <seed> <rule> <day> [<day> ...]    frames at the start of each day, plain and with the ring (Who holds on)
//   node docs/emergence/rounds/05/watch-cling.mjs film <seed> <rule> <day> [extra query]  a short recording from that day
//   node docs/emergence/rounds/05/watch-cling.mjs hash <seed> <rule> <days>               the tank's hash after that many days with the glass drawing, to set beside a headless run
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/r05-cling";
const RULES = ["cling", "nip", "ride", "shadow", "scramble", "any", "weed"];
const [mode = "days", seed = "1", rule = "cling", ...rest] = process.argv.slice(2);
if (!RULES.includes(rule)) throw Error("Unknown rule " + rule);
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const skip = (page, days) => page.evaluate((d) => globalThis.tank.skip(d), days);
const overlay = (page) => page.evaluate(() => document.getElementById("overlay").click());
const rising = (list) => {
  if (!list.length || list.some((d, i) => !(d > (i ? list[i - 1] : 0)))) throw Error("Days must be whole, above 0 and rising");
  return list;
};
async function frames(page, shot, name, list) {
  let at = 1;
  for (const day of list) {
    if (day > at) await skip(page, day - at);
    at = day;
    await settle(page, 3000);
    await shot(name + "-day" + day);
    await overlay(page);
    await settle(page, 400);
    // "-hold" frames were taken with the first overlay (a ring on every body
    // by its inherited number). The overlay now shows live holds: "-holding".
    await shot(name + "-day" + day + "-holding");
    await overlay(page);
  }
}

if (mode === "planted") {
  const [hold, mouth, ...days] = rest;
  const list = rising(days.map(Number));
  await watch({
    path: "/cling/?seed=" + seed + "&quiet&rule=" + rule + "&plant=" + hold + "&mouth=" + mouth,
    out,
    run: (page, shot) => frames(page, shot, "planted-" + rule + "-" + seed + "-h" + hold + "m" + mouth, list),
  });
}
if (mode === "days") {
  const list = rising(rest.map(Number));
  await watch({
    path: "/cling/?seed=" + seed + "&quiet&rule=" + rule,
    out,
    run: (page, shot) => frames(page, shot, rule + "-" + seed, list),
  });
}
if (mode === "film") {
  const day = Number(rest[0]);
  if (!(day > 0)) throw Error("Give a day");
  const extra = rest[1] ? "&" + rest[1] : "";
  await watch({
    path: "/cling/?seed=" + seed + "&quiet&rule=" + rule + "&day=" + day + extra,
    out,
    video: (extra ? "planted-" : "") + rule + "-" + seed + "-day" + day,
    width: 960,
    height: 600,
    run: async (page) => {
      await page.evaluate(() => globalThis.tank.ready);
      await settle(page, 20000);
    },
  });
}
if (mode === "hash") {
  const days = Number(rest[0]);
  await watch({
    path: "/cling/?seed=" + seed + "&quiet&rule=" + rule,
    out,
    run: async (page) => {
      await settle(page, 3000); // drawn frames first, so the glass has run
      await skip(page, days);
      await settle(page, 3000);
      const got = await page.evaluate(() => {
        const s = globalThis.tank.live.stage;
        return { t: s.t, hash: s.hash() };
      });
      console.log(JSON.stringify(got));
    },
  });
}
