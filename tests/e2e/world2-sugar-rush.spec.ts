/**
 * Sugar Rush: World 2's first stop, opened from World 1's last. Every spec
 * shares one set of saves, and this one opens World 2 for good, so its name
 * puts it after those that need World 2 shut.
 */
import { expect, test } from '@playwright/test';
import { closeDevices, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished every level up to Dino Volcano, which opens World 2. */
async function openWorld2(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  for (const level of ['green-hills', 'dusty-dunes', 'frozen-peak', 'cloud-islands', 'moon-base', 'dino-volcano'] as const) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

test('Dino Volcano opens Sugar Rush, and driving on says what the jelly is for', async ({ browser, baseURL }, info) => {
  await openWorld2(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Sugar Rush');
  await expect(page.getByRole('status', { name: /^Level 12, Sugar Rush\. .*Chest prize: Toffee tyres\.$/ })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('Jelly! Drive on and bounce!')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath('first-jelly.png') });
  await page.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});
