/** The release notes at /releases (Stage 107). */
import { expect, test } from '@playwright/test';

test('the release notes open, scroll on any screen, and lead back to the game', async ({ page }) => {
  await page.goto('/releases');
  await expect(page).toHaveURL(/\/releases\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("What's new");
  for (const [width, height] of [[1194, 834], [834, 1194], [956, 340], [440, 850], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/releases-${width}x${height}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `nothing sticks out at ${width}`).toBeLessThanOrEqual(width);
    const last = page.getByRole('article').last().getByRole('listitem').last();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect(last).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole('link', { name: 'Play' }).click();
  await expect(page.getByRole('radio', { name: 'Player 1' })).toBeVisible();
});
