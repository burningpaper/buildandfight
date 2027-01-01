/** Ammunition on a drive: it runs out, the pop-gun comes up, and the last charge ruins the weapon. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { demoBuild, type Build } from '../../shared/build.ts';
import { LEVEL_IDS } from '../../shared/level/levels.ts';
import { WEAPONS } from '../../shared/pieces.ts';
import type { Profile } from '../../shared/profile.ts';
import { closeDevices, newDevice } from './devices.ts';
import { pickLevel } from './map.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer } from './savedPlayer.ts';

test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await deleteSavedPlayers(baseURL!);
});

const armed: Build = { ...demoBuild(), parts: { ...demoBuild().parts, cabinRoof: 'pie' } };

async function drive(browser: Browser, save: Partial<Profile>, build = armed, level = 'Green Hills'): Promise<Page> {
  const player = await savedPlayer({ foundPieces: [...WEAPONS.pie], foundParts: ['pie'], build, ...save });
  const page = await newDevice(browser);
  await page.goto('/');
  await chooseSaved(page, player);
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, level);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  return page;
}

test('a weapon runs out, says so, and what was fired is still gone after a trip to the garage', async ({ browser }) => {
  const page = await drive(browser, { ammo: { pie: { made: 1, reloads: 0, left: 0.02 } } });
  const gauge = page.locator('.fire-gauge[data-weapon="pie"]');
  await expect(gauge).toBeVisible();
  await expect(gauge).toHaveClass(/is-low/);
  await page.keyboard.down('f');
  await expect(page.getByText('Pie Thrower empty! Reload it at the workbench.')).toBeVisible({ timeout: 15_000 });
  await expect(gauge).toHaveClass(/is-empty/);
  await page.waitForTimeout(1200);
  await page.keyboard.up('f');
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Green Hills');
  await expect(gauge).toHaveClass(/is-empty/);
});

test('the very last shot ruins it: it comes off the vehicle, and has to be found again', async ({ browser }) => {
  const page = await drive(browser, { ammo: { pie: { made: 1, reloads: 5, left: 0.02 } } });
  await expect(page.locator('.fire-gauge[data-weapon="pie"]')).toHaveClass(/is-last/);
  await page.keyboard.down('f');
  await expect(page.getByText("Weapon Ruined! Find the pie thrower's pieces again.")).toBeVisible({ timeout: 15_000 });
  await page.keyboard.up('f');
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await page.getByRole('button', { name: /^Workbench/ }).click();
  await expect(page.getByRole('radio', { name: /^Pie Thrower, 0 of 4 pieces/ })).toBeVisible();
});

test('with its only gun gone, a vehicle still has a Fire button, for the pop-gun', async ({ browser }) => {
  const build: Build = { ...demoBuild(), parts: { ...demoBuild().parts } };
  delete build.parts.cabinRoof;
  const page = await drive(browser, { foundPieces: [], foundParts: [], ammo: { pie: { made: 1, reloads: 5, left: 0 } } }, build);
  await expect(page.getByRole('button', { name: 'Fire' })).toBeVisible();
  await expect(page.locator('.fire-gauge')).toHaveCount(0);
});

test('all the way round: a blue box, the workbench, and out again with a full weapon', async ({ browser }) => {
  // One custard short, and the train yard's first box is before its first fence.
  const save = { finishedLevels: [...LEVEL_IDS], ammoParts: { 'pie-ammo-1': 1 }, ammo: { pie: { made: 1, reloads: 0, left: 0.5 } } } satisfies Partial<Profile>;
  const page = await drive(browser, save, armed, 'Train Yard');
  await page.keyboard.down('f');
  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('Custard! Now you can make')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: test.info().outputPath('found.png') });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('f');
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await page.getByRole('button', { name: /^Workbench/ }).click();
  await page.getByRole('tab', { name: /Ammo/ }).click();
  await page.getByRole('button', { name: /^Make ammo/ }).click();
  await page.getByRole('button', { name: /^Reload/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Train Yard');
  const gauge = page.locator('.fire-gauge[data-weapon="pie"]');
  await expect(gauge).toBeVisible();
  expect(Number(await gauge.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--left')))).toBe(1);
});
