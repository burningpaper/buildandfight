import { expect, test } from '@playwright/test';
import { closeDevices, newDevice } from './devices.ts';
import { pickLevel } from './map.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer } from './savedPlayer.ts';

test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await deleteSavedPlayers(baseURL!);
});

test('Crystal Caverns opens, says to ride the mine carts, and can be driven', async ({ browser }) => {
  const player = await savedPlayer({ finishedLevels: ['green-hills', 'dino-volcano', 'pirate-cove'] });
  const page = await newDevice(browser);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await chooseSaved(page, player);
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Crystal Caverns');
  await expect(page.getByRole('status', { name: 'Level 16, Crystal Caverns. Ride the runaway mine carts. Chest prize: Crystal lamp.' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(2500);
  await page.keyboard.up('ArrowRight');
  await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/crystal-caverns.png` });
  expect(errors).toEqual([]);
});
