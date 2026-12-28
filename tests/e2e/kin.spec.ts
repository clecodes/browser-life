// The public Kin tank (/kin/): it runs on its own without WebGPU, skips a day, starts the chosen tank, has a way back to
// the site, waits for Play for a visitor who asks for less motion, and its controls fit a phone.
import { expect, test } from '@playwright/test';

test('runs, skips a day, changes the rules, and fits a phone', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/kin/');
  await expect(page).toHaveTitle(/^Kin.*Cadence Garden$/);
  await expect(page.locator('#tank')).toHaveText('Tank 1001');
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Pause');
  await page.locator('#skip1').click();
  await expect(page.locator('#day')).toContainText('Day 2', { timeout: 60_000 });

  // A first visit opens the field notes by itself; the button closes and reopens them.
  await expect(page.locator('#notes a[href="/story/#chapter-11"]')).toBeVisible();
  await page.locator('#guide').click();
  await expect(page.locator('#notes')).toBeHidden();
  await page.locator('#guide').click();
  await page.locator('#rules button[data-id="still"]').click();
  await expect(page.locator('#day')).toContainText('Day 1');
  await expect(page).toHaveURL(/rule=still/);

  // Hidden controls can be brought back without a keyboard, and a body followed without a pointer.
  await page.locator('#immersive').click();
  await expect(page.locator('#play')).toBeHidden();
  await page.locator('#show').click();
  await expect(page.locator('#play')).toBeVisible();
  await page.locator('#glass').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#who')).toContainText('One body');

  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 700 });
    for (const id of ['#play', '#immersive', '#guide', '.home']) {
      const box = (await page.locator(id).boundingBox())!;
      expect(box.x, `${id} at ${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${id} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  expect(errors).toEqual([]);
  await page.locator('.home').click();
  await expect(page).toHaveURL(/\/$/);
});

test('waits for Play when the visitor asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/kin/');
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Play');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Pause');
});

test('opens the field notes on a first wide visit only, and on a phone they wait, clear of the day line', async ({ page }) => {
  // On a phone the open notes would cover the tank, so they wait for their button, and the first showing is not used up.
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/kin/');
  await expect(page.locator('#play')).toBeVisible();
  await expect(page.locator('#notes')).toBeHidden();
  await page.locator('#guide').click();
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const notes = (await page.locator('#notes').boundingBox())!;
    for (const id of ['#day', '#tank']) {
      const box = (await page.locator(id).boundingBox())!;
      expect(box.y + box.height, `${id} at ${width}`).toBeLessThanOrEqual(notes.y);
    }
  }
  // Nor does a visit with the controls hidden use it up.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/kin/?quiet');
  await expect(page.locator('#notes')).toBeHidden();
  await page.goto('/kin/');
  await expect(page.locator('#notes')).toBeVisible();
  await expect(page.locator('#guide')).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(page.locator('#play')).toBeVisible();
  await expect(page.locator('#notes')).toBeHidden();
});
