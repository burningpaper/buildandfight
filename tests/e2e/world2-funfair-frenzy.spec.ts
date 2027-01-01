/** Funfair Frenzy in a real browser: its cards, its first loop, and the bumper cars after it. */
import { expect, test } from '@playwright/test';
import { LEVELS } from '../../shared/level/levels.ts';
import { FUNFAIR_FRENZY } from '../../shared/level/world2/funfairFrenzy.ts';
import { closeDevices, newDevice } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer } from './savedPlayer.ts';

test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await deleteSavedPlayers(baseURL!);
});

test('Funfair Frenzy sends you round its first loop, and on to the bumper cars', async ({ browser, baseURL }, info) => {
  const before = LEVELS.slice(0, LEVELS.findIndex(({ id }) => id === 'funfair-frenzy')).map(({ id }) => id);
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
  await pickLevel(page, 'Funfair Frenzy');
  await expect(
    page.getByRole('status', { name: 'Level 18, Funfair Frenzy. Go fast enough to loop the loop. Chest prize: Turbo booster.' }),
  ).toBeVisible();

  // A reload comes back to the last flag: past the first fence, in front of the first loop.
  await page.evaluate((checkpoint) => {
    const resume = JSON.parse(sessionStorage.getItem('bnf.resume')!) as object;
    sessionStorage.setItem('bnf.resume', JSON.stringify({ ...resume, checkpoint }));
  }, FUNFAIR_FRENZY!.checkpoints.findIndex(({ id }) => id === 'small-loop'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Drive right' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('Loop the loop! Hold right and go fast!')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath('first-loop.png') });
  // The only way on is round the loop.
  await expect(page.getByText('Bumper cars! They bump you about.')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.up('ArrowRight');
  friend.leave();
  expect(errors).toEqual([]);
});
