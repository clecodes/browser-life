// playwright-cli run-code --filename=docs/nacre-2026-12-12/viewer.js
async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const item = (id) => page.locator("#" + id),
    click = (id) => item(id).click({ timeout: 3500 }),
    text = (id) => item(id).textContent();
  const check = (x, msg) => {
    if (!x) throw Error(msg);
  };
  const delay = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done(true))),
        ),
    );
  const go = async (query) => {
    await page.goto(new URL(query, page.url()).href);
    await delay();
  };
  const stop = async (i) => page.locator("#stops button").nth(i).click();
  // Read from a disposable canvas. Repeated readbacks on the viewer
  // canvas can switch Chrome between GPU and CPU rasterisation.
  const image = (id) =>
    item(id).evaluate((c) => {
      const copy = document.createElement("canvas");
      copy.width = 128;
      copy.height = 128;
      const ctx = copy.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(c, 0, 0, 128, 128);
      return Array.from(ctx.getImageData(0, 0, 128, 128).data);
    });
  // Rasterisation can differ across renderers. Require consistent
  // previews within two channel levels on average. Counts stay exact.
  const same = (a, b) =>
    a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length < 2;
  const fit = async () => {
    for (const width of [320, 390, 780, 860, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1020 });
      await delay();
      check(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("button,input,select")]
              .filter((e) => e.offsetWidth)
              .every((e) => e.getBoundingClientRect().right <= innerWidth + 1),
        ),
        "overflow " + width + " " + page.url(),
      );
    }
  };
  await go("?edit");
  check(
    (await text("result")) === "Mixed" && (await text("clock")) === "Tick 158",
    "edited",
  );
  await fit();
  await item("tank").press("ArrowLeft");
  await click("reset");
  await stop(3);
  check(
    (await text("bound")) === "0" &&
      (await text("retired")) === "484" &&
      +(await text("charge")) > 0 &&
      (await text("loose")) === "0",
    "second empty interval",
  );
  await stop(6);
  check(
    (await text("result")) === "Mixed" &&
      (await text("check")) === "Residual 0",
    "second rewrite",
  );
  const link = await item("active").getAttribute("href");
  const end = await image("tank");
  await go(link);
  check(
    same(await image("tank"), end) && (await text("clock")) === "Tick 474",
    "restore edited frame",
  );
  await click("edit");
  await stop(6);
  check((await text("result")) === "Tidepool", "undo");
  await item("mode").selectOption("turn");
  check((await text("active")).includes("Move the trace"), "draft options");
  await click("start");
  await stop(4);
  check((await text("result")) === "Mixed", "rotated band");
  await item("layer").selectOption("trace");
  await click("step");
  check(
    (await text("clock")) === "Tick 317" &&
      (await text("status")).includes("Trace only"),
    "step",
  );
  await go("?water");
  check((await text("detail")).startsWith("36 of 36"), "wall adjustment");
  await click("glass");
  check((await text("detail")).startsWith("29 of 36"), "standard walls");
  await go(await item("active").getAttribute("href"));
  check((await text("detail")).startsWith("29 of 36"), "harvest replay");
  await click("resume");
  await click("step");
  check((await text("clock")) === "Tick 401", "open water");
  await click("lift");
  await stop(4);
  check((await text("counts")).includes("401"), "manual harvest");
  await click("switch");
  await delay();
  check(
    (await text("return0")) === "13 of 22 links returned" &&
      (await text("return1")) === "0 of 22 links returned",
    "natural survey",
  );
  await fit();
  const left = await image("left"),
    right = await image("right");
  await item("right").press("ArrowRight");
  check(
    !same(await image("left"), left) && !same(await image("right"), right),
    "shared orbit",
  );
  await click("fit");
  await click("before");
  check(same(await image("left"), await image("right")), "identical original");
  await click("vacant");
  check(
    (await text("charge0")) === (await text("charge1")) &&
      !same(await image("left"), await image("right")),
    "trace shuffled",
  );
  await click("outcome");
  check(
    same(await image("left"), left) &&
      (await text("return0")) === "13 of 22 links returned",
    "replay",
  );
  await item("sample").fill("164");
  await click("load");
  await item("scrub").fill("121");
  const shot = await image("right");
  await go(await item("paired").getAttribute("href"));
  check(
    same(await image("right"), shot) && (await text("paired")) === "Seed 164",
    "paired replay",
  );
  await click("guide");
  await click("close");
  await click("switch");
  await item("tank").waitFor();
  check(
    !errors.length && !(await item("error").isVisible()),
    JSON.stringify(errors),
  );
  return "Verified layouts, controls, edit, empty intervals, chamber scores, harvest, paired replay and frame links.";
}
