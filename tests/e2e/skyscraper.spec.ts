/** Skyscraper Site, and the grabber you win there: found, fitted, used, and seen by the other player. */
import { expect, test } from '@playwright/test';
import { closeDevices, meet, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 has finished every level up to Giant's Playroom, which opens the building site. */
async function openTheSite(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  // In order: nobody can finish a level that isn't open to them yet.
  for (const level of ['green-hills', 'dusty-dunes', 'frozen-peak', 'giants-playroom'] as const) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

/** Player 1 opens the chest on the top girder. Driving up there would take a test several minutes. */
async function openGirderChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'top-girder' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('grab'));
  player.leave();
}

// These run in order: the grabber stays found once its chest is open.
test("Giant's Playroom opens Skyscraper Site, and the grabber in its chest fits on the nose and grabs", async ({ browser, baseURL }, info) => {
  await openTheSite(baseURL!);
  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('button', { name: 'Grabber, not found yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Skyscraper Site');
  await expect(page.getByRole('status', { name: /^Level 8, Skyscraper Site\. .*Chest prize: Grabber\.$/ })).toBeVisible();

  await openGirderChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The grabber!' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('button', { name: /^Grabber, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Fit the grabber to the nose/ }).click();
  await expect(page.locator('.part--grab')).not.toHaveCount(0);

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Skyscraper Site');
  const grab = page.getByRole('button', { name: 'Grab' });
  await expect(grab).toBeVisible();
  await page.waitForTimeout(4500);
  await grab.click({ delay: 120 });
  await expect(page.getByText('Got it! Grab again to throw!')).toBeVisible();
  await page.screenshot({ path: info.outputPath('holding-a-rock.png') });
  expect(errors).toEqual([]);
});

test('the other player sees the grabber, in the garage and on the site', async ({ browser }, info) => {
  const { one, two } = await meet(browser);
  const errors: string[] = [];
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  await expect(two.locator('.partner-strip .part--grab')).not.toHaveCount(0);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one, 'Skyscraper Site');
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await one.waitForTimeout(4500);
  await one.getByRole('button', { name: 'Grab' }).click({ delay: 120 });
  await one.waitForTimeout(600);
  await two.screenshot({ path: info.outputPath('seen-by-player-2.png') });
  expect(errors).toEqual([]);
});
