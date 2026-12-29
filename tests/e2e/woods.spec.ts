/** Whispering Woods, and the saw blade you win there: found, fitted, and seen by the other player. */
import { expect, test } from '@playwright/test';
import { closeDevices, meet, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished Green Hills, which opens the Woods. */
async function openTheWoods(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'finishLevel', level: 'green-hills' });
  await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes('green-hills'));
  player.leave();
}

/** Player 1 opens the chest by the treehouse. Driving there would take a test several minutes. */
async function openTreehouseChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'treehouse' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('saw'));
  player.leave();
}

// These run in order: the saw stays found once its chest is open.
test('Green Hills opens the Woods, and the saw in its chest fits on the nose', async ({ browser, baseURL }, info) => {
  await openTheWoods(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('button', { name: 'Saw blade, not found yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Whispering Woods');
  await expect(page.getByRole('status', { name: /^Level 2, Whispering Woods\. .*Chest prize: Saw blade\.$/ })).toBeVisible();

  await openTreehouseChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The saw blade!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('button', { name: /^Saw blade, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Fit the saw blade to the nose' }).click();
  await expect(page.locator('.part--saw[data-mount="nose"]')).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('saw-fitted.png') });
  expect(errors).toEqual([]);
});

test('the other player sees the saw, in the garage and in the Woods', async ({ browser }, info) => {
  const { one, two } = await meet(browser);
  const errors: string[] = [];
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  await expect(two.locator('.partner-strip .part--saw')).toHaveCount(1);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one, 'Whispering Woods');
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await one.keyboard.down('ArrowRight');
  await one.waitForTimeout(1500);
  await two.screenshot({ path: info.outputPath('seen-by-player-2.png') });
  await one.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});
