import { expect, test } from '@playwright/test';
import { closeDevices, newDevice } from './devices.ts';
import { pickLevel } from './map.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer } from './savedPlayer.ts';

test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await deleteSavedPlayers(baseURL!);
});

test('The Mothership opens, says to flip gravity, and its first pad takes you up to the ceiling', async ({ browser }) => {
  const player = await savedPlayer({ finishedLevels: ['green-hills', 'dino-volcano', 'castle-siege'] });
  const page = await newDevice(browser);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await chooseSaved(page, player);
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'The Mothership');
  await expect(page.getByRole('status', { name: 'Level 21, The Mothership. Flip gravity and drive on the ceiling. Chest prize: Gravity flipper.' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('A gravity pad! Drive over it.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("You're on the ceiling!", { exact: false })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/mothership.png` });
  expect(errors).toEqual([]);
});
