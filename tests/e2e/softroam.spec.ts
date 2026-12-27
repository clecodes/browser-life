// The public Soft Roam page (/softroam/): it grows on its own, its choices say what they do, the day and night switch
// holds under the site's key, it starts paused for a visitor who asks for less motion, and it fits a phone.
// BL_SOFTROAM_SHOTS=<dir> writes screenshots there.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const stepOf = async (page: Page): Promise<number> => Number(((await page.locator('#r-step').textContent()) ?? '').replace(/,/g, '')) || 0;
const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

test('grows, says what each choice does, switches colours, and fits a phone', async ({ page }) => {
  test.setTimeout(120_000);
  const shots = process.env.BL_SOFTROAM_SHOTS;
  const errors = errorsOf(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam/');
  await expect(page).toHaveTitle('Soft Roam · Cadence Garden');
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  // Since 29 Nov 2026 the shared trail leads back to the chapter (site-chrome.ts).
  await expect(page.locator('nav.trail a[href="/story/#chapter-9"]')).toBeVisible();

  // It grows on its own, and Play reads Pause in green while it does.
  await expect.poll(() => stepOf(page), { timeout: 30_000 }).toBeGreaterThan(30);
  await expect(page.locator('#play')).toHaveText('Pause');
  await expect(page.locator('#play')).toHaveClass(/\bgrowing\b/);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  await expect(page.locator('#start-says')).toContainText('21 to 25 cells');
  if (shots) await page.screenshot({ path: `${shots}/softroam-day.png`, fullPage: true });

  // Pause holds the count; One step moves it by one.
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText('Play');
  await expect(page.locator('#play')).not.toHaveClass(/\bgrowing\b/);
  await page.waitForTimeout(400);
  const paused = await stepOf(page);
  await page.waitForTimeout(600);
  expect(await stepOf(page)).toBe(paused);
  await page.locator('#step').click();
  await expect.poll(() => stepOf(page)).toBe(paused + 1);

  // The skip link is navigation: it does not start the world again.
  const before = await stepOf(page);
  await page.locator('a.skip').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  await page.waitForTimeout(500);
  expect(await stepOf(page)).toBeGreaterThanOrEqual(before);

  // A start that sets every cell alike says so under Kinds of cell too.
  await page.locator('#start').selectOption('grown-lines');
  await expect(page.locator('#kinds')).toHaveValue('0');
  await expect(page.locator('#kinds-says')).toContainText('Every cell is alike');

  // A choice says what it does, starts a new world, and the link names it.
  await page.locator('#start').selectOption('deep');
  await expect(page.locator('#start-says')).toContainText('three levels');
  await expect(page).toHaveURL(/start=deep/);
  // Picking the three-level start opens in the 3D tilted tank view with camera controls visible.
  await expect(page.locator('#paint')).toHaveValue('tank');
  await expect(page.locator('#view-3d')).toBeVisible();
  await expect(page.locator('#view')).toBeHidden();
  await expect(page.locator('#tank-controls')).toBeVisible();
  await page.locator('#play').click();
  await expect.poll(() => page.locator('#r-levels').textContent(), { timeout: 30_000 }).toContain('on the floor');

  // Pause before comparing camera angles so any pixel diff is purely camera movement, not sim drift.
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText('Play');
  await page.waitForTimeout(250);
  const shotTilted = await page.locator('#view-3d').screenshot();
  await page.locator('#tank-controls button[data-preset="side"]').click();
  const shotSide = await page.locator('#view-3d').screenshot();
  expect(Buffer.compare(shotTilted, shotSide)).not.toBe(0);

  // Dragging the 3D viewport orbits the camera while paused.
  const box = (await page.locator('#view-3d').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.42, { steps: 5 });
  await page.mouse.up();
  const shotDragged = await page.locator('#view-3d').screenshot();
  expect(Buffer.compare(shotSide, shotDragged)).not.toBe(0);

  await page.locator('#tank-proj').click();
  await expect(page.locator('#tank-proj')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#tank-controls button[data-preset="iso"]').click();
  await expect(page.locator('#tank-controls button[data-preset="iso"]')).toHaveAttribute('aria-pressed', 'true');

  // Phone width in 3D tank mode: controls and viewport fit with no horizontal overflow.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.locator('#paint').selectOption('top');
  await expect(page.locator('#view')).toBeVisible();
  await expect(page.locator('#view-3d')).toBeHidden();
  await expect(page.locator('#tank-controls')).toBeHidden();
  await expect(page.locator('#paint-says')).toContainText('straight above');

  // The dials are folded away until asked for.
  await expect(page.locator('#dials')).toBeHidden();
  await page.locator('details.dials summary').click();
  await expect(page.locator('#dial-pulse')).toBeVisible();

  // Night colours, kept for the next visit under the site's own key.
  await page.getByRole('button', { name: 'Switch to night colours' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('browser-life-theme'))).toBe('dark');
  if (shots) await page.screenshot({ path: `${shots}/softroam-night.png`, fullPage: true });

  // Phone width: nothing wider than the screen.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  if (shots) await page.screenshot({ path: `${shots}/softroam-phone-night.png`, fullPage: true });
  await page.getByRole('button', { name: 'Switch to day colours' }).click();
  if (shots) {
    await page.screenshot({ path: `${shots}/softroam-phone-day.png`, fullPage: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${shots}/softroam-phone-top.png` });
    await page.locator('.stage').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}/softroam-phone-stage.png` });
  }
  expect(errors).toEqual([]);
});

test('waits for Play when the visitor asks for less motion', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = errorsOf(page);
  await page.goto('/softroam/');
  await expect(page.locator('#play')).toHaveText('Play');
  await page.waitForTimeout(1500);
  expect(await stepOf(page)).toBe(0);
  await page.locator('#play').click();
  await expect.poll(() => stepOf(page), { timeout: 30_000 }).toBeGreaterThan(5);
  expect(errors).toEqual([]);
  await context.close();
});

test('cells inside cells opens on a grown dish, goes on from it, and can begin with the first cells', async ({ page }) => {
  test.setTimeout(180_000);
  const shots = process.env.BL_SOFTROAM_SHOTS;
  const errors = errorsOf(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam/#start=inner');
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeGreaterThan(360_050);
  await expect(page.locator('#from')).toHaveValue('copy');
  await expect(page.locator('#from-says')).toContainText('inherited cells of both kinds inside');
  await expect(page.locator('#r-inner')).toContainText(/^\d{2,} of/);
  await expect.poll(async () => Number((await page.locator('#r-inner').textContent())?.match(/(\d+) hold two such lines/)?.[1])).toBeGreaterThan(20);
  await expect.poll(async () => Number((await page.locator('#r-mixed').textContent())?.split(' ')[0])).toBeGreaterThan(0);
  await expect(page.locator('#dial-planMut input').first()).toBeDisabled();
  await expect(page.locator('#dial-planMut input').first()).toHaveValue('0.2');
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  if (shots) await page.screenshot({ path: `${shots}/softroam-copy.png`, fullPage: true });

  await page.locator('#from').selectOption('mixed');
  await expect(page).toHaveURL(/from=mixed/);
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeLessThan(300_000);
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeGreaterThan(240_050);
  await expect(page.locator('#from-says')).toContainText('divide the work');
  await expect.poll(async () => Number((await page.locator('#r-mixed').textContent())?.split(' ')[0])).toBeGreaterThan(50);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  if (shots) await page.screenshot({ path: `${shots}/softroam-mixed.png`, fullPage: true });

  await page.locator('#from').selectOption('bodies');
  await expect(page).toHaveURL(/from=bodies/);
  await expect(page.locator('#r-inner')).toContainText(/^\d{3,} of/);
  await expect(page.locator('#from-says')).toContainText('Chains of joined cells');
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  await expect.poll(async () => Number((await page.locator('#r-largest').textContent())?.split(' ')[0])).toBeGreaterThan(5);
  if (shots) await page.screenshot({ path: `${shots}/softroam-bodies.png`, fullPage: true });

  await page.locator('#from').selectOption('grown');
  await expect(page).toHaveURL(/from=grown/);
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeLessThan(200_000);
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeGreaterThan(120_050);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  await expect(page.locator('#r-inner')).toContainText('hold two such lines');
  await page.locator('#cell-rich').click();
  await expect(page.locator('#cell-body')).toBeVisible();
  await expect(page.locator('#cell-line-says')).toContainText('one of the first cells');
  if (shots) await page.screenshot({ path: `${shots}/softroam-inner.png`, fullPage: true });

  await page.locator('#from').selectOption('first');
  await expect(page.locator('#from-says')).toContainText('step 0');
  await expect(page).toHaveURL(/from=first/);
  await expect.poll(() => stepOf(page), { timeout: 30_000 }).toBeLessThan(2_000);
  expect(errors).toEqual([]);
});

test('a dish where the way of moving is inherited opens grown, with its trails, and can begin with the first cells', async ({ page }) => {
  test.setTimeout(120_000);
  const shots = process.env.BL_SOFTROAM_SHOTS;
  const errors = errorsOf(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam/#start=inner&from=moves&seed=2');
  await expect(page.locator('#from')).toHaveValue('moves');
  await expect(page.locator('#from-says')).toContainText('inherits a small network');
  await expect.poll(async () => { const s = await stepOf(page); return s > 200_050 && s < 300_000; }, { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#r-inner')).toContainText(/^\d+ of [\d,]{3,} cells/);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  if (shots) await page.screenshot({ path: `${shots}/softroam-moves.png`, fullPage: true });

  // Stage 2 (joined cells also signal each other) has its own grown dish, kept at step 120,000.
  await page.locator('#from').selectOption('moves2');
  await expect(page).toHaveURL(/from=moves2/);
  await expect(page.locator('#from-says')).toContainText('pass two signals along their bonds');
  await expect.poll(async () => { const s = await stepOf(page); return s > 120_050 && s < 200_000; }, { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');

  await page.locator('#from').selectOption('moves-first');
  await expect(page).toHaveURL(/from=moves-first/);
  await expect.poll(() => stepOf(page), { timeout: 30_000 }).toBeLessThan(5_000);
  await expect.poll(() => stepOf(page), { timeout: 30_000 }).toBeGreaterThan(50);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  expect(errors).toEqual([]);
});

test('the dish where copy errors come twice as often opens grown from its own link', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  // A dial of the moves world (movesMut 0.2), seed 4 kept at step 120,000: a fresh page, so no earlier dish's frame can stand in for it.
  await page.goto('/softroam/#start=inner&from=moves3&seed=4');
  await expect(page.locator('#from')).toHaveValue('moves3');
  await expect(page.locator('#from-says')).toContainText('twice as often');
  await expect.poll(async () => { const s = await stepOf(page); return s > 120_050 && s < 200_000; }, { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#r-inner')).toContainText(/^\d+ of [\d,]{3,} cells/);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  expect(errors).toEqual([]);
});

test('the dish where a network has two inner numbers opens grown from its own link', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  // movesMind on top of the dial, seed 1 kept at step 120,000; a fresh page for the same reason as above.
  await page.goto('/softroam/#start=inner&from=moves4&seed=1');
  await expect(page.locator('#from')).toHaveValue('moves4');
  await expect(page.locator('#from-says')).toContainText('two inner numbers');
  await expect.poll(async () => { const s = await stepOf(page); return s > 120_050 && s < 200_000; }, { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#r-inner')).toContainText(/^\d+ of [\d,]{3,} cells/);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  expect(errors).toEqual([]);
});

test('the dish where a cell senses the light and food where it is opens grown from its own link', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  // movesHere on top of the dial, seed 4 kept at step 120,000.
  await page.goto('/softroam/#start=inner&from=moves5&seed=4');
  await expect(page.locator('#from')).toHaveValue('moves5');
  await expect(page.locator('#from-says')).toContainText('where it is');
  await expect.poll(async () => { const s = await stepOf(page); return s > 120_050 && s < 200_000; }, { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#r-inner')).toContainText(/^\d+ of [\d,]{3,} cells/);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  expect(errors).toEqual([]);
});

test('the dial dish where a new way passed a swap test opens at step 150,000 from its own link', async ({ browser }) => {
  test.setTimeout(120_000);
  // The dial run's seed 2 kept at step 150,000, where its second arrival holds. Less motion, so the dish waits at its first step and that step can be read exactly; a fresh page, so no earlier dish stands in for it.
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = errorsOf(page);
  await page.goto('/softroam/#start=inner&from=moves6&seed=2');
  await expect(page.locator('#from')).toHaveValue('moves6');
  await expect(page.locator('#from-says')).toContainText('has just reached a tenth');
  await expect(page.locator('#play')).toHaveText('Play');
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBe(150_000);
  await page.locator('#step').click();
  await expect.poll(() => stepOf(page)).toBe(150_000 + 1);
  await expect(page.locator('#r-inner')).toContainText(/^\d+ of [\d,]{3,} cells/);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  expect(errors).toEqual([]);
  await context.close();
});

test('the dish with two inner numbers where a new way passed a swap test opens at step 200,000 from its own link', async ({ browser }) => {
  test.setTimeout(120_000);
  // Mechanism 3's seed 3 kept at step 200,000, where its second arrival holds. Less motion, so the dish waits at its first step and that step can be read exactly; a fresh page, so no earlier dish stands in for it.
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = errorsOf(page);
  await page.goto('/softroam/#start=inner&from=moves7&seed=3');
  await expect(page.locator('#from')).toHaveValue('moves7');
  await expect(page.locator('#from-says')).toContainText('has just reached a tenth');
  await expect(page.locator('#play')).toHaveText('Play');
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBe(200_000);
  await page.locator('#step').click();
  await expect.poll(() => stepOf(page)).toBe(200_000 + 1);
  await expect(page.locator('#r-inner')).toContainText(/^\d+ of [\d,]{3,} cells/);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  expect(errors).toEqual([]);
  await context.close();
});
