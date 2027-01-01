import { expect, test, type Page } from '@playwright/test';
import { choosePlayer } from './devices.ts';
import { showWorld } from './map.ts';

const SCREENS = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;

async function toWorld2(page: Page): Promise<void> {
  await page.goto('/');
  await choosePlayer(page, 'Player 1');
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await showWorld(page, 2);
  await expect(page.getByRole('heading', { name: 'World 2' })).toBeVisible();
  await expect(page.locator('.map')).toHaveClass(/is-settled/);
}

test('World 2 has its ten levels on a map of its own, and the way back', async ({ page }) => {
  await toWorld2(page);
  await expect(page.locator('.stop')).toHaveCount(10);
  await expect(page.locator('.stop__number')).toHaveText(Array.from({ length: 10 }, (_, i) => String(12 + i)));
  const ship = page.getByRole('button', { name: /^Level 21, The Mothership\. Flip gravity and drive on the ceiling\. Prize: gravity flipper\./ });
  await expect(ship).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Back to World 1' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await expect(page.locator('.stop')).toHaveCount(13);
});

test('the World 2 map fits every screen, and its stops keep off each other', async ({ page }) => {
  await toWorld2(page);
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    const size = `${width}x${height}`;
    await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/world2-${size}.png` });
    const boxes = await page.locator('.stop__disc, .map__title, .map__buttons button').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    for (const [i, a] of boxes.entries()) {
      expect(a.left >= 0 && a.top >= 0 && a.right <= width && a.bottom <= height, `${size}: number ${i} is on the screen`).toBe(true);
      for (const b of boxes.slice(i + 1)) expect(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${size}: nothing overlaps number ${i}`).toBe(true);
    }
  }
});
