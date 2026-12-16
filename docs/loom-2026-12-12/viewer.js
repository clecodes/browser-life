// With playwright-cli on /loom/, use run-code --filename=docs/loom-2026-12-12/viewer.js
async page => {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const check = (ok, name) => { if (!ok) throw Error(name); };
  const open = query => page.goto(new URL("/loom/" + query, page.url()).href);
  const item = id => page.locator("#"+id);
  const click = id => item(id).click();
  const text = id => item(id).textContent();
  const tick = async () => Number((await text("tick")).replaceAll(",",""));
  const image = id => item(id).evaluate(c => c.toDataURL());
  const state = async () => [await tick(), await image("a"), await image("b"), await text("values")].join("|");
  async function layout() {
    for (const width of [320,390,760,768,1024,1051,1440]) {
      await page.setViewportSize({width,height:1040});
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll("canvas")].every(c => c.clientWidth===c.clientHeight)), "layout " + width);
    }
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  await open("");
  check(await tick() === 1024 && await text("play")==="Play", "pause at sample");
  await layout();
  await click("find");
  check((await text("wire")).includes("Working bridge"),"working bridge");
  const family = await text("detail");
  check(Number(family.split(" ")[0]) >= 3,"parent count");
  await item("levels").press("Home");
  check((await text("detail")).startsWith("1 "),"one wire");
  await item("levels").press("End");
  for (const mode of ["wires","tiles","bridges","current"]) await item("view").selectOption(mode);
  await item("condition").selectOption("live");
  await click("fork");
  await layout();
  await click("step");
  check(await image("a") === await image("b"),"same-rule split");
  await click("save");
  const saved = await state();
  await click("jump");
  await page.waitForFunction(()=>!document.querySelector("#jump").disabled);
  const future = await state();
  check(await tick() === 2025,"skip");
  await click("mutate");
  await click("restore");
  check(await state() === saved && await item("mutate").isChecked(),"restore");
  await click("jump");
  await page.waitForFunction(()=>!document.querySelector("#jump").disabled);
  check(await state() === future,"identical future");
  await click("restore");
  await page.getByRole("button",{name:"Cut wires",exact:true}).click();
  const a = await image("a"), b = await image("b");
  await item("b").press("Enter");
  check(a === await image("a") && b !== await image("b"),"one-sided cut");
  await click("end");
  check(await image("a") === a,"keep A");
  const pos = await text("position");
  await item("a").press("ArrowUp");
  await item("a").press("+");
  check(pos !== await text("position"),"keyboard probe");
  for (const tool of ["Spark","Erase routes","Inspect"]) {
    await page.getByRole("button",{name:tool,exact:true}).click();
    await item("a").click({position:{x:60,y:84}});
  }
  for (const mode of ["fixed","decay","local","turned","lateral"]) {
    await item("condition").selectOption(mode);
    await click("fork");
    if (mode === "turned") {
      await page.getByRole("button",{name:"Cut wires",exact:true}).click();
      check(await item("b").getAttribute("aria-disabled")==="true" && (await text("hint")).includes("disabled"),"borrowed graph protection");
      await page.getByRole("button",{name:"Inspect",exact:true}).click();
    }
    await click("step");
    check(await item("b").isVisible() && await item("condition").isDisabled(),mode);
    await click("end");
  }
  await item("seed").fill("73");
  await page.getByRole("button",{name:"Restart",exact:true}).click();
  check(await tick()===0 && await text("play")==="Play","restart");
  await click("play");
  await page.waitForFunction(()=>document.querySelector("#tick").textContent!=="0");
  await click("play");
  await click("grow");
  await click("play");
  check(await text("play")==="Play" && !(await item("progress").isVisible()),"cancel");
  await click("sideways");
  await item("condition").selectOption("lateral");
  await click("fork");
  check((await text("against")).includes("Connect the donors"),"opposite wiring");
  await click("step");
  await click("end");
  await click("notes");
  check(await item("guide").isVisible(),"guide");
  await page.keyboard.press("Escape");
  check(!await item("error").isVisible(),"no browser error");
  check(!errors.length,errors.join(" | "));
  return {family, status:"passed"};
}
