/** Deep Sea, and the propeller you win there: found, fitted, and Float held under water. */
import { expect, test } from '@playwright/test';
import { closeDevices, meet, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished everything on the way to Deep Sea. */
async function openTheSea(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  for (const level of ['green-hills', 'dusty-dunes', 'frozen-peak'] as const) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  // The Train Yard comes just before it on the map, once it's built. Until then this is ignored.
  player.say({ t: 'finishLevel', level: 'train-yard' });
  player.say({ t: 'openChest', chestId: 'sunken-ship' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('propeller'));
  player.leave();
}

// These run in order: the propeller stays fitted once it is saved.
test('a propeller fits on the cabin roof, and Float swims up in Deep Sea', async ({ browser, baseURL }, info) => {
  await openTheSea(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: /^Propeller/ }).click();
  await page.getByRole('button', { name: /^Fit the propeller to the cabin roof/ }).click();
  await expect(page.locator('.part--propeller')).not.toHaveCount(0);
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Deep Sea');
  await expect(page.getByRole('status', { name: /^Level 6, Deep Sea\. .*Chest prize: Propeller/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Float' })).toBeVisible();
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath('swimming.png') });
  await page.keyboard.up('KeyE');
  expect(errors).toEqual([]);
});

test('the other player sees it swimming up', async ({ browser }, info) => {
  const { one, two } = await meet(browser);
  const errors: string[] = [];
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  await expect(two.locator('.partner-strip .part--propeller')).not.toHaveCount(0);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one, 'Deep Sea');
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await one.keyboard.down('KeyE');
  await one.waitForTimeout(1500);
  await two.screenshot({ path: info.outputPath('seen-by-player-2.png') });
  await one.keyboard.up('KeyE');
  expect(errors).toEqual([]);
});
