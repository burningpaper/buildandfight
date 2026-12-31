import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { demoBuild } from '../../shared/build.ts';
import { CHEST_PRIZES } from '../../shared/parts.ts';
import { PIECE_IDS, WEAPONS, type PieceId } from '../../shared/pieces.ts';
import { closeDevices, newDevice } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer } from './savedPlayer.ts';

test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await deleteSavedPlayers(baseURL!);
});

/** Somebody with these pieces, up on Dusty Dunes' ledge at the cache there. */
async function openTheDesertShelf(browser: Browser, baseURL: string, foundPieces: readonly PieceId[]): Promise<Page> {
  const player = await savedPlayer({ foundPieces: [...foundPieces] });
  const friend = await PretendPlayer.connect(baseURL, 'p2');
  friend.say({ t: 'createRoom' });
  const made = await friend.hears((m) => m.t === 'room');
  if (made.t !== 'room') throw new Error('no room');
  const page = await newDevice(browser);
  await page.goto('/');
  await chooseSaved(page, player);
  // As if this tab had been reloaded at the flag by the ledge's foot.
  const resume = { profile: player.id, code: made.room.code, place: 'level', level: 'dusty-dunes', checkpoint: 7, lives: 5 };
  await page.evaluate((r) => sessionStorage.setItem('bnf.resume', JSON.stringify(r)), resume);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(2200);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowLeft');
  friend.leave();
  return page;
}

/** The only piece they don't have, so it's the one in the box. */
async function findTheLens(browser: Browser, baseURL: string): Promise<{ page: Page; card: Locator }> {
  const page = await openTheDesertShelf(browser, baseURL, PIECE_IDS.filter((piece) => piece !== 'laser-3'));
  const card = page.getByRole('dialog', { name: 'The lens!' });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await page.keyboard.up('ArrowLeft');
  return { page, card };
}

test('a cache on a ledge: turn round, drive up, and there is a piece of a weapon in it', async ({ browser, baseURL }) => {
  const page = await openTheDesertShelf(browser, baseURL!, PIECE_IDS.filter((piece) => !piece.startsWith('laser')));
  const card = page.getByRole('dialog', { name: /^The (battery|mirror|lens|barrel)!$/ });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await page.keyboard.up('ArrowLeft');
  await expect(card).toContainText('for the laser cannon');
  await expect(card.getByRole('button')).toHaveCount(1);
  await card.getByRole('button', { name: 'Keep driving' }).click();
  await expect(card).toBeHidden();
});

test('with every piece found, a cache mends the vehicle', async ({ browser, baseURL }) => {
  const page = await openTheDesertShelf(browser, baseURL!, PIECE_IDS);
  await expect(page.getByText('All repaired!')).toBeVisible({ timeout: 15_000 });
  await page.keyboard.up('ArrowLeft');
});

test('the last piece: straight from the level to the workbench, and the weapon is built', async ({ browser, baseURL }) => {
  const { page, card } = await findTheLens(browser, baseURL!);
  await card.getByRole('button', { name: 'Build it now' }).click();
  const laser = page.getByRole('dialog', { name: 'Workbench' }).getByRole('region', { name: 'Laser cannon' });
  await laser.getByRole('button', { name: 'Build it!' }).click();
  await expect(laser).toContainText('built', { ignoreCase: true });
});

test("a laser cannon and a rocket launcher fire, and a friend's screen is told where", async ({ browser, baseURL }) => {
  const build = { ...demoBuild(), parts: { ...demoBuild().parts, cabinRoof: 'laser', bonnet: 'launcher' } } as const;
  const player = await savedPlayer({ foundPieces: [...WEAPONS.laser, ...WEAPONS.launcher], foundParts: [...CHEST_PRIZES, 'laser', 'launcher'], build });
  const page = await newDevice(browser);
  await page.goto('/');
  await chooseSaved(page, player);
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
