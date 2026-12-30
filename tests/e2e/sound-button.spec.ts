import { expect, test, type Page } from '@playwright/test';
import { choosePlayer } from './devices.ts';
import { pickLevel } from './map.ts';

const SCREENS = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;

/** On every screen size: it's on the screen, and doesn't touch any other button or box. */
async function hasRoom(page: Page, screen: string): Promise<void> {
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(600); // screens slide in, and the map redraws
    const touching = await page.evaluate(() => {
      const sound = document.querySelector('.sound-button')!;
      const s = sound.getBoundingClientRect();
      if (s.left < 0 || s.top < 0 || s.right > innerWidth || s.bottom > innerHeight) return ['the edge of the screen'];
      const squashed = [...document.querySelectorAll<HTMLElement>('.back-button')].filter((back) => back.offsetWidth < 44);
      if (squashed.length) return ['a squashed back button'];
      return [...document.querySelectorAll<HTMLElement>('button, input, h1, .garage__owner')]
        .filter((other) => other !== sound && other.checkVisibility())
        .filter((other) => {
          const o = other.getBoundingClientRect();
          return o.width > 1 && o.left < s.right && o.right > s.left && o.top < s.bottom && o.bottom > s.top;
        })
        .map((other) => other.getAttribute('aria-label') ?? other.textContent);
    });
    expect(touching, `${screen}, ${width} by ${height}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1194, height: 834 });
}

test('the sound button is on every screen, in nobody\'s way, and turns off the whole game', async ({ page }) => {
  const on = page.getByRole('button', { name: 'Turn the sound off' });
  const off = page.getByRole('button', { name: 'Turn the sound on' });
  await page.goto('/');
  await choosePlayer(page, 'Player 1');
  await expect(on).toBeVisible();
  await hasRoom(page, 'start');

  await page.getByRole('button', { name: 'Play together' }).click();
  await expect(on).toBeVisible();
  await hasRoom(page, 'together');
  await page.getByRole('button', { name: 'Back to start' }).click();

  await page.getByRole('button', { name: 'Play alone' }).click();
  await on.click();
  await expect(off).toBeVisible();
  await hasRoom(page, 'garage');

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await expect(off).toBeVisible();
  await hasRoom(page, 'map');

  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect(off).toBeVisible();

  await page.reload();
  await expect(off).toBeVisible();
  await off.click();
  await expect(on).toBeVisible();
});
