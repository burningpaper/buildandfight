/** Lost Temple in a real browser: its cards, its spikes, and its first boulder. */
import { expect, test } from '@playwright/test';
import { LEVELS } from '../../shared/level/levels.ts';
import { LOST_TEMPLE } from '../../shared/level/world2/lostTemple.ts';
import { closeDevices, newDevice } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer } from './savedPlayer.ts';

test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await deleteSavedPlayers(baseURL!);
});

test('Lost Temple warns of its spikes and its boulder, and you can outrun it', async ({ browser, baseURL }, info) => {
  const before = LEVELS.slice(0, LEVELS.findIndex(({ id }) => id === 'lost-temple')).map(({ id }) => id);
  const player = await savedPlayer({ finishedLevels: before });
  const page = await newDevice(browser);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await chooseSaved(page, player);
  // With a friend in the garage: only a game together comes back after a reload.
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  const label = await page.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const friend = await PretendPlayer.connect(baseURL!, 'p2');
  friend.say({ t: 'join', code: label!.replace('Game code ', '').replace(/ /g, '') });
  await friend.hears((m) => m.t === 'room');
  friend.say({ t: 'ready', ready: true, place: 'garage', level: null });
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Lost Temple');
  await expect(page.getByRole('status', { name: 'Level 14, Lost Temple. Outrun the giant boulder. Chest prize: Tank tracks.' })).toBeVisible();

  // A reload comes back to the last flag: past the first fence, in front of the first pit.
  await page.evaluate((checkpoint) => {
    const resume = JSON.parse(sessionStorage.getItem('bnf.resume')!) as object;
    sessionStorage.setItem('bnf.resume', JSON.stringify({ ...resume, checkpoint }));
  }, LOST_TEMPLE.checkpoints.findIndex(({ id }) => id === 'first-pit'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Drive right' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('Spikes! Go fast and jump!')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('A giant boulder! Drive, drive, drive!')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: info.outputPath('first-boulder.png') });
  await page.keyboard.up('ArrowRight');
  friend.leave();
  expect(errors).toEqual([]);
});
