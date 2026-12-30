import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { demoBuild } from '../../shared/build.ts';
import { CACHES } from '../../shared/level/caches.ts';
import { WEAPONS, type PieceId } from '../../shared/pieces.ts';
import { closeDevices, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer, startingBuild } from './pretendPlayer.ts';

test.afterEach(closeDevices);

const LENS = CACHES.find((cache) => cache.level === 'dusty-dunes')!.piece;

/** A new game for Player 1 with these pieces found, up on Dusty Dunes' ledge at the cache with the lens in it. */
async function findTheLens(browser: Browser, baseURL: string, already: readonly PieceId[]): Promise<{ page: Page; card: Locator }> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'startOver', players: ['p1'] });
  await player.hears((m) => m.t === 'startOverDone' && m.ok);
  player.leave();
  await startingBuild(baseURL);
  const finder = await PretendPlayer.connect(baseURL, 'p1');
  for (const piece of already) {
    finder.say({ t: 'openCache', cacheId: CACHES.find((cache) => cache.piece === piece)!.id });
    await finder.hears((m) => m.t === 'collection' && m.collection.foundPieces.includes(piece));
  }
  finder.leave();

  const friend = await PretendPlayer.connect(baseURL, 'p2');
  friend.say({ t: 'createRoom' });
  const made = await friend.hears((m) => m.t === 'room');
  if (made.t !== 'room') throw new Error('no room');
  const page = await openAs(browser, 'Player 1');
  // As if this tab had been reloaded at the flag by the ledge's foot.
  const resume = { profile: 'p1', code: made.room.code, place: 'level', level: 'dusty-dunes', checkpoint: 7, lives: 5 };
  await page.evaluate((r) => sessionStorage.setItem('bnf.resume', JSON.stringify(r)), resume);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(2200);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowLeft');
  const card = page.getByRole('dialog', { name: 'The lens!' });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await page.keyboard.up('ArrowLeft');
  friend.leave();
  return { page, card };
}

test('a cache on a ledge: turn round, drive up, and there is a piece of the laser cannon in it', async ({ browser, baseURL }) => {
  const { card } = await findTheLens(browser, baseURL!, []);
  await expect(card).toContainText('for the laser cannon');
  await expect(card.getByRole('button')).toHaveCount(1);
  await card.getByRole('button', { name: 'Keep driving' }).click();
  await expect(card).toBeHidden();
});

test('the last piece: straight from the level to the workbench, and the weapon is built', async ({ browser, baseURL }) => {
  const { page, card } = await findTheLens(browser, baseURL!, WEAPONS.laser.filter((piece) => piece !== LENS));
  await card.getByRole('button', { name: 'Build it now' }).click();
  const laser = page.getByRole('dialog', { name: 'Workbench' }).getByRole('region', { name: 'Laser cannon' });
  await laser.getByRole('button', { name: 'Build it!' }).click();
  await expect(laser).toContainText('built', { ignoreCase: true });
});

test("a laser cannon and a rocket launcher fire, and a friend's screen is told where", async ({ browser, baseURL }) => {
  const helper = await PretendPlayer.connect(baseURL!, 'p1');
  for (const { id, piece } of CACHES) {
    helper.say({ t: 'openCache', cacheId: id });
    await helper.hears((m) => m.t === 'collection' && m.collection.foundPieces.includes(piece));
  }
  for (const weapon of Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]) {
    helper.say({ t: 'buildWeapon', weapon });
    await helper.hears((m) => m.t === 'collection' && m.collection.foundParts.includes(weapon));
  }
  helper.say({ t: 'build', build: { ...demoBuild(), parts: { ...demoBuild().parts, cabinRoof: 'laser', bonnet: 'launcher' } } });
  helper.say({ t: 'hello', profile: 'p1', device: 'pretend-p1' });
  await helper.hears((m) => m.t === 'profile' && m.profile.build.parts.cabinRoof === 'laser' && m.profile.build.parts.bonnet === 'launcher');
  helper.leave();

  const page = await openAs(browser, 'Player 1');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  const label = await page.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const friend = await PretendPlayer.connect(baseURL!, 'p2');
  friend.say({ t: 'join', code: label!.replace('Game code ', '').replace(/ /g, '') });
  await friend.hears((m) => m.t === 'room');
  friend.say({ t: 'ready', ready: true, place: 'garage', level: null });
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  friend.say({ t: 'ready', ready: false, place: 'level', level: 'green-hills' });

  await expect(page.getByRole('button', { name: 'Fire' })).toHaveCount(1);
  await page.keyboard.down('KeyF');
  await friend.hears((m) => m.t === 'move' && (m.state.beams?.length ?? 0) > 0);
  await friend.hears((m) => m.t === 'move' && (m.state.rockets?.length ?? 0) > 0);
  await page.keyboard.up('KeyF');

  // Taps shorter than a frame, faster than either gun recharges: each is a shot at once, and the quick ones say so.
  await page.waitForTimeout(3300);
  const tapped = new Set<unknown>();
  const from = Date.now();
  await page.getByRole('button', { name: 'Fire' }).evaluate(async (button) => {
    for (let i = 0; i < 5; i++) {
      button.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9 }));
      button.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9 }));
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  await friend.hears((m) => {
    if (m.t === 'move' && m.state.sentAt >= from) for (const shot of [...(m.state.beams ?? []), ...(m.state.rockets ?? [])]) tapped.add(shot);
    return tapped.size >= 5;
  }, 3);
  await page.waitForTimeout(400);
  expect(tapped.size).toBe(5);
  expect([...tapped].filter((shot) => ((shot as { power?: number }).power ?? 1) < 1)).toHaveLength(3);
  expect(errors).toEqual([]);
  friend.leave();
});
