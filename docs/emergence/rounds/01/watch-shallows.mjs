// Observe the reference aquarium before changing anything.
// node docs/emergence/rounds/01/watch-shallows.mjs
import { watch } from "../../tools/watch.mjs";

const out = "docs/emergence/evidence/r01-shallows";
await watch({
  path: "/shallows/",
  out,
  video: "shallows",
  run: async (page, shot) => {
    await page.waitForTimeout(4000);
    await shot("day-open");
    // Follow a grazer from the field guide.
    await page.click("#guide");
    await page.waitForTimeout(600);
    await shot("guide");
    await page.click("#residents button:nth-child(2)");
    await page.waitForTimeout(5000);
    await shot("follow-grazer");
    await page.click("#leave");
    // Feed above the middle of the tank and watch the response.
    await page.click("#feed");
    await page.mouse.click(720, 300);
    await page.waitForTimeout(2500);
    await shot("feed-2s");
    await page.waitForTimeout(6000);
    await shot("feed-8s");
    // Run at double speed into the night.
    await page.click("#rate");
    await page.keyboard.press("h");
    await page.waitForTimeout(22000);
    await shot("dusk");
    await page.waitForTimeout(14000);
    await shot("night");
  },
});
console.log("saved to " + out);
