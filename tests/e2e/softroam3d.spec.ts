// Soft Roam 3D unlinked prototype (/softroam3d/): defaults to WebGPU compute (`GPU (WebGPU compute)`)
// with automatic CPU worker fallback if compute is unavailable, keeps matter residual at 0, checks
// GPU state against the CPU kernel in a worker, switches cleanly to CPU (worker), and supports
// Pause, One step, Start again, `?sim=cpu`, and reduced motion.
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

test('loads /softroam3d/ on GPU compute (or honest CPU fallback), checks against CPU, switches to CPU, and Start again works on both', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = errorsOf(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam3d/');

  await expect(page).toHaveTitle('Soft Roam 3D · Cadence Garden');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('#gpu-banner')).toBeHidden();
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('#view-3d')).toBeVisible();

  // Wait until simulation starts advancing so attach/fallback has completed.
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(10);

  const simLabel = ((await page.locator('#r-sim').textContent()) ?? '').trim();
  const fallbackVisible = await page.locator('#sim-fallback').isVisible();
  const runningGpu = simLabel === 'GPU (WebGPU compute)';
  const runningFallbackCpu = simLabel === 'CPU (worker)' && fallbackVisible;
  expect(
    runningGpu || runningFallbackCpu,
    `expected GPU simulation label or CPU fallback with visible note; got sim=${JSON.stringify(simLabel)}, fallbackVisible=${fallbackVisible}`,
  ).toBe(true);

  expect(await numOf(page, '#r-cells')).toBeGreaterThan(0);
  expect(await numOf(page, '#r-bodies')).toBeGreaterThan(0);
  expect(await numOf(page, '#r-largest')).toBeGreaterThan(0);
  await expect(page.locator('#r-residual')).toHaveText('0');
  await expect(page.locator('#residual-alarm')).toBeHidden();
  await expect(page.locator('#play')).toHaveText('Pause');

  // Wait for 1x rate readout to settle and log it.
  await page.waitForTimeout(700);
  const rate1x = await numOf(page, '#r-rate');
  const fps1x = await numOf(page, '#r-fps');
  console.log(`softroam3d default (${simLabel}, 1x): steps/s=${rate1x}, FPS=${fps1x}`);

  // Run up past ~100 steps at 4x (or max) and verify "Check against CPU" when running on GPU.
  await page.locator('#pace').selectOption('0');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThanOrEqual(100);
  await expect(page.locator('#r-residual')).toHaveText('0');

  if (runningGpu) {
    await expect(page.locator('#verify-cpu')).toBeEnabled();
    await page.locator('#verify-cpu').click();
    // Clicking Check against CPU pauses the world and checks GPU digest against CPU worker.
    await expect(page.locator('#play')).toHaveText('Play');
    await expect(page.locator('#verify-status')).toBeVisible();
    await expect(page.locator('#verify-status')).toContainText(/^equal at step \d/, { timeout: 60_000 });
    const verifyMsg = ((await page.locator('#verify-status').textContent()) ?? '').trim();
    console.log(`softroam3d Check against CPU: ${verifyMsg}`);
  } else {
    // Pause manually if on fallback CPU.
    await page.locator('#play').click();
    await expect(page.locator('#play')).toHaveText('Play');
  }

  // While paused: canvas is non-blank and responds to camera preset switch.
  const pausedStep = await numOf(page, '#r-step');
  await page.waitForTimeout(300);
  expect(await numOf(page, '#r-step')).toBe(pausedStep);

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

  // Start again works on the initial backend (resets to step 0 while paused, cells > 0, residual 0).
  await page.locator('#reset').click();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 10_000 }).toBe(0);
  await expect.poll(() => numOf(page, '#r-cells'), { timeout: 10_000 }).toBeGreaterThan(0);
  await expect(page.locator('#r-residual')).toHaveText('0');

  // Switch to CPU (worker) via the simulation selector, resume, advance, and verify Start again on CPU.
  await page.locator('#sim-backend').selectOption('cpu');
  await expect(page.locator('#r-sim')).toHaveText('CPU (worker)');
  await expect(page.locator('#verify-cpu')).toBeDisabled();
  await page.locator('#pace').selectOption('30');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText('Pause');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 25_000 }).toBeGreaterThan(15);
  expect(await numOf(page, '#r-cells')).toBeGreaterThan(0);
  await expect(page.locator('#r-residual')).toHaveText('0');

  // Pause and Start again on CPU.
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText('Play');
  await page.locator('#reset').click();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 10_000 }).toBe(0);
  await expect.poll(() => numOf(page, '#r-cells'), { timeout: 10_000 }).toBeGreaterThan(0);
  await expect(page.locator('#r-residual')).toHaveText('0');

  expect(errors).toEqual([]);
});

test('supports ?sim=cpu override and starts paused for prefers-reduced-motion', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = errorsOf(page);

  await page.goto('/softroam3d/?sim=cpu');
  await expect(page.locator('#gpu-banner')).toBeHidden();
  await expect(page.locator('#r-sim')).toHaveText('CPU (worker)');
  await expect(page.locator('#sim-fallback')).toBeHidden();
  await expect(page.locator('#play')).toHaveText('Play');
  await expect.poll(() => numOf(page, '#r-cells'), { timeout: 15_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  expect(await numOf(page, '#r-step')).toBe(0);
  await expect(page.locator('#r-residual')).toHaveText('0');

  await page.locator('#play').click();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 20_000 }).toBeGreaterThan(5);
  await expect(page.locator('#r-residual')).toHaveText('0');
  expect(errors).toEqual([]);
  await context.close();
});
