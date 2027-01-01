import { expect, test, type Page } from '@playwright/test';
import { closeDevices, newDevice, openAs } from './devices.ts';
import { GETTABLE_PARTS } from '../../shared/level/chests.ts';
import { PARTS } from '../../shared/parts.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Worked out from the game itself, as every new level adds a prize. */
const PRIZES = GETTABLE_PARTS.filter((part) => PARTS[part].source === 'chest').length;

const dialog = (page: Page) => page.getByRole('alertdialog', { name: /Start the whole game again|All new/ });

/** Holds the button for this long. */
async function hold(page: Page, ms: number): Promise<void> {
  const button = page.getByRole('button', { name: /^Hold to start again|^OK$/ });
  await button.dispatchEvent('pointerdown');
  await page.waitForTimeout(ms);
  await button.dispatchEvent('pointerup');
}

test('one player starts the whole game again, while they are out in a level on another device', async ({ browser, baseURL }) => {
  const helper = await PretendPlayer.connect(baseURL!, 'p1');
  // Chests found by the tests before this one would spoil the count.
  helper.say({ t: 'startOver', players: ['p1'] });
  await helper.hears((m) => m.t === 'startOverDone' && m.ok);
  helper.say({ t: 'openChest', chestId: 'hilltop' });
  helper.say({ t: 'finishLevel', level: 'green-hills' });
  await helper.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes('green-hills'));
  helper.leave();

  const driving = await openAs(browser, 'Player 1');
  await driving.getByRole('button', { name: 'Play alone' }).click();
  await expect(driving.getByText('Find chest')).toHaveCount(PRIZES - 1);
  await driving.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(driving, 'Dusty Dunes');
  await expect(driving.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  const start = await newDevice(browser);
  await start.goto('/');
  await start.getByLabel("Who's playing?").selectOption('p1');
  await start.getByRole('button', { name: 'Start the whole game again' }).click();
  // Nothing can happen until somebody is picked, or if it's let go too soon.
  await expect(start.getByRole('button', { name: 'Hold to start again' })).toBeDisabled();
  await dialog(start).getByRole('button', { name: 'Player 1' }).click();
  await expect(dialog(start)).toContainText('Player 1 loses every part');
  await hold(start, 1500);
  await start.waitForTimeout(2000);
  await expect(dialog(start)).toContainText('Player 1 loses every part');
  await expect(driving.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  await hold(start, 3300);
  await expect(dialog(start)).toContainText('Player 1 has a brand new game.');
  await start.getByRole('button', { name: 'OK' }).click();
  await expect(dialog(start)).toBeHidden();

  await expect(driving.getByText("Player 1's game was started again.")).toBeVisible();
  await driving.getByRole('button', { name: 'Play alone' }).click();
  await expect(driving.getByText('Find chest')).toHaveCount(PRIZES);
  await driving.getByRole('button', { name: 'Go and explore' }).click();
  await expect(driving.getByRole('button', { name: /^Level 3, Dusty Dunes\..*Finish Green Hills to open it/ })).toBeVisible();
});

test('the question fits on every screen, and can be closed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start the whole game again' }).click();
  await dialog(page).getByRole('button', { name: 'Everybody' }).click();
  for (const [width, height] of [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const) {
    await page.setViewportSize({ width, height });
    for (const button of await dialog(page).getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Play alone' })).toBeVisible();
});
