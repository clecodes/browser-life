// playwright-cli run-code --filename=docs/confluence-2026-12-12/viewer.js
async (page) => {
  const failures = [];
  page.on("pageerror", (e) => failures.push(e.message));
  const by = (id) => page.locator("#" + id),
    click = (id) => by(id).click({ timeout: 5000 });
  const choose = (id, v) => by(id).selectOption(v);
  const check = (ok, hint) => {
    if (!ok) throw Error(hint);
  };
  const label = async (id, str) =>
    check((await by(id).textContent()).includes(str), id + " needs " + str);
  const score = async (a, b) => {
    const got = await by("scores").locator("strong").allTextContents();
    check(
      got.join(",") === [a, b].join(","),
      "Expected " + a + " " + b + " got " + got.join(","),
    );
  };
  const fit = async () => {
    for (const width of [320, 375, 650, 750, 900, 1080, 1440]) {
      await page.setViewportSize({ width, height: 1030 });
      check(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("button, input, select")]
              .filter((n) => n.offsetWidth)
              .every((n) => n.getBoundingClientRect().right <= innerWidth + 1),
        ),
        "overflow at " + width,
      );
    }
  };
  await choose("example", "four");
  await fit();
  await label("clock", "184");
  await click("step");
  await label("clock", "185");
  const go = async (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await go("Start apart");
  await label("clock", "Tick 0");
  await go("Connection");
  await label("clock", "Tick 11");
  await go("New assembly");
  await label("clock", "195");
  await go("Exact copy 1");
  await label("clock", "399");
  await go("Exact copy 2");
  await label("clock", "651");
  await click("blocked");
  await label("clock", "651");
  await click("active");
  await click("end");
  await score(11, 4);
  await by("seek").fill("10");
  await label("clock", "Tick 10 ");
  await score(0, 0);
  await choose("speed", "72");
  await click("play");
  await page.waitForFunction(
    () => document.querySelector("#seek").valueAsNumber > 50,
    null,
    { timeout: 5000 },
  );
  await click("play");
  await by("tank").press("ArrowLeft");
  for (const id of ["minus", "plus", "fit", "film", "film"]) await click(id);
  for (const view of ["bits", "full", "follow"]) await choose("view", view);
  for (const [name, a, b] of [
    ["storm", 6, 3],
    ["overlap", 5, 0],
    ["trait", 9, 4],
    ["loss", 1, 6],
  ]) {
    await choose("example", name);
    await click("end");
    await score(a, b);
  }
  await choose("example", "pair");
  await fit();
  await go("Connection");
  await label("clock", "Tick 13 ");
  await click("end");
  await click("blocked");
  for (const [control, title] of [["pin", "Tether only"], ["sham", "Pay only"], ["off", "Block joining"]]) {
    await choose("control", control);
    await label("blocked", title);
    await label("clock", "1,500 / 1,500");
    await score(2, 1);
    await label("scores", "Partners at second2 / 20 / 2");
  }
  await choose("example", "loose");
  await label("clock", "6,000");
  await click("step");
  await label("scores", "Bit flips");
  await choose("example", "storm");
  await by("seed").fill("4057");
  await click("apply");
  await label("stamp", "4057");
  await click("end");
  await score(5, 1);
  for (const [name, labelText] of [
    ["pair", "93 / 207"],
    ["trait", "56.6%"],
    ["storm", "655"],
    ["yield", "6.73"],
  ]) {
    await choose("metric", name);
    await label("chart", labelText);
  }
  await click("help");
  await click("close");
  await choose("example", "four");
  await choose("speed", "24");
  check(
    (await by("error").isHidden()) && !failures.length,
    "page failures " + failures,
  );
  return "Passed seven examples, a custom run, frame controls, both sides, four recorded comparisons and seven widths.";
}
