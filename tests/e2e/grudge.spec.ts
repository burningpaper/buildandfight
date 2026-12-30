/** Big Grudge's stadium on a real screen: getting there, fighting together, and winning his wheels. */
import { expect, test, type Page } from '@playwright/test';
import { closeDevices, meet } from './devices.ts';
import { pickLevel } from './map.ts';
import { nearlyBeaten } from './bossFight.ts';
import { openTheStadium } from './pretendPlayer.ts';

test.beforeEach(({ baseURL }) => openTheStadium(baseURL!));
test.afterEach(closeDevices);

const bar = (page: Page) => page.getByRole('meter', { name: "Big Grudge's health" });
const health = async (page: Page) => Number(await bar(page).getAttribute('aria-valuenow'));
const hold = (page: Page, name: string) => page.getByRole('button', { name }).dispatchEvent('pointerdown', { pointerId: 9 });

test('two players fight one Big Grudge, and a reload comes back to the same fight', async ({ browser }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  const { one, two } = await meet(browser);
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  for (const page of [one, two]) await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one, 'Big Grudge');
  for (const page of [one, two]) await expect(bar(page)).toBeVisible();
  await expect(one.getByText('Pop a tyre, then hit the red engine')).toBeVisible();

  for (const page of [one, two]) await hold(page, 'Fire');
  await expect.poll(() => health(one), { timeout: 60_000 }).toBeLessThan(97);
  for (const page of [one, two]) await page.getByRole('button', { name: 'Fire' }).dispatchEvent('pointerup', { pointerId: 9 });
  await one.waitForTimeout(1500);
  const left = await health(one);
  expect(left).toBeGreaterThan(0);
  await one.reload();
  await expect(bar(one)).toBeVisible();
  await expect.poll(async () => Math.abs((await health(two)) - (await health(one)))).toBeLessThanOrEqual(1);
  expect(await health(one)).toBeLessThanOrEqual(left + 4);
  expect(errors).toEqual([]);
});

test('beating him with a real shot wins the monster wheels, and the garage has them', async ({ page, baseURL }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const friend = await nearlyBeaten(page, baseURL!, 'big-grudge');
  await hold(page, 'Fire');
  const won = page.getByRole('dialog', { name: 'You did it!' });
  await expect(won).toBeVisible({ timeout: 75_000 });
  await expect(won).toContainText('Big Grudge is in bits!');
  const prize = page.getByRole('dialog', { name: 'Monster wheels!' });
  await expect(prize).toBeVisible();
  await prize.getByRole('button', { name: 'Great!' }).click();
  await won.getByRole('button', { name: 'Garage' }).click();
  await expect(page.getByRole('button', { name: /^Monster wheel/ })).toBeVisible();
  friend.leave();

  // The map says he's beaten.
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await expect(page.getByRole('button', { name: /^Boss fight, Big Grudge\..* Finished\./ })).toBeVisible();
  expect(errors).toEqual([]);
});
