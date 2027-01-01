import { expect, type Page } from '@playwright/test';
import { LEVELS, type World } from '../../shared/level/levels.ts';

/** On the level map, whichever world it opened on: the newest level's, or the one just left. */
export const onTheMap = (page: Page) => expect(page.locator('.map__title')).toBeVisible();

/** On the level map: goes to this world's, if it's not the one on screen. */
export async function showWorld(page: Page, world: World): Promise<void> {
  await onTheMap(page);
  if ((await page.locator('.map').getAttribute('data-world')) !== String(world)) await page.locator('.map__world').click();
  await expect(page.locator(`.map[data-world="${world}"]`)).toBeVisible();
}

/** On the level map: tap a level's stop (Green Hills unless told otherwise). */
export async function pickLevel(page: Page, name = 'Green Hills'): Promise<void> {
  await showWorld(page, LEVELS.find((level) => level.name === name)!.world);
  await page.getByRole('button', { name: new RegExp(`^(Level \\d+|Boss fight), ${name}\\.`) }).click();
}
