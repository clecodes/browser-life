// Soft Roam 3D unlinked prototype (/softroam3d/): runs the real Phase A integer physics kernel
// in a Web Worker, renders via WebGPU, keeps matter residual at 0, and supports Pause, One step,
// Start again, seed changes, and reduced motion.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const numOf = async (page: Page, selector: string): Promise<number> =>
  Number(((await page.locator(selector).textContent()) ?? '').replace(/,/g, '')) || 0;

const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
};

test('loads /softroam3d/ with real CPU worker kernel, renders non-blank WebGPU canvas, and controls work', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam3d/');

  await expect(page).toHaveTitle('Soft Roam 3D · Cadence Garden');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('#gpu-banner')).toBeHidden();
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('#view-3d')).toBeVisible();
  await expect(page.locator('#r-sim')).toHaveText('CPU worker');

  // Step count advances on its own, real census populates, and matter residual stays 0.
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(20);
  expect(await numOf(page, '#r-cells')).toBeGreaterThan(0);
  expect(await numOf(page, '#r-bodies')).toBeGreaterThan(0);
  expect(await numOf(page, '#r-largest')).toBeGreaterThan(0);
  await expect(page.locator('#r-residual')).toHaveText('0');
  await expect(page.locator('#residual-alarm')).toBeHidden();
  await expect(page.locator('#play')).toHaveText('Pause');

  // Wait long enough for rolling rate readouts (500ms window) to settle, and log them.
  await page.waitForTimeout(700);
  const measuredRate = await numOf(page, '#r-rate');
  const measuredFps = await numOf(page, '#r-fps');
  console.log(`softroam3d default (1x) measured: steps/s=${measuredRate}, FPS=${measuredFps}`);

  // Pause holds the step count; canvas is not blank and changes when camera angle switches.
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText('Play');
  await page.waitForTimeout(300);
  const pausedStep = await numOf(page, '#r-step');
  await page.waitForTimeout(500);
  expect(await numOf(page, '#r-step')).toBe(pausedStep);
  await expect(page.locator('#r-residual')).toHaveText('0');

  const shotOblique = await page.locator('#view-3d').screenshot();
  expect(shotOblique.byteLength).toBeGreaterThan(4000);
  await page.locator('.tank-presets button[data-preset="side"]').click();
  await page.waitForTimeout(150);
  const shotSide = await page.locator('#view-3d').screenshot();
  expect(Buffer.compare(shotOblique, shotSide)).not.toBe(0);

  // One step advances step by exactly 1 while paused.
  await page.locator('#step').click();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 10_000 }).toBe(pausedStep + 1);
  await expect(page.locator('#r-residual')).toHaveText('0');

  // Start again re-founds the world back to step 0 (stays paused) with cells > 0 and residual 0.
  await page.locator('#reset').click();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 10_000 }).toBe(0);
  expect(await numOf(page, '#r-cells')).toBeGreaterThan(0);
  await expect(page.locator('#r-residual')).toHaveText('0');

  // Resume at max speed briefly to verify max pace works and report achieved steps/s.
  await page.locator('#pace').selectOption('0');
  await page.locator('#play').click();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 20_000 }).toBeGreaterThan(40);
  await page.waitForTimeout(700);
  const maxRate = await numOf(page, '#r-rate');
  const maxFps = await numOf(page, '#r-fps');
  console.log(`softroam3d max speed measured: steps/s=${maxRate}, FPS=${maxFps}`);
  await expect(page.locator('#r-residual')).toHaveText('0');

  expect(errors).toEqual([]);
});

test('starts paused for prefers-reduced-motion and advances when Play is clicked', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = errorsOf(page);

  await page.goto('/softroam3d/');
  await expect(page.locator('#gpu-banner')).toBeHidden();
  await expect(page.locator('#play')).toHaveText('Play');
  await expect.poll(() => numOf(page, '#r-cells'), { timeout: 15_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(800);
  expect(await numOf(page, '#r-step')).toBe(0);
  await expect(page.locator('#r-residual')).toHaveText('0');

  await page.locator('#play').click();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 20_000 }).toBeGreaterThan(5);
  await expect(page.locator('#r-residual')).toHaveText('0');
  expect(errors).toEqual([]);
  await context.close();
});
