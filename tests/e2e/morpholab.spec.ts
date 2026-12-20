// The public MorphoLab sketch (/morpholab/): it runs without errors, fits a phone, waits for Play for a visitor who asks
// for less motion, and leaves Space to the page when focus is outside the world.
import { expect, test } from '@playwright/test';

test('runs, and its controls neither clip nor overlap on a phone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/morpholab/');
  await expect(page.locator('#btn-play')).toContainText('Pause');
  const day = await page.locator('#st-day').textContent();
  await expect(page.locator('#st-day')).not.toHaveText(day!, { timeout: 30_000 });
  for (const width of [1280, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 700 });
    for (const id of ['#preset', '#st-comp', '#audit-badge']) {
      const box = (await page.locator(id).boundingBox())!;
      expect(box.x, `${id} at ${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${id} at ${width}`).toBeLessThanOrEqual(width);
    }
    await expect.poll(async () => {
      const bar = (await page.locator('.topbar').boundingBox())!, strip = (await page.locator('#basin-strip').boundingBox())!;
      return strip.y - (bar.y + bar.height);
    }, { message: `basin strip clear of the top bar at ${width}` }).toBeGreaterThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test('waits for Play under reduced motion, and Space works only from inside the world', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/morpholab/');
  const play = page.locator('#btn-play');
  await expect(play).toContainText('Play');
  const day = await page.locator('#st-day').textContent();
  await page.waitForTimeout(1500);
  await expect(page.locator('#st-day')).toHaveText(day!);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Space');
  await expect(play).toContainText('Play');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.locator('#stage').focus();
  await page.keyboard.press('Space');
  await expect(play).toContainText('Pause');
  await expect(page.locator('#st-day')).not.toHaveText(day!, { timeout: 30_000 });
});
