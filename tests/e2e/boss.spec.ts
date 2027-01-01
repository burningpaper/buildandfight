import { expect, test, type Page } from '@playwright/test';
import { closeDevices, meet } from './devices.ts';
import { onTheMap, pickLevel, showWorld } from './map.ts';
import { nearlyBeaten } from './bossFight.ts';
import { openTheArena } from './pretendPlayer.ts';

test.beforeEach(({ baseURL }) => openTheArena(baseURL!));
test.afterEach(closeDevices);

const inTheArena = (page: Page) => expect(page.getByRole('meter', { name: "Clankosaurus's health" })).toBeVisible();
const health = async (page: Page) => Number(await page.getByRole('meter', { name: "Clankosaurus's health" }).getAttribute('aria-valuenow'));

/** Holds a button down with a finger that never lets go. */
const hold = (page: Page, name: string) => page.getByRole('button', { name }).dispatchEvent('pointerdown', { pointerId: 9 });

test('two players fight one Clankosaurus, and a reload comes back to the same fight', async ({ browser }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  const { one, two } = await meet(browser);
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  for (const page of [one, two]) await page.getByRole('button', { name: 'Go and explore' }).click();
  await onTheMap(two);
  await pickLevel(one, 'Clankosaurus');
  for (const page of [one, two]) await inTheArena(page);

  for (const page of [one, two]) await hold(page, 'Fire');
  await expect.poll(() => health(one), { timeout: 60_000 }).toBeLessThan(97);
  for (const page of [one, two]) await page.getByRole('button', { name: 'Fire' }).dispatchEvent('pointerup', { pointerId: 9 });
  // Shells still in the air land, and then both screens agree.
  await one.waitForTimeout(1500);
  const left = await health(one);
  expect(left).toBeGreaterThan(0);
  // It mends a little once its shield is up, on both screens alike.
  await expect.poll(async () => Math.abs((await health(two)) - (await health(one)))).toBeLessThanOrEqual(1);

  // The device running the boss reloads: it comes back to the same fight, and so does the other's screen.
  await one.reload();
  await inTheArena(one);
  await expect.poll(async () => Math.abs((await health(two)) - (await health(one)))).toBeLessThanOrEqual(1);
  expect(await health(one)).toBeLessThan(100);
  expect(await health(one)).toBeLessThanOrEqual(left + 4);
  expect(errors).toEqual([]);
});

test('beating it says "You did it!", saves the win, and Play again starts afresh', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const friend = await nearlyBeaten(page, baseURL!);
  await hold(page, 'Fire');
  const won = page.getByRole('dialog', { name: 'You did it!' });
  await expect(won).toBeVisible({ timeout: 75_000 });
  await expect(won).toContainText('Clankosaurus is in bits!');
  await expect(won.getByRole('listitem')).toHaveText(['Player 1', 'Player 2']);
  await expect(won.getByRole('button', { name: 'Play again' })).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(won).toBeHidden();
  await expect.poll(() => health(page)).toBe(100);
  await friend.hears((m) => m.t === 'restartLevel');
  friend.leave();

  await page.getByRole('button', { name: 'Back to the map' }).click();
  // Beating him may have opened World 2, and then the map shows that.
  await showWorld(page, 1);
  await expect(page.getByRole('button', { name: /^Boss fight, Clankosaurus\..* Finished\./ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('out of lives, everyone goes back to the start, and Clankosaurus is as hurt as they left him', async ({ page, baseURL }) => {
  const friend = await nearlyBeaten(page, baseURL!);
  const health = page.getByRole('meter', { name: "Clankosaurus's health" });
  friend.say({ t: 'restartLevel', level: 'clankosaurus', livesGone: true, bossLeft: 0.05 });
  await expect(page.getByText('Player 2 exploded 5 times! Back to the start. Clankosaurus is still hurt!')).toBeVisible();
  expect(Number(await health.getAttribute('aria-valuenow'))).toBeLessThan(8);

  // By choice, it's a new fight.
  friend.say({ t: 'restartLevel', level: 'clankosaurus' });
  await expect.poll(async () => Number(await health.getAttribute('aria-valuenow'))).toBe(100);
  friend.leave();
});
