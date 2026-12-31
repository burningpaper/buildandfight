import { expect, type Page } from '@playwright/test';
import { choosePlayer } from './devices.ts';
import { pickLevel } from './map.ts';
import { BOSS_WORDS } from '../../shared/names.ts';
import { NEW_PLAYERS_DIFFICULTY } from '../../shared/difficulty.ts';
import { BOSS_SPECS, specFor, type BossKind } from '../../shared/sim/boss/index.ts';
import { PretendPlayer, openTheArena, openTheStadium } from './pretendPlayer.ts';

/**
 * Player 1, on a real screen, in the arena with a boss that's nearly beaten:
 * a pretend Player 2 has worn it down, as a very quick friend would. The last
 * of the fight, about 5% of its health, is Player 1's.
 */
export async function nearlyBeaten(page: Page, baseURL: string, boss: BossKind = 'clankosaurus'): Promise<PretendPlayer> {
  await (boss === 'big-grudge' ? openTheStadium : openTheArena)(baseURL);
  await page.goto(baseURL);
  await choosePlayer(page, 'Player 1');
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  const label = await page.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const friend = await PretendPlayer.connect(baseURL, 'p2');
  friend.say({ t: 'join', code: label!.replace('Game code ', '').replace(/ /g, '') });
  await friend.hears((m) => m.t === 'room');
  friend.say({ t: 'ready', ready: true, place: 'garage', level: null });
  await page.getByRole('button', { name: 'Go and explore' }).click();
  const { name } = BOSS_WORDS[boss];
  await pickLevel(page, name);
  const health = page.getByRole('meter', { name: `${name}'s health` });
  await expect(health).toBeVisible();
  // Whole to begin with, on this difficulty's own scale.
  await expect(page.locator('.boss-bar__shield')).toHaveAttribute('aria-valuenow', '100');

  friend.say({ t: 'ready', ready: false, place: 'level', level: boss });
  await friend.hears((m) => m.t === 'robots');
  const hit = (id: string, damage: number) => friend.say({ t: 'hitRobot', hit: { level: boss, id, damage, shell: null } });
  const { shieldHealth, health: full, mostPerOpening } = specFor(BOSS_SPECS[boss], NEW_PLAYERS_DIFFICULTY);
  const openIt = () => Array.from({ length: Math.ceil(shieldHealth / 100) }).forEach(() => hit('boss-shield', 100));
  // The engine or core closes again after an eighth of its health, so it takes a few goes.
  const hitsPerOpening = Math.ceil((full * mostPerOpening) / 100);
  let left = full - full * 0.05;
  for (; left > hitsPerOpening * 100; left -= hitsPerOpening * 100) {
    openIt();
    for (let j = 0; j < hitsPerOpening; j++) hit('boss-core', 100);
  }
  openIt();
  for (; left > 0; left -= 100) hit('boss-core', Math.min(100, left));
  await expect.poll(async () => Number(await health.getAttribute('aria-valuenow'))).toBeLessThan(8);
  return friend;
}
