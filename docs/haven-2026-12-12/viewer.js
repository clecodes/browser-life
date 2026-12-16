// playwright-cli run-code --filename=docs/haven-2026-12-12/viewer.js
async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const item = (id) => page.locator("#" + id);
  const click = (id) => item(id).click({ timeout: 4000 });
  const jump = (name) =>
    item("jump").getByText(name, { exact: true }).click({ timeout: 4000 });
  const check = (ok, s) => {
    if (!ok) throw Error(s);
  };
  const expect = async (id, s) =>
    check((await item(id).textContent()).includes(s), id + " expected " + s);
  const choose = async (name) => {
    await item("example").selectOption(name);
    await item("stage").waitFor({ state: "visible", timeout: 18000 });
  };
  const fit = async () => {
    for (const width of [320, 390, 768, 900, 1024, 1440]) {
      await page.setViewportSize({ width, height: 992 });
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
  await choose("duel");
  await fit();
  await expect("score1", "26 / 27");
  await expect("score0", "27 / 27");
  await jump("Release");
  await expect("tick", "98");
  await expect("read1", "2,940");
  await click("step");
  await expect("tick", "99");
  await item("tank1").press("ArrowLeft");
  await click("wide");
  await click("reset");
  await click("field");
  await click("field");
  await item("speed").selectOption("160");
  await click("play");
  await page.waitForFunction(
    () => document.querySelector("#tick").textContent === "Tick 182",
    null,
    { timeout: 5000 },
  );
  await expect("play", "Play");
  await jump("End");
  await expect("read0", "336");
  await expect("read1", "No exact");
  await item("seek").fill("116");
  await expect("tick", "116");
  await click("open");
  await click("close");
  for (const [name, t, child] of [
    ["strand", 4261, 4274],
    ["delay", 6178, 6274],
    ["fork", 1062, 1166],
    ["gate", 3279, 3394],
  ]) {
    await choose(name);
    await expect("tick", String(t));
    await jump("First handoff");
    await expect("read0", String(child));
    await jump("End");
    await expect("read1", name === "delay" ? "6279" : "No exact");
  }
  await item("remove").selectOption("1");
  await item("stage").waitFor({ state: "visible" });
  await jump("End");
  await expect("read1", "3394");
  await item("remove").selectOption("4");
  await item("stage").waitFor({ state: "visible" });
  await jump("End");
  await expect("read1", "No exact");
  await choose("garden");
  await fit();
  await jump("End");
  await expect("read0", "102");
  await expect("read1", "No exact");
  await item("seed").fill("331");
  await item("control").selectOption("none");
  await item("effect").selectOption("all");
  await item("code").selectOption("33");
  await item("reach").selectOption("5");
  await click("shear");
  await item("setup").getByText("Run pair").click();
  await item("stage").waitFor({ state: "visible" });
  await expect("stamp", "331");
  await expect("right", "Bare water");
  await choose("duel");
  await fit();
  check(errors.length === 0, errors.join(" "));
  return "Passed five paired replays, partial erasures, scrubbing, playback, controls, field notes, two prepared comparisons and six widths.";
}
