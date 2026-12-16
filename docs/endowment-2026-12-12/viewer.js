// playwright-cli run-code --filename=docs/endowment-2026-12-12/viewer.js
async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const el = (id) => page.locator("#" + id),
    click = (id) => el(id).click({ timeout: 5000 });
  const check = (ok, s) => {
    if (!ok) throw Error(s);
  };
  const label = async (id, s) =>
    check((await el(id).textContent()).includes(s), id + " expected " + s);
  const select = (id, v) => el(id).selectOption(v);
  const fit = async () => {
    for (const width of [320, 390, 675, 768, 900, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      check(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("button,input,select")]
              .filter((e) => e.offsetWidth)
              .every((e) => e.getBoundingClientRect().right <= innerWidth + 1),
        ),
        "overflow " + width,
      );
    }
  };
  const score = async (a, b) => {
    const v = await el("scores").locator("strong").allTextContents();
    check(v.join(",") === [a, b].join(","), "score " + v);
  };
  await select("example", "stack");
  await fit();
  await label("clock", "96");
  await click("step");
  await label("clock", "97");
  await click("start");
  await label("clock", "Tick 0");
  await el("tank").press("ArrowLeft");
  await click("plus");
  await click("minus");
  await click("fit");
  await select("speed", "240");
  await click("play");
  await page.waitForFunction(
    () => document.querySelector("#seek").valueAsNumber > 150,
    null,
    { timeout: 4000 },
  );
  await click("play");
  await page.getByRole("button", { name: "See stack" }).click();
  await label("clock", "141");
  await page.getByRole("button", { name: "Next release" }).click();
  await label("clock", "151");
  await click("film");
  await click("film");
  await select("view", "full");
  await click("end");
  await score(2, 0);
  await el("seek").fill("150");
  await score(0, 0);
  await click("end");
  await score(2, 0);
  for (const mode of ["rinse", "drain"]) {
    await select("mode", mode);
    await click("apply");
    await click("end");
    await score(mode === "rinse" ? 2 : 0, 0);
  }
  await select("example", "loops");
  await click("end");
  await score(0, 1);
  await select("example", "mutation");
  await click("end");
  await score(2, 0);
  await select("example", "calm");
  await click("end");
  await score(0, 3);
  await select("example", "wild");
  await label("caption", "7-link");
  await click("end");
  await click("loose");
  await el("seed").fill("1113");
  await select("q", "72");
  await select("stack", "3");
  await click("mutation");
  await click("apply");
  await label("seedStamp", "1113");
  await click("end");
  await score(2, 0);
  await select("mode", "discard");
  await click("apply");
  await click("end");
  await score(0, 0);
  await select("definition", "shared");
  await label("bars", "7.09");
  await select("definition", "strict");
  await label("bars", "1.42");
  await select("series", "equal");
  await label("sample", "120 seeds");
  await label("bars", "2.45");
  await label("bars", "0.63");
  await select("definition", "shared");
  await label("bars", "4.38");
  await label("bars", "0.59");
  await fit();
  await select("series", "selected");
  await select("definition", "strict");
  await label("sample", "72 seeds");
  await click("help");
  await click("close");
  await select("example", "stack");
  await select("speed", "24");
  check((await el("error").isHidden()) && !errors.length, errors.join(","));
  return "Passed five examples, four custom runs, frame controls, both series and evidence modes and seven screen widths.";
}
