// playwright-cli run-code --filename=docs/wake-2026-12-12/viewer.js
async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const item = (id) => page.locator("#" + id),
    click = (id) => item(id).click({ timeout: 4000 }),
    text = (id) => item(id).textContent();
  const mode = (m) =>
    page.locator("[data-mode=" + m + "]").click({ timeout: 4000 });
  const check = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const go = async (q) => {
    await page.goto(new URL(q, page.url()).href);
    await page.waitForFunction(
      () => document.getElementById("time").textContent.includes("Tick"),
      null,
      { timeout: 8000 },
    );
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
  const jump = (name) =>
    item("jumps").getByText(name, { exact: true }).click({ timeout: 4000 });
  const watch = async () =>
    page.waitForFunction(
      () => document.getElementById("play").textContent === "Pause",
      null,
      { timeout: 4000 },
    );
  await go("?tick=181");
  await fit();
  check((await text("evidence")).includes("72 distinct"), "three assemblies");
  await item("tank").press("ArrowLeft");
  await click("fit");
  await click("full");
  await click("track");
  await jump("First");
  await click("step");
  check(
    (await text("time")) === "Tick 94" &&
      (await text("bound")) === "0" &&
      (await text("flight")) === "228",
    "first release",
  );
  await item("seek").fill("98");
  check(+(await text("marks")) > 0, "packet landing");
  await mode("edited");
  check(
    (await text("time")) === "Tick 201" &&
      (await text("caption")).includes("Bridge moved"),
    "bridge",
  );
  await jump("Third");
  check(
    (await item("family").locator("strong").allTextContents()).join("/") ==
      "2 + 2/2 + 3/2 + 3",
    "inherit edit",
  );
  const t = await text("time");
  await go(await item("frame").getAttribute("href"));
  check(
    (await text("time")) === t &&
      (await text("evidence")).includes("manual edit"),
    "deep link",
  );
  await mode("muted");
  await jump("Check site");
  check(
    (await text("time")) === "Tick 337" &&
      (await text("evidence")).includes("did not return"),
    "mute",
  );
  await mode("dispersed");
  await mode("untouched");
  await item("speed").selectOption("160");
  await item("seek").fill("88");
  await click("play");
  await watch();
  await page.waitForFunction(
    () => document.getElementById("time").textContent === "Tick 93",
    null,
    { timeout: 3000 },
  );
  await click("play");
  await click("guide");
  await click("close");
  await go("?source=sea&seed=201&tick=590");
  check(
    (await text("evidence")).includes("42 distinct") &&
      (await text("family")).includes("15 links"),
    "open water",
  );
  await fit();
  await jump("Third");
  check((await text("time")) === "Tick 824", "last discharge");
  await mode("muted");
  await jump("Check site");
  check(
    (await text("evidence")).includes("did not return"),
    "mute one spontaneous writer",
  );
  await item("source").selectOption("33");
  await item("policy").selectOption("silent");
  await item("seed").fill("1");
  await click("start");
  await watch();
  await jump("Start");
  check(
    (await text("frame")).includes("Rival") && (await text("bound")) === "24",
    "new source",
  );
  check(
    !errors.length && !(await item("error").isVisible()),
    JSON.stringify(errors),
  );
  return "Verified responsive layout, signal flight, branching, interventions, link reconstruction, loose-grain sequence, fast playback, restart.";
}
