import { expect, test } from '@playwright/test';

test('Roam roads maps the plans, walks a road, grows a pair and runs a tank', async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.goto('/roam/roads/');
  const nodes = page.locator('#map .node');
  await expect(nodes).toHaveCount(64);
  for (const node of await nodes.all()) {
    await expect(node).toHaveAccessibleName(/Grown alone: .*(Tested in a living world: this plan|Tested in a living world: a plan with the same working part|Not tested in a living world)/);
  }
  await page.getByRole('button', { name: /Evolution’s road/ }).click();
  await expect(page.locator('#map .node.walked')).toHaveCount(7);
  await expect(page.locator('#road')).toHaveText('6 steps. Viable all the way, grown alone.');

  // A valley node, reached from the keyboard.
  const runaway = page.locator('#map .node.runaway').first();
  await runaway.focus();
  await page.keyboard.press('Enter');
  await expect(runaway).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#alone')).toContainText('never stops');
  await expect(page.locator('#world-label')).toHaveText(/^(Tested in a living world: (this plan|a plan with the same working part)|Not tested in a living world)$/);

  // Make mode 15, then mode 0, then undo 15: the step shown is the removal, not an addition.
  await page.getByRole('button', { name: /Start again/ }).click();
  await page.locator('#steps button').filter({ hasText: /^Mode 15:/ }).click();
  await page.locator('#steps button').filter({ hasText: /^Mode 0:/ }).click();
  await page.locator('#steps button').filter({ hasText: /^Undo mode 15:/ }).click();
  await expect(page.locator('#field')).toContainText('Mode 15');
  await expect(page.locator('#change')).toHaveText('keep left → rest');

  await page.getByRole('button', { name: /A road through the valley/ }).click();
  await expect(page.locator('#effect')).toContainText('Into the valley');
  await expect(page.locator('#before canvas')).toBeVisible();
  await expect(page.locator('#after span')).toContainText('still growing');
  await page.locator('#grow').click();
  await expect(page.locator('#growth')).not.toHaveValue('0', { timeout: 5000 });
  await page.locator('#next').click();
  await expect(page.locator('#where')).toHaveText('Step 2 of 6');
  const address = page.url();
  await page.reload();
  await expect(page.locator('#where')).toHaveText('Step 2 of 6');
  expect(page.url()).toBe(address);
  await page.screenshot({ path: 'runs/roam-roads/e2e-1240.png', fullPage: true });

  await page.locator('#release').click();
  await expect(page.getByText('Not a measurement.')).toBeVisible();
  await expect(page.locator('#share-value')).not.toHaveText('–');
  const first = await page.locator('#share-value').innerText();
  await expect(page.locator('#share-value')).not.toHaveText(first, { timeout: 90_000 });
  await page.locator('#pause').click();
  await expect(page.locator('#pause')).toHaveText('Resume');
  await page.locator('#pause').click();
  await page.locator('#stop').click();
  await expect(page.locator('#tank-phase')).toContainText('Stopped');
  await expect(page.locator('#pause')).toBeDisabled();

  if (await page.locator('.detour').count()) {
    await page.locator('.detour li button').nth(1).click();
    await expect(page.locator('#walk-title')).toBeFocused();
    await expect(page.locator('.detour li button').first()).toHaveAccessibleName(/(Tested|Not tested) in a living world/);
    await expect(page.locator('#road')).toContainText('Longer road 1');
    await expect(page.locator('.detour li button').nth(1)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#field')).toContainText('outside edit');
    await expect(page.locator('#tank-run')).toBeHidden();
  }

  await page.setViewportSize({ width: 375, height: 750 });
  await page.getByRole('button', { name: /A road through the valley/ }).click();
  await expect(page.locator('#peek')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: 'runs/roam-roads/e2e-375.png', fullPage: true });
});
