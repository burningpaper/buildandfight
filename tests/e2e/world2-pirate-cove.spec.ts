/** Pirate Cove, and the boat hull you win there: opened, driven into, and the hull fitted under the car. */
import { expect, test } from '@playwright/test';
import { isBuilt } from '../../shared/level/registry.ts';
import { closeDevices, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished every level built so far on the way here. */
async function openTheCove(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  const road = ['green-hills', 'dusty-dunes', 'frozen-peak', 'cloud-islands', 'moon-base', 'clankosaurus', 'dino-volcano', 'sugar-rush', 'spooky-manor', 'lost-temple'] as const;
  for (const level of road.filter(isBuilt)) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

async function openHullChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'hull-chest' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('hull'));
  player.leave();
}

test('Pirate Cove opens and can be driven, and the boat hull in its chest fits under the car', async ({ browser, baseURL }) => {
  await openTheCove(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Pirate Cove');
  await expect(page.getByRole('status', { name: 'Level 15, Pirate Cove. The deck tilts with every wave. Chest prize: Boat hull.' })).toBeVisible();

  await openHullChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The boat hull!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('button', { name: /^Boat hull, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Fit the boat hull/ }).click();
  await expect(page.locator('.part--hull')).not.toHaveCount(0);

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Pirate Cove');
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});
