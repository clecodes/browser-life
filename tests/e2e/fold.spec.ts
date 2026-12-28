// The public Fold page (/fold/): it grows on its own with matter exact, Pause holds it, the world picker starts the
// chosen world (Swimmers among them), it waits for Play for a visitor who asks for less motion, and it fits a phone.
// BL_FOLD_SHOTS=<dir> writes screenshots there.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const numberOf = async (page: Page, id: string): Promise<number> => Number(((await page.locator(id).textContent()) ?? '').replace(/,/g, '').split(' ')[0]) || 0;
const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

test('grows with matter exact, pauses, starts the chosen world, and fits a phone', async ({ page }) => {
  test.setTimeout(120_000);
  const shots = process.env.BL_FOLD_SHOTS;
  const errors = errorsOf(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/fold/');
  await expect(page).toHaveTitle('Fold · Cadence Garden');
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  // The story cites it in chapter 8 (owner's call, 27 Dec 2026), so the shared trail leads there (site-chrome.ts).
  await expect(page.locator('nav.trail a[href="/story/#chapter-8"]')).toBeVisible();
  await expect(page.locator('#found-h')).toHaveText('What we found');
  await expect(page.locator('#not-shown-h')).toHaveText('What it did not show');

  // It grows on its own, and matter stays exact.
  await expect.poll(() => numberOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(30);
  await expect(page.locator('#play')).toHaveText('Pause');
  await expect(page.locator('#r-res')).toHaveText('0, exact');
  if (shots) await page.screenshot({ path: `${shots}/fold-day.png`, fullPage: true });

  // Pause holds the count; One step moves it by one.
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText('Play');
  await page.waitForTimeout(400);
  const paused = await numberOf(page, '#r-step');
  await page.waitForTimeout(600);
  expect(await numberOf(page, '#r-step')).toBe(paused);
  await page.locator('#step').click();
  await expect.poll(() => numberOf(page, '#r-step')).toBe(paused + 1);

  // Choosing Swimmers starts a new world of sixteen founders, with the wall bytes shown.
  await page.locator('input[name=world][value=swimmers]').check();
  await expect(page.locator('#live')).toContainText('Swimmers, seed 1');
  await expect.poll(() => numberOf(page, '#r-rings'), { timeout: 15_000 }).toBe(16);
  await expect(page.locator('#bytes')).toBeVisible();
  await expect(page.locator('#r-res')).toHaveText('0, exact');

  // Phone width: no horizontal overflow.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  if (shots) await page.screenshot({ path: `${shots}/fold-phone.png`, fullPage: true });

  expect(errors).toEqual([]);
});

test('waits for Play when the visitor asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/fold/');
  await expect(page.locator('#play')).toHaveText('Play');
  await expect(page.locator('#live')).toContainText('reduced motion');
  await page.waitForTimeout(800);
  expect(await numberOf(page, '#r-step')).toBe(0);
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText('Pause');
  await expect.poll(() => numberOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(0);
});
