/** Train Yard, and the magnet you win there: found, fitted, and seen by the other player. */
import { expect, test } from '@playwright/test';
import { closeDevices, meet, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished Frozen Peak, which opens the Train Yard. */
async function openTheYard(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  // In order: nobody can finish a level that isn't open to them yet.
  for (const level of ['green-hills', 'dusty-dunes', 'frozen-peak'] as const) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

/** Player 1 opens the chest on the high bridge. Driving there would take a test several minutes. */
async function openGoodsWagon(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'goods-wagon' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('magnet'));
  player.leave();
}

// These run in order: the magnet stays found once its chest is open.
test('Frozen Peak opens the Train Yard, and the magnet in its chest fits on the nose', async ({ browser, baseURL }, info) => {
  await openTheYard(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('button', { name: 'Magnet, not found yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Train Yard');
  await expect(page.getByRole('status', { name: /^Level 5, Train Yard\. .*Chest prize: Magnet\.$/ })).toBeVisible();

  await openGoodsWagon(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The magnet!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('button', { name: /^Magnet, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Fit the magnet to the nose/ }).click();
  await expect(page.locator('.part--magnet')).not.toHaveCount(0);
  await page.screenshot({ path: info.outputPath('magnet-fitted.png') });
  expect(errors).toEqual([]);
});

test('the other player sees the magnet, in the garage and in the Train Yard', async ({ browser }, info) => {
  const { one, two } = await meet(browser);
  const errors: string[] = [];
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  await expect(two.locator('.partner-strip .part--magnet')).not.toHaveCount(0);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one, 'Train Yard');
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await one.keyboard.down('ArrowRight');
  await one.waitForTimeout(1500);
  await two.screenshot({ path: info.outputPath('seen-by-player-2.png') });
  await one.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});
