/** Pixel Planet, and the Rewind button you win there: opened, driven into, over the first spring, and the button fitted. */
import { expect, test } from '@playwright/test';
import { isBuilt } from '../../shared/level/registry.ts';
import { closeDevices, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished every level built so far on the way here. */
async function openPixelPlanet(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  const road = ['green-hills', 'dusty-dunes', 'frozen-peak', 'cloud-islands', 'moon-base', 'clankosaurus', 'dino-volcano', 'sugar-rush', 'spooky-manor', 'lost-temple', 'pirate-cove', 'crystal-caverns', 'robot-factory', 'funfair-frenzy'] as const;
  for (const level of road.filter(isBuilt)) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

async function openRewindChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'rewind-chest' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('rewind'));
  player.leave();
}

test('Pixel Planet opens, its first spring throws you into a box of coins, and the Rewind button in its chest can be fitted', async ({ browser, baseURL }) => {
  await openPixelPlanet(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Pixel Planet');
  await expect(page.getByRole('status', { name: 'Level 19, Pixel Planet. You are inside a video game! Chest prize: Rewind button.' })).toBeVisible();

  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('Coins! Hooray!')).toBeVisible({ timeout: 15000 });
  await page.keyboard.up('ArrowRight');

  await openRewindChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The Rewind button!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('button', { name: /^Rewind button, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Fit the rewind button/i }).first().click();
  await expect(page.locator('.part--rewind')).not.toHaveCount(0);

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Pixel Planet');
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});
