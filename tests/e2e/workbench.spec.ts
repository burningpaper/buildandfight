import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { PIECE_IDS, WEAPONS, WEAPON_IDS, type PieceId, type WeaponId } from '../../shared/pieces.ts';
import type { Profile } from '../../shared/profile.ts';
import { closeDevices } from './devices.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer, type SavedPlayer } from './savedPlayer.ts';
import { tapTheWire } from './wire.ts';

/** Every size it has to fit: two iPads, then phones, down to a zoomed-in one. */
const SIZES = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;
const SHOTS = process.env.SHOTS ?? 'test-results';

const opened: BrowserContext[] = [];
test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await Promise.all(opened.splice(0).map((context) => context.close()));
  await deleteSavedPlayers(baseURL!);
});

/** Somebody with this many pieces of each weapon found. */
const playerWith = (pieces: Partial<Record<WeaponId, number>>, save: Partial<Profile> = {}): Promise<SavedPlayer> =>
  savedPlayer({ foundPieces: WEAPON_IDS.flatMap((weapon) => WEAPONS[weapon].slice(0, pieces[weapon] ?? 0)), ...save });

/** Every piece of every weapon, but for these: so the next purple chest is sure to hold one of them. */
const allBut = (...missing: PieceId[]) => PIECE_IDS.filter((piece) => !missing.includes(piece));

/** On another device of theirs. */
async function openCache(baseURL: string, { id }: SavedPlayer, cacheId: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, id);
  player.say({ t: 'openCache', cacheId });
  await player.hears((m) => m.t === 'collection' && m.cacheId === cacheId);
  player.leave();
}

async function garage(browser: Browser, player: SavedPlayer, [width, height]: readonly [number, number] = SIZES[0]): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  opened.push(context);
  const page = await context.newPage();
  await intoGarage(page, player);
  return page;
}

async function intoGarage(page: Page, player: SavedPlayer): Promise<void> {
  await page.goto('/');
  await chooseSaved(page, player);
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
}

const bench = (page: Page) => page.getByRole('dialog', { name: 'Workbench' });
/** A weapon in the list. Its name starts what it's called there. */
const card = (page: Page, weapon: string) => bench(page).getByRole('radio', { name: new RegExp(`^${weapon},`) });
/** The one shown large. */
const shown = (page: Page, weapon: string) => bench(page).getByRole('region', { name: weapon });
const says = (page: Page) => bench(page).getByRole('status');

test('pieces fill in a weapon, and a full set builds it, for good', async ({ browser, baseURL }) => {
  const player = await savedPlayer({ foundPieces: allBut('laser-4'), foundParts: WEAPON_IDS.filter((id) => id !== 'laser') });
  const page = await garage(browser, player);
  await page.getByRole('button', { name: 'Laser cannon, 3 of 4 pieces found. Open the workbench' }).click();

  const laser = shown(page, 'Laser cannon');
  await expect(card(page, 'Laser cannon')).toBeChecked();
  await expect(laser.getByRole('listitem')).toHaveText([/Battery/, /Mirror/, /Lens/, /Still to find: Barrel/]);
  // Marked aria-disabled, so Playwright won't tap it unless told; a finger can.
  await laser.getByRole('button', { name: 'Laser cannon: Next up' }).click({ force: true });
  await expect(says(page)).toHaveText('1 more piece to find. Look in any purple chest!');

  // The last one turns up while they look (found on another device).
  await openCache(baseURL!, player, 'under-the-road');
  await expect(laser.locator('.is-found')).toHaveCount(4);
  await laser.getByRole('button', { name: 'Laser cannon: Build it!' }).click();
  await expect(says(page)).toHaveText('You built the laser cannon!');
  await expect(card(page, 'Laser cannon')).toHaveAccessibleName('Laser cannon, built');
  await laser.getByRole('button', { name: 'Laser cannon: Fit it' }).click();

  await expect(bench(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Laser cannon, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Fit the laser cannon to the bonnet' }).click();
  await expect(page.locator('.part[data-mount="bonnet"].part--laser')).toHaveCount(1);
  await page.waitForTimeout(800); // the garage batches saves for a moment

  await intoGarage(page, player);
  await expect(page.locator('.part[data-mount="bonnet"].part--laser')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Workbench', exact: true })).toBeVisible();
});

test('one weapon is next, any other can be picked instead, and it is remembered', async ({ browser }) => {
  const player = await playerWith({ laser: 1 });
  const page = await garage(browser, player);
  await page.getByRole('button', { name: 'Workbench. 1 new piece!' }).click();
  // Nobody picked it: it's the one with most found.
  await expect(card(page, 'Laser cannon')).toHaveAccessibleName('Laser cannon, 1 of 4 pieces, new piece, next up');
  await expect(bench(page).locator('.bench-card.is-next')).toHaveCount(1);

  await bench(page).locator('.bench-card', { hasText: 'Rocket launcher' }).tap();
  await expect(shown(page, 'Rocket launcher').getByRole('listitem')).toHaveCount(5);
  await shown(page, 'Rocket launcher').getByRole('button', { name: 'Rocket launcher: Work towards this' }).tap();
  await expect(says(page)).toHaveText('The rocket launcher is next! 5 more pieces to find.');
  await expect(shown(page, 'Rocket launcher').getByRole('button')).toHaveAccessibleName('Rocket launcher: Next up');
  await expect(card(page, 'Rocket launcher')).toHaveAccessibleName('Rocket launcher, 0 of 5 pieces, next up');
  await expect(bench(page).locator('.bench-card.is-next')).toHaveCount(1);
  await expect(bench(page).locator('.bench-card__star:visible')).toHaveCount(1);

  // Somebody else's iPad would know too: this one forgets all but the player.
  await page.evaluate((id) => localStorage.removeItem(`bnf.profile.${id}`), player.id);
  await intoGarage(page, player);
  await page.getByRole('button', { name: /^Workbench/ }).click();
  await expect(card(page, 'Rocket launcher')).toHaveAccessibleName(/next up$/);
});

test('the button counts pieces only until they have been looked at', async ({ browser, baseURL }) => {
  const player = await savedPlayer({ foundPieces: allBut('laser-4'), foundParts: WEAPON_IDS.filter((id) => id !== 'laser') });
  const page = await garage(browser, player);
  await page.getByRole('button', { name: `Workbench. ${PIECE_IDS.length - 1} new pieces!` }).click();
  await page.keyboard.press('Escape');
  const button = page.getByRole('button', { name: 'Workbench', exact: true });
  await expect(button).toBeFocused();
  await intoGarage(page, player);
  await expect(button).toBeVisible();
  await openCache(baseURL!, player, 'under-the-road');
  await expect(page.getByRole('button', { name: 'Workbench. You can build the laser cannon!' })).toBeVisible();
});

test('a weapon in the tray that is not built opens the workbench, by keyboard too', async ({ browser }) => {
  const page = await garage(browser, await playerWith({}));
  await page.getByRole('button', { name: /^Rocket launcher, 0 of 5/ }).focus();
  await page.keyboard.press('Enter');
  await expect(shown(page, 'Rocket launcher').getByRole('button')).toBeFocused();
  // Tab stays in the dialog: the two tabs (one stop), close, the list (one stop, and arrows inside it), the weapon's button, and round again.
  await page.keyboard.press('Tab');
  await expect(bench(page).getByRole('tab', { name: 'Weapons' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(bench(page).getByRole('button', { name: 'Close the workbench' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card(page, 'Rocket launcher')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(card(page, 'Laser cannon')).toBeChecked();
  await expect(shown(page, 'Laser cannon')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(shown(page, 'Laser cannon').getByRole('button')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(bench(page)).toHaveCount(0);
});

test('with the Wi-Fi gone it says so, and it can be tried again', async ({ browser }) => {
  const player = await playerWith({ laser: 4 });
  const page = await garage(browser, player);
  const wire = await tapTheWire(page);
  await intoGarage(page, player);
  await page.getByRole('button', { name: /^Workbench/ }).click();
  await wire.cut();
  await bench(page).getByRole('button', { name: 'Laser cannon: Build it!' }).click();
  await expect(says(page)).toHaveText(/That didn't work/);
  wire.mend();
  // Whichever comes first, the first tap getting through late or a second one, builds it once.
  await expect(says(page)).toHaveText('You built the laser cannon!', { timeout: 15_000 });
});

test('an answer that never comes is not waited for for ever', async ({ browser }) => {
  const player = await playerWith({ laser: 4 });
  const page = await garage(browser, player);
  const wire = await tapTheWire(page);
  await intoGarage(page, player);
  await page.getByRole('button', { name: /^Workbench/ }).click();
  wire.lose('buildWeapon');
  await bench(page).getByRole('button', { name: 'Laser cannon: Build it!' }).click();
  await expect(bench(page).getByRole('button', { name: 'Laser cannon: Building…' })).toBeVisible();
  await expect(says(page)).toHaveText(/That didn't work/, { timeout: 12_000 });
  await bench(page).getByRole('button', { name: 'Laser cannon: Build it!' }).click();
  await expect(says(page)).toHaveText('You built the laser cannon!');
});

test('the map says how many purple chests are still shut in each level', async ({ browser }) => {
  const player = await playerWith({ laser: 1 }, { openedCaches: ['under-the-road', 'dune-lookout', 'desert-shelf', 'below-the-mesa'], finishedLevels: ['green-hills', 'whispering-woods', 'dusty-dunes'] });
  for (const size of SIZES) {
    const page = await garage(browser, player, size);
    await page.getByRole('button', { name: 'Go and explore' }).click();
    await expect(page.getByRole('button', { name: /^Level 1, Green Hills\..*2 of 3 purple chests to open\./ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Level 3, Dusty Dunes\..*You opened every purple chest here\./ })).toBeVisible();
    await expect(page.locator('.stop__chests')).toHaveCount(11);
    await expect(page.locator('[data-level="green-hills"] .stop__chests')).toHaveText('2 of 3');
    await expect(page.locator('.stop__chests.is-empty')).toHaveCount(1);
    // The number is in sight, beside the level's tick or lock and not over it.
    const hidden = await page.locator('.stop__badge--done, .stop__badge--lock').evaluateAll((badges) =>
      badges.filter((badge) => {
        const chests = badge.closest('.stop')!.querySelector('.stop__chests')?.getBoundingClientRect();
        const r = badge.getBoundingClientRect();
        return chests && chests.right > r.left + 2 && chests.bottom > r.top;
      }).map((badge) => badge.closest('.stop')!.textContent),
    );
    expect(hidden).toEqual([]);
    await expect(page.locator('.map')).toHaveClass(/is-settled/);
    await page.screenshot({ path: `${SHOTS}/bench-map-${size.join('x')}.png` });
    for (const marker of await page.locator('.stop__chests').all()) await expect(marker).toBeInViewport({ ratio: 1 });
    // One player, one device: the next screen can't have them until this one is gone.
    await page.close();
  }
});

/** And two more phones, whose buttons share a small stage with the vehicle. */
for (const size of [...SIZES, [838, 319], [765, 264]] as const) {
  const [width, height] = size;
  test(`at ${width} x ${height} the button and the whole bench can be reached and tapped`, async ({ browser }) => {
    const player = await playerWith({ laser: 4, launcher: 2, banana: 3, bubble: 1, boombox: 4 }, { foundParts: ['boombox'], goal: 'launcher' });
    const page = await garage(browser, player, size);
    await page.getByRole('button', { name: /^Cannon:/ }).tap();
    // Every button and spot on the stage is itself on top where a finger lands.
    const covered = await page.locator('.mount, .garage__tools button, .body-switch__option').evaluateAll((all) =>
      all.filter((el) => {
        const { left, top, width: w, height: h } = el.getBoundingClientRect();
        return !el.contains(document.elementFromPoint(left + w / 2, top + h / 2));
      }).map((el) => el.className),
    );
    expect(covered).toEqual([]);
    const button = page.getByRole('button', { name: /^Workbench/ });
    expect(Math.min(...Object.values((await button.boundingBox())!).slice(2))).toBeGreaterThanOrEqual(44);
    await button.tap();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SHOTS}/bench-${width}x${height}.png` });

    // Every card and button can be scrolled to, and is big enough for a finger.
    await expect(page.locator('#bench-page-weapons .bench-card')).toHaveCount(WEAPON_IDS.length);
    for (const control of [...(await page.locator('#bench-page-weapons .bench-card').all()), ...(await bench(page).getByRole('button').all())]) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }

    // For every weapon, no words are cut off, run into each other, or leave their card.
    const spills: string[] = [];
    for (const weapon of WEAPON_IDS) {
      await page.locator(`#bench-page-weapons .bench-card[data-weapon="${weapon}"]`).tap();
      spills.push(...(await page.evaluate((id) => {
        const cut = (el: Element) => el.scrollWidth > el.clientWidth + 1;
        const long = [...document.querySelectorAll(`[data-weapon="${id}"] .bench-card__name, .bench-show, .bench-show__name, .bench-show__does, .bench-piece__name`)].filter(cut).map((el) => `${id} cut off: ${el.className} ${el.textContent}`);
        const parts = [...document.querySelectorAll('.bench-show__head, .bench-show__picture, .bench-piece, .bench-show__button')].map((el) => ({ name: el.className, r: el.getBoundingClientRect() }));
        const over = parts.flatMap((a, i) => parts.slice(i + 1).filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1).map((b) => `${id}: ${a.name} on ${b.name}`));
        return [...long, ...over];
      }, weapon)));
    }
    expect(spills).toEqual([]);
    await page.locator('#bench-page-weapons .bench-card[data-weapon="banana"]').tap();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/bench-collecting-${width}x${height}.png` });
    await page.locator('#bench-page-weapons .bench-card[data-weapon="laser"]').tap();
    await bench(page).getByRole('button', { name: 'Laser cannon: Build it!' }).tap();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/bench-built-${width}x${height}.png` });
    await bench(page).getByRole('button', { name: 'Laser cannon: Fit it' }).tap();
    await expect(page.locator('.mount').first()).toBeVisible();
  });
}
