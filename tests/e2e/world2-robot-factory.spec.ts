/** Robot Factory, and the helper bot you win there: opened, driven into, and the bot put on the car. */
import { expect, test } from '@playwright/test';
import { isBuilt } from '../../shared/level/registry.ts';
import { closeDevices, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished every level built so far on the way here. */
async function openTheFactory(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  const road = ['green-hills', 'dusty-dunes', 'frozen-peak', 'cloud-islands', 'moon-base', 'clankosaurus', 'dino-volcano', 'sugar-rush', 'spooky-manor', 'lost-temple', 'pirate-cove', 'crystal-caverns'] as const;
  for (const level of road.filter(isBuilt)) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

async function openHelperChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'helper-chest' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('helper'));
  player.leave();
}

test('Robot Factory opens and can be driven, and the helper bot in its chest goes on the car', async ({ browser, baseURL }) => {
  await openTheFactory(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Robot Factory');
  await expect(page.getByRole('status', { name: 'Level 17, Robot Factory. Conveyor belts and crushing presses. Chest prize: Helper bot.' })).toBeVisible();

  await openHelperChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The helper bot!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('button', { name: /^Helper bot, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Fit the helper bot/ }).first().click();
  await expect(page.locator('.part--helper')).not.toHaveCount(0);

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Robot Factory');
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});
