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

test('a dish of forms of matter says who lives on whose leavings, and what a picked cell takes up and lets out', async ({ page }) => {
  test.setTimeout(240_000);
  const shots = process.env.BL_SOFTROAM_SHOTS;
  const errors = errorsOf(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/softroam/#start=inner&from=forms-first');
  await expect(page.locator('#from')).toHaveValue('forms-first');
  await expect(page.locator('#from-says')).toContainText('no jobs here');
  await expect(page.locator('#forms-h')).toBeVisible();
  await expect(page.locator('#inner-h')).toBeHidden();
  await expect(page.locator('#dial-day input').first()).toBeDisabled();
  await expect(page.locator('#dial-day input').first()).toHaveValue('100');
  await page.locator('#pace').selectOption('400');
  await expect(page.locator('#chains-says')).toContainText('named once it has held');
  // One count of 1,000 steps, then the cells are named by what they took up and let out.
  await expect(page.locator('#chains-ways')).toContainText(/\d+ light to sap/, { timeout: 120_000 });
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  await expect(page.locator('#r-mixed')).toBeHidden();
  const wide = (await page.locator('#view').boundingBox())!.width;
  await page.locator('#play').click();
  for (let i = 0; i < 30 && !(await page.locator('#cell-body').isVisible()); i++) { await page.locator('#view').click({ position: { x: wide * (0.1 + 0.027 * i), y: wide * (0.3 + 0.013 * i) } }); await page.waitForTimeout(250); }
  await expect(page.locator('#cell-steps')).toContainText(/on (light|nectar|sap|flesh|pulp|dust) to/);
  await expect(page.locator('#cell-split')).toBeHidden();
  await page.locator('#play').click();
  if (process.env.BL_SOFTROAM_LONG) await expect.poll(() => stepOf(page), { timeout: 200_000 }).toBeGreaterThan(Number(process.env.BL_SOFTROAM_LONG));
  if (shots) await page.screenshot({ path: `${shots}/softroam-forms.png`, fullPage: true });

  // The grown dishes of this kind go on from step 360,000, and the strip shows what came before.
  await page.locator('#pace').selectOption('60');
  await page.locator('#from').selectOption('brook');
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeGreaterThan(360_020);
  await expect(page.locator('#chains-list button')).toHaveCount(3);
  await expect(page.locator('#chains-list')).toContainText('joined to it, flesh to pulp');
  await expect(page.locator('#chains-list')).toContainText('first held at step 169,000');
  await expect(page.locator('#chains-list button').first()).toBeDisabled(); // nobody is known to be in a chain before the first count here
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  if (shots) await page.screenshot({ path: `${shots}/softroam-brook.png`, fullPage: true });
  await expect(page.locator('#chains-list button').last()).toBeEnabled({ timeout: 90_000 }); // the first count here, at step 361,000
  await page.locator('#chains-list button').last().click();
  await expect(page.locator('#cell-from')).toContainText('It is the last of a chain');
  await page.locator('#from').selectOption('choke');
  await expect(page.locator('#from-says')).toContainText('light catchers live inside cells');
  // Brook has about forty cells inside others and choke hundreds: only that tells that the second dish is up.
  await expect.poll(async () => Number(/hold others, ([\d,]+) in all/.exec((await page.locator('#r-inner').textContent()) ?? '')?.[1].replace(/,/g, '') ?? 0), { timeout: 60_000 }).toBeGreaterThan(400);
  await expect(page.locator('#chains-list button')).toHaveCount(2);
  await expect(page.locator('#chains-list')).toContainText('first held at step 52,000, stopped at 161,000');
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeGreaterThan(360_020);
  await expect(page.locator('#r-res')).toHaveText('balanced (0 missing)');
  if (shots) await page.screenshot({ path: `${shots}/softroam-choke.png`, fullPage: true });

  // Back to a dish of named jobs: nothing of the forms stays.
  await page.locator('#from').selectOption('first');
  await expect.poll(() => stepOf(page), { timeout: 60_000 }).toBeLessThan(360_000);
  await expect(page.locator('#forms-h')).toBeHidden();
  await expect(page.locator('#chains')).toBeHidden();
  await expect(page.locator('#inner-h')).toBeVisible();
  expect(errors).toEqual([]);
});
