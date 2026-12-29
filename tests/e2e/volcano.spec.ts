import { expect, test } from '@playwright/test';
import { closeDevices, newDevice } from './devices.ts';
import { pickLevel } from './map.ts';
import { openTheArena } from './pretendPlayer.ts';

test.beforeEach(({ baseURL }) => openTheArena(baseURL!));
test.afterEach(closeDevices);

test('Moon Base opens Dino Volcano and keeps Clankosaurus open, and the volcano says what to watch for', async ({ browser }) => {
  const page = await newDevice(browser);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await expect(page.getByRole('button', { name: /^Boss fight, Clankosaurus\./ })).not.toHaveAttribute('aria-disabled');
  await expect(page.getByRole('button', { name: /^Level 11, Dino Volcano\./ })).not.toHaveAttribute('aria-disabled');
  await pickLevel(page, 'Dino Volcano');
  await expect(page.getByRole('status', { name: 'Level 11, Dino Volcano. The lava is rising. Keep moving! Chest prize: Walking robot.' })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});
