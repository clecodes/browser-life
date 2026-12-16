// playwright-cli run-code --filename=docs/tidepool-2026-12-12/viewer.js
async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const item = (id) => page.locator("#" + id);
  const click = (id) => item(id).click({ timeout: 3500 });
  const text = (id) => item(id).textContent();
  const check = (ok, why) => {
    if (!ok) throw Error(why);
  };
  const frame = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done(true))),
        ),
    );
  const read = () => item("sea").evaluate((c) => c.toDataURL());
  const step = async () => {
    await click("step");
    await frame();
  };
  await page.goto(new URL("/tidepool/?join", page.url()).href);
  await item("seek").waitFor();
  check((await text("when")) === "Tick 151", "expected seed 1 contact at 151");
  await item("seek").fill("151");
  await frame();
  check((await text("caption")).includes("Bridge intact"), "contact");
  for (const width of [320, 390, 780, 860, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1020 });
    await frame();
    check(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("button,select,input")]
            .filter((e) => e.offsetWidth)
            .every((e) => e.getBoundingClientRect().right <= innerWidth + 1),
      ),
      "overflow " + width,
    );
  }
  await page.screenshot({ path: "output/playwright/contact.png" });
  await item("seek").fill("151");
  await frame();
  const at = await read();
  await item("seek").fill("150");
  await frame();
  check((await text("caption")).includes("Approach"), "pre-contact");
  await step();
  check(
    (await text("tick")) === "Tick 151" &&
      (await text("caption")).includes("Bridge intact") &&
      (await read()) === at,
    "deterministic scrub",
  );
  for(const [at,rings] of [[204,4],[277,5],[328,6]]){
    await page.locator('#marks [data-at="'+at+'"]').click({timeout:3000});
    await frame();
    check((await text('caption')).includes(rings+' rings · Tick '+at),'assembly '+at);
  }
  await click("again");
  await frame();
  check((await text("caption")).includes("Approach"), "replay");
  await click("back");
  await click("play");
  await frame();
  check((await text("play")) === "Play", "pause");
  await click("keep");
  const live = await text("tick");
  await click("watch");await frame();await click("back");await frame();
  check((await text("tick"))===live, "replay advanced paused water");
  await click("keep");
  const old = await read(),
    t = await text("tick");
  await click("tide");
  await frame();
  await page.waitForFunction(
    () => document.querySelector("#play").textContent === "Play",
  );
  check((await text("tick")) !== t, "advance");
  await click("restore");
  await frame();
  check((await text("tick")) === t && (await read()) === old, "restore");
  await click("find");
  await frame();
  check((await text("info")).includes("bridge strength"), "follow");
  await click("cut");
  await frame();
  check((await text("info")).includes("no bridge"), "cut");
  await click("release");
  await click("ring");
  await frame();
  check((await text("caption")).includes("Following"), "ring");
  await click("home");
  const before = await read();
  const rect = await item("sea").boundingBox(),
    x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 22, { steps: 5 });
  await page.mouse.up();
  await frame();
  check(before !== (await read()), "orbit");
  await click("in");
  await click("out");
  await click("home");
  for (const mode of ["steady", "clear", "quiet", "shifted", "ocean"]) {
    await item("mode").selectOption(mode);
    await step();
    check((await text("residual")) === "Residual 0", mode);
  }
  for (const layer of ["heat", "flow", "bonds", "water"]) {
    const prior = await read();
    await item("view").selectOption(layer);
    await frame();
    check(prior !== (await read()), layer);
  }
  await click("notes");
  await click("close");
  await item("seed").fill("23");
  await click("restart");
  await frame();
  check(
    (await text("play")) === "Pause" && (await item("watch").isDisabled()),
    "new seed",
  );
  check(!errors.length && (await item("error").isHidden()), errors.join(" "));
  return "Passed replay, layout, camera, branches, interventions, overlays and restart";
}
