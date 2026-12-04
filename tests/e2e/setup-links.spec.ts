import { expect, test } from "@playwright/test";

// Setup links (docs/lab-world-selector-2026-12-03.md): the lab's picker opens a world page already set up, by naming
// choices after the hash. Each page reads the link once, before it builds its first world.

test("the picker's setup links open each world set up as named", async ({ page }) => {
  await page.goto("/worlds/");
  const hrefs = await page.locator("#shelf .shelf-setups a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
  expect(hrefs).toContain("/vesicle/#start=wild");
  expect(hrefs).toContain("/dropgenes/#gate=off");

  // The jobs world colours by job, and the page sets that from the world it built, not from the select: the colour
  // mode says the world on screen is the one the link named.
  await page.goto("/vesicle/#start=jobs");
  await expect(page.locator("#start")).toHaveValue("jobs");
  await expect(page.locator("#color")).toHaveValue("job");
  await page.goto("/vesicle/");
  await expect(page.locator("#start")).toHaveValue("garden");
  await expect(page.locator("#color")).not.toHaveValue("job");

  await page.goto("/bodies/#rules=1");
  await expect(page.locator("#rules")).toHaveValue("1");

  await page.goto("/soup/#grid=120x68&mutation=0");
  await expect(page.locator("#grid")).toHaveValue("120x68");
  await expect(page.locator("#mutation")).toHaveValue("0");
  // The canvas takes its shape from the grid the soup was built on: 120 by 68, not the paper's 240 by 135.
  await expect.poll(() => page.locator("#world").evaluate((c) => { const k = c as HTMLCanvasElement; return k.width * 68 === k.height * 120; })).toBe(true);

  await page.goto("/mycelium/#heredity=blocked&trailrule=toll");
  await expect(page.locator("#heredity")).toHaveValue("blocked");
  await expect(page.locator("#trailrule")).toHaveValue("toll");
  await expect(page.locator("#status")).toContainText("trail rule: toll road", { timeout: 30_000 });

  await page.goto("/dropgenes/#gate=off&genes=8");
  await expect(page.locator('input[name="gate"][value="false"]')).toBeChecked();
  await expect(page.locator('input[name="genes"][value="8"]')).toBeChecked();
  await expect(page.locator('input[name="parasite"][value="true"]')).toBeChecked();
  // The page describes the world its worker built.
  await expect(page.locator("#live")).toContainText("8 genes, gate off, parasite on", { timeout: 30_000 });
});

test("a setup link takes only a choice the page offers, and a plain fragment is not a setup", async ({ page }) => {
  await page.goto("/vesicle/#start=nonsense");
  await expect(page.locator("#start")).toHaveValue("garden");
  await page.goto("/bodies/#main");
  await expect(page.locator("#rules")).toHaveValue("2");
  await page.goto("/dropgenes/#genes=3&gate=maybe");
  await expect(page.locator('input[name="genes"][value="2"]')).toBeChecked();
  await expect(page.locator('input[name="gate"][value="true"]')).toBeChecked();
});
