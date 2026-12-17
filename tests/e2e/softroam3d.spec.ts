// Soft Roam 3D public page (/softroam3d/): defaults to WebGPU compute (`GPU (WebGPU compute)`)
// with automatic CPU worker fallback if compute is unavailable, keeps matter residual at 0, checks
// GPU state against the CPU kernel in a worker, switches cleanly to CPU (worker), and supports
// Pause, One step, Start again, `?sim=cpu`, and reduced motion.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const numOf = async (page: Page, selector: string): Promise<number> => {
  const raw = ((await page.locator(selector).textContent()) ?? '').trim().replace(/,/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return Number.NaN;
  const n = Number(raw);
  return Number.isFinite(n) ? n : Number.NaN;
};

const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
};

const hasWebGpuAdapter = (page: Page): Promise<boolean> =>
  page.evaluate(async () => !!(navigator.gpu && await navigator.gpu.requestAdapter()));

async function expectNoAdapterBanner(page: Page, errors: string[]): Promise<void> {
  await expect(page.locator('#gpu-banner')).toBeVisible();
  await expect(page.locator('#gpu-banner a[href="/softroam/"]')).toBeVisible();
  expect(errors).toEqual([]);
}

test('loads /softroam3d/ on GPU compute (or honest CPU fallback), checks against CPU, switches to CPU, and Start again works on both', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = errorsOf(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam3d/');

  await expect(page).toHaveTitle('Soft Roam 3D · Cadence Garden');
  // Public: indexable, canonical, back to the story's chapter 9, with its result beside it.
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://cadence.garden/softroam3d/');
  await expect(page.locator('.site-header .site-nav')).toHaveCount(1);
  await expect(page.locator('nav.trail a[href="/story/#chapter-9"]')).toHaveCount(1);
  await expect(page.locator('#found-h')).toHaveText('What we found');
  if (!(await hasWebGpuAdapter(page))) {
    await expectNoAdapterBanner(page, errors);
    return;
  }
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
    await expect(page.locator('#verify-cancel')).toBeHidden();
    await page.locator('#verify-cpu').click();
    // Clicking Check against CPU pauses the world and checks GPU digest against CPU worker.
    await expect(page.locator('#play')).toHaveText('Play');
    await expect(page.locator('#verify-status')).toBeVisible();
    await expect(page.locator('#verify-status')).toContainText(/^equal at step \d/, { timeout: 60_000 });
    await expect(page.locator('#verify-cancel')).toBeHidden();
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
  try {
    const page = await context.newPage();
    const errors = errorsOf(page);

    await page.goto('/softroam3d/?sim=cpu');
    if (!(await hasWebGpuAdapter(page))) {
      await expectNoAdapterBanner(page, errors);
      return;
    }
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
  } finally {
    await context.close();
  }
});

test('survives rapid double-clicks on Start again and simulation selector without doubling step rate', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam3d/');
  if (!(await hasWebGpuAdapter(page))) {
    await expectNoAdapterBanner(page, errors);
    return;
  }
  await expect(page.locator('#gpu-banner')).toBeHidden();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(10);
  await expect(page.locator('#pace')).toHaveValue('30');

  // Rapid double-click on Start again (both programmatic same-tick dispatch and real rapid clicks).
  await page.evaluate(() => {
    const btn = document.getElementById('reset') as HTMLButtonElement;
    btn.click();
    btn.click();
  });
  await expect(page.locator('#reset')).toBeEnabled({ timeout: 15_000 });
  await page.locator('#reset').dblclick();
  await expect(page.locator('#reset')).toBeEnabled({ timeout: 15_000 });

  // Wait for steady stepping after reset, then measure effective 1x rate (target 30/s; doubled would be ~60/s).
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 25_000 }).toBeGreaterThan(10);
  const t0 = Date.now();
  const s0 = await numOf(page, '#r-step');
  await page.waitForTimeout(1200);
  const t1 = Date.now();
  const s1 = await numOf(page, '#r-step');
  const rateAfterReset = ((s1 - s0) * 1000) / Math.max(1, t1 - t0);
  console.log(`softroam3d rate after rapid Start again (1x): ${rateAfterReset.toFixed(1)} steps/s`);
  expect(rateAfterReset).toBeGreaterThan(5);
  expect(rateAfterReset).toBeLessThan(45);
  await expect(page.locator('#r-residual')).toHaveText('0');
  await expect(page.locator('#residual-alarm')).toBeHidden();

  // Rapid switches on the simulation selector (cpu -> gpu -> cpu in one tick, then double change on cpu).
  await page.evaluate(() => {
    const sel = document.getElementById('sim-backend') as HTMLSelectElement;
    sel.value = 'cpu';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.value = 'gpu';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.value = 'cpu';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('#sim-backend')).toBeEnabled({ timeout: 25_000 });
  await expect(page.locator('#r-sim')).toHaveText('CPU (worker)');

  // Also rapid double-click Start again on CPU worker.
  await page.locator('#reset').dblclick();
  await expect(page.locator('#reset')).toBeEnabled({ timeout: 15_000 });

  await expect.poll(() => numOf(page, '#r-step'), { timeout: 25_000 }).toBeGreaterThan(10);
  const ct0 = Date.now();
  const cs0 = await numOf(page, '#r-step');
  await page.waitForTimeout(1200);
  const ct1 = Date.now();
  const cs1 = await numOf(page, '#r-step');
  const cpuRate = ((cs1 - cs0) * 1000) / Math.max(1, ct1 - ct0);
  console.log(`softroam3d rate after rapid sim switch + reset (CPU 1x): ${cpuRate.toFixed(1)} steps/s`);
  expect(cpuRate).toBeGreaterThan(5);
  expect(cpuRate).toBeLessThan(45);
  expect(await numOf(page, '#r-cells')).toBeGreaterThan(0);
  await expect(page.locator('#r-residual')).toHaveText('0');
  await expect(page.locator('#residual-alarm')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the default runs feeding grounds on the GPU, matches the CPU, and the select goes back to food anywhere', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  await page.goto('/softroam3d/');
  if (!(await hasWebGpuAdapter(page))) {
    await expectNoAdapterBanner(page, errors);
    return;
  }
  await expect(page.locator('#food')).toHaveValue('grounds');
  await expect(page.locator('#food-note')).toContainText('8 feeding grounds');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(10);
  await page.locator('#pace').selectOption('0');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThanOrEqual(200);
  await expect(page.locator('#r-residual')).toHaveText('0');
  if (((await page.locator('#r-sim').textContent()) ?? '').trim() === 'GPU (WebGPU compute)') {
    await page.locator('#verify-cpu').click();
    await expect(page.locator('#verify-status')).toContainText(/^equal at step \d/, { timeout: 60_000 });
  }
  await expect(page.locator('#food')).toBeEnabled();
  // Slow down first, so the fresh world is still young when it is read.
  await page.locator('#pace').selectOption('15');
  await page.locator('#food').selectOption('everywhere');
  await expect(page.locator('#food-note')).toContainText('can land anywhere');
  await expect.poll(() => new URL(page.url()).searchParams.get('food')).toBe('everywhere');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeLessThan(200);
  await expect(page.locator('#r-residual')).toHaveText('0');
  expect(errors).toEqual([]);
});

test('the hunt stack (?size=hunt) runs on the CPU worker with the GPU choice off, conserves matter, and switches back', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  await page.goto('/softroam3d/?size=hunt&food=drift');
  if (!(await hasWebGpuAdapter(page))) {
    await expectNoAdapterBanner(page, errors);
    return;
  }
  await expect(page.locator('#gpu-banner')).toBeHidden();
  await expect(page.locator('#size')).toHaveValue('hunt');
  await expect(page.locator('#r-sim')).toHaveText('CPU (worker)');
  await expect(page.locator('#sim-fallback')).toBeHidden();
  await expect(page.locator('#sim-backend option[value="gpu"]')).toBeDisabled();
  await expect(page.locator('#kinds')).toBeDisabled();
  await expect(page.locator('#kinds')).toHaveValue('1');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(20);
  await expect(page.locator('#r-residual')).toHaveText('0');

  // Back to the default rule: the GPU choice returns and the world starts again.
  await page.locator('#size').selectOption('both');
  await expect(page.locator('#sim-backend option[value="gpu"]')).toBeEnabled();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(5);
  await expect(page.locator('#r-residual')).toHaveText('0');
  expect(errors).toEqual([]);
});

test('bodies chasing as one piece run on the GPU and match the CPU, and the Membranes look draws without errors', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  await page.goto('/softroam3d/?steer=1');
  if (!(await hasWebGpuAdapter(page))) {
    await expectNoAdapterBanner(page, errors);
    return;
  }
  await expect(page.locator('#steer')).toHaveValue('body');
  await expect(page.locator('#look')).toHaveValue('spheres');
  await page.locator('#look').selectOption('glow');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(10);
  await page.locator('#pace').selectOption('0');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThanOrEqual(200);
  await expect(page.locator('#r-residual')).toHaveText('0');
  if (((await page.locator('#r-sim').textContent()) ?? '').trim() === 'GPU (WebGPU compute)') {
    await page.locator('#verify-cpu').click();
    await expect(page.locator('#verify-status')).toContainText(/^equal at step \d/, { timeout: 60_000 });
  }
  await page.locator('#pace').selectOption('15');
  await page.locator('#steer').selectOption('cell');
  await expect.poll(() => new URL(page.url()).searchParams.get('steer')).toBeNull();
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeLessThan(200);
  await expect(page.locator('#r-residual')).toHaveText('0');
  expect(errors).toEqual([]);
});

test('hunter panel link restores its seed and the 100-step drift schedule', async ({ page }) => {
  // Record what the page asks the CPU worker to run, not only what its controls show.
  await page.addInitScript(() => {
    const sent: unknown[] = [];
    (window as unknown as { __sent: unknown[] }).__sent = sent;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      sent.push(args[0]);
      return (post as (...a: unknown[]) => void).apply(this, args);
    } as typeof post;
  });
  await page.goto('/softroam3d/?size=hunt&food=drift100&seed=23306');
  await expect(page.locator('#seed')).toHaveValue('23306');
  if (!(await hasWebGpuAdapter(page))) return;
  await expect(page.locator('#food')).toHaveValue('drift100');
  await expect(page.locator('#food-note')).toContainText('every 100 steps');
  await expect(page.locator('#size')).toHaveValue('hunt');
  await expect(page.locator('#r-sim')).toHaveText('CPU (worker)');
  await expect.poll(() => numOf(page, '#r-step'), { timeout: 30_000 }).toBeGreaterThan(100);
  await expect(page.locator('#r-residual')).toHaveText('0');
  const starts = await page.evaluate(() => (window as unknown as { __sent: { type?: string }[] }).__sent.filter((m) => m?.type === 'start'));
  expect(starts.at(-1)).toMatchObject({ seed: 23306, size: 'hunt', food: 'drift100' });
  await expect(page.locator('#steer')).toHaveValue('body');
  await expect(page.locator('#steer')).toBeDisabled();
  await page.locator('#seed').fill('0');
  await page.locator('#seed').press('Tab');
  await expect(page).toHaveURL(/seed=0$/);
  await page.reload();
  await expect(page.locator('#seed')).toHaveValue('0');
});
