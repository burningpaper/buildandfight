import { expect, type Page } from '@playwright/test';
import { pickLevel } from './map.ts';
import { PretendPlayer, openTheArena } from './pretendPlayer.ts';

/**
 * Player 1, on a real screen, in the arena with a boss that's nearly beaten:
 * a pretend Player 2 has worn it down, as a very quick friend would. The last
 * of the fight, about 5% of its health, is Player 1's.
 */
export async function nearlyBeaten(page: Page, baseURL: string): Promise<PretendPlayer> {
  await openTheArena(baseURL);
  await page.goto(baseURL);
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  const label = await page.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const friend = await PretendPlayer.connect(baseURL, 'p2');
  friend.say({ t: 'join', code: label!.replace('Game code ', '').replace(/ /g, '') });
  await friend.hears((m) => m.t === 'room');
  friend.say({ t: 'ready', ready: true, place: 'garage', level: null });
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Clankosaurus');
  const health = page.getByRole('meter', { name: "Clankosaurus's health" });
  await expect(health).toBeVisible();

  friend.say({ t: 'ready', ready: false, place: 'level', level: 'clankosaurus' });
  await friend.hears((m) => m.t === 'robots');
  const hit = (id: string, damage: number) => friend.say({ t: 'hitRobot', hit: { level: 'clankosaurus', id, damage, shell: null } });
  const openIt = () => [1, 2].forEach(() => hit('boss-shield', 100));
  // The shield slams shut after an eighth of its health, so it takes a few goes.
  for (let i = 0; i < 4; i++) {
    openIt();
    for (let j = 0; j < 2; j++) hit('boss-core', 100);
  }
  openIt();
  hit('boss-core', 55);
  await expect.poll(async () => Number(await health.getAttribute('aria-valuenow'))).toBeLessThan(8);
  return friend;
}
