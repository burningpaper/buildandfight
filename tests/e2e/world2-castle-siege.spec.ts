/** Castle Siege, and the battering ram you win there: opened, driven into, and the ram fitted on the nose. */
import { expect, test } from '@playwright/test';
import { isBuilt } from '../../shared/level/registry.ts';
import { closeDevices, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished every level built so far on the way here. */
async function openTheCastle(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  const road = ['green-hills', 'dusty-dunes', 'frozen-peak', 'cloud-islands', 'moon-base', 'clankosaurus', 'dino-volcano', 'sugar-rush', 'spooky-manor', 'lost-temple', 'pirate-cove', 'crystal-caverns', 'robot-factory', 'funfair-frenzy', 'pixel-planet'] as const;
  for (const level of road.filter(isBuilt)) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

async function openRamChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'ram-chest' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('ram'));
  player.leave();
}

test('Castle Siege opens and can be driven, and the battering ram in its chest fits on the nose', async ({ browser, baseURL }) => {
  await openTheCastle(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Castle Siege');
  await expect(page.getByRole('status', { name: 'Level 20, Castle Siege. Cross the drawbridge, duck the fireballs. Chest prize: Battering ram.' })).toBeVisible();

  await openRamChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The battering ram!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('button', { name: /^Battering ram, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Fit the battering ram/ }).click();
  await expect(page.locator('.part--ram')).not.toHaveCount(0);

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Castle Siege');
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});
