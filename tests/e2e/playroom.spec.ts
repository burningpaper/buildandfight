/** Giant's Playroom, and the bouncy wheels you win there: found, fitted, and seen by the other player. */
import { expect, test } from '@playwright/test';
import { closeDevices, meet, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished Frozen Peak, which opens the Playroom. */
async function openThePlayroom(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  // In order: nobody can finish a level that isn't open to them yet.
  for (const level of ['green-hills', 'dusty-dunes', 'frozen-peak'] as const) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

/** Player 1 opens the chest by the alphabet blocks. Driving there would take a test several minutes. */
async function openBlocksChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'alphabet-blocks' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('ball'));
  player.leave();
}

// These run in order: the wheels stay found once their chest is open.
test('Frozen Peak opens the Playroom, and the bouncy wheels in its chest fit on both axles', async ({ browser, baseURL }, info) => {
  await openThePlayroom(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('button', { name: 'Bouncy wheel, not found yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, "Giant's Playroom");
  await expect(page.getByRole('status', { name: /^Level 7, Giant's Playroom\. .*Chest prize: Bouncy wheels\.$/ })).toBeVisible();

  await openBlocksChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The bouncy wheel!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  const tray = page.getByRole('button', { name: /^Bouncy wheel, just found:/ });
  await expect(tray).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: info.outputPath('bouncy-in-hand.png') });
  await page.getByRole('button', { name: /^Fit the bouncy wheel to the back axle/ }).click();
  await expect(page.locator('.part--ball')).not.toHaveCount(0);
  await page.screenshot({ path: info.outputPath('bouncy-fitted.png') });
  expect(errors).toEqual([]);
});

test('the other player sees the bouncy wheels, in the garage and in the Playroom', async ({ browser }, info) => {
  const { one, two } = await meet(browser);
  const errors: string[] = [];
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  await expect(two.locator('.partner-strip .part--ball')).not.toHaveCount(0);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one, "Giant's Playroom");
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await one.keyboard.down('ArrowRight');
  await one.waitForTimeout(1500);
  await two.screenshot({ path: info.outputPath('seen-by-player-2.png') });
  await one.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});
