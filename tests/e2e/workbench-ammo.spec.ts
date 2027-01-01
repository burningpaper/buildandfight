/** The Ammo page of the workbench, and the gauges in the garage (Stage 149). */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { CHARGE_SHOTS, RELOADS, ammoPartsOf, shotsLeft, type WeaponAmmo } from '../../shared/ammo.ts';
import type { Build } from '../../shared/build.ts';
import { WEAPONS, WEAPON_IDS, type WeaponId } from '../../shared/pieces.ts';
import type { Profile } from '../../shared/profile.ts';
import { closeDevices } from './devices.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { chooseSaved, deleteSavedPlayers, savedPlayer, type SavedPlayer } from './savedPlayer.ts';
import { tapTheWire } from './wire.ts';

/** The smallest iPhone, two more, a zoomed-in one, and two iPads. */
const SIZES = [[568, 320], [667, 375], [844, 390], [637, 220], [1024, 768], [1194, 834]] as const;
const SHOTS = process.env.SHOTS ?? 'test-results';

const opened: BrowserContext[] = [];
test.afterEach(async ({ baseURL }) => {
  await closeDevices();
  await Promise.all(opened.splice(0).map((context) => context.close()));
  await deleteSavedPlayers(baseURL!);
});

const holding = (left: number, reloads = 0): WeaponAmmo => ({ made: 1, reloads, left });
const partsFor = (weapon: WeaponId, n = 1) => Object.fromEntries(ammoPartsOf(weapon).map((part) => [part, n]));
const carWith = (roof: WeaponId, bonnet?: WeaponId): Build => ({ parts: { middle: 'cabin', cabinRoof: roof, ...(bonnet ? { bonnet } : {}), rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} });

/** Somebody who has built these, each this full, with the first two on their car. */
function owner(ammo: Partial<Record<WeaponId, WeaponAmmo>>, save: Partial<Profile> = {}): Promise<SavedPlayer> {
  const built = Object.keys(ammo) as WeaponId[];
  const build = carWith(built[0]!, built[1]);
  return savedPlayer({ foundParts: built, foundPieces: built.flatMap((id) => WEAPONS[id]), ammo, build, builds: { car: build }, ...save });
}

async function garage(browser: Browser, player: SavedPlayer, [width, height]: readonly [number, number] = [1194, 834]): Promise<Page> {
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
const tab = (page: Page, name: string) => bench(page).getByRole('tab', { name });
const ammoPage = (page: Page) => bench(page).getByRole('tabpanel', { name: 'Ammo' });
const shown = (page: Page, weapon: string) => ammoPage(page).getByRole('region', { name: weapon });
const card = (page: Page, weapon: string) => ammoPage(page).getByRole('radio', { name: new RegExp(`^${weapon},`) });
const says = (page: Page) => bench(page).getByRole('status');
const openBench = (page: Page) => page.getByRole('button', { name: /^Workbench/ }).click();

test('an empty weapon: two parts make ammo, it goes in with Reload, and that is saved', async ({ browser, baseURL }) => {
  const player = await owner({ laser: holding(0) }, { ammoParts: { 'laser-ammo-1': 2, 'laser-ammo-2': 1 } });
  const page = await garage(browser, player);
  await expect(page.getByRole('button', { name: /^Laser cannon:.*On your vehicle\. Empty$/ })).toBeVisible();
  await expect(page.locator('.fitted-gauge')).toHaveText('Empty');
  await page.getByRole('button', { name: 'Workbench. You can make ammo for the laser cannon!' }).click();

  const laser = shown(page, 'Laser cannon');
  await expect(tab(page, 'Ammo')).toHaveAttribute('aria-selected', 'true');
  await expect(laser.getByRole('listitem')).toHaveText([/2 of Red ruby/, /1 of Jar of sparks/]);
  await expect(laser.getByRole('img', { name: 'Empty' })).toBeVisible();
  await expect(laser.getByRole('img', { name: '5 reloads left' })).toBeVisible();
  // Not yet: there's no ammo made.
  await laser.getByRole('button', { name: 'Reload' }).click({ force: true });
  await expect(says(page)).toHaveText('Make the ammo first!');

  await laser.getByRole('button', { name: 'Make ammo' }).click();
  await expect(says(page)).toHaveText('You made laser juice! Now hit Reload.');
  await expect(laser.getByRole('listitem')).toHaveText([/1 of Red ruby/, /Still to find: Jar of sparks/]);
  await expect(laser.getByRole('button', { name: 'Reload' })).toBeFocused();
  await expect(laser.getByText('Ready to reload!')).toBeVisible();
  await laser.getByRole('button', { name: 'Reload' }).click();
  await expect(says(page)).toHaveText('The laser cannon is reloaded!');
  await expect(laser.getByRole('img', { name: `${CHARGE_SHOTS.laser} shots left` })).toBeVisible();
  await expect(laser.getByRole('img', { name: '4 reloads left' })).toBeVisible();
  await expect(laser.getByText("It's full!")).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(bench(page)).toHaveCount(0);
  await expect(page.locator('.fitted-gauge')).toHaveText(`${CHARGE_SHOTS.laser} shots`);
  await expect(page.getByRole('button', { name: /^Workbench/ })).toBeFocused();
  // The server has it too.
  const elsewhere = await PretendPlayer.connect(baseURL!, player.id);
  const heard = await elsewhere.hears((m) => m.t === 'profile');
  elsewhere.leave();
  expect(heard.t === 'profile' && heard.profile.ammo.laser).toEqual({ made: 1, reloads: 1, left: 1 });
});

test('the fifth reload is the last: it glows red, and there is no sixth', async ({ browser }) => {
  const player = await owner({ pie: holding(0.5, RELOADS - 1) }, { charges: { pie: 2 } });
  const page = await garage(browser, player);
  await page.getByRole('button', { name: 'Workbench. You can reload the pie thrower!' }).click();
  const pie = shown(page, 'Pie Thrower');
  await expect(pie.getByRole('img', { name: '1 reload left' })).toBeVisible();
  await expect(pie).not.toHaveClass(/is-last/);
  await pie.getByRole('button', { name: 'Reload' }).click();
  await expect(says(page)).toHaveText("Reloaded! That's the last time, so make it count.");
  await expect(pie).toHaveClass(/is-last/);
  // Loaded on top of what was left, so nothing is wasted.
  const oneAndAHalf = shotsLeft('pie', holding(1.5, RELOADS));
  await expect(pie.getByRole('img', { name: `${oneAndAHalf} shots left. Last ammo, then it's ruined` })).toBeVisible();
  await expect(pie.getByText(/^Worn out: fire the last of it and it's ruined/)).toBeVisible();
  await pie.getByRole('button', { name: 'Reload' }).click({ force: true });
  await expect(says(page)).toHaveText(/^Worn out/);
  await expect(pie.getByText('×1')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.fitted-gauge .is-last')).toHaveCount(1);
  await expect(page.getByRole('button', { name: new RegExp(`^Pie Thrower:.*${oneAndAHalf} shots left\\. Last ammo, then it's ruined$`) })).toBeVisible();
  // The cannon never runs out, so it has no gauge.
  await expect(page.locator('.part-tile[data-part="cannon"] .ammo-gauge')).toHaveCount(0);
});

test('what is missing is a dark shape, and tapping says what to find', async ({ browser }) => {
  const page = await garage(browser, await owner({ laser: holding(0), snowman: holding(1) }, { ammoParts: { 'laser-ammo-2': 1 } }));
  await openBench(page);
  const laser = shown(page, 'Laser cannon');
  await expect(laser.locator('.ammo-part.is-missing')).toHaveText(/\?.*Red ruby/s);
  await expect(laser.getByText('Find a red ruby in the blue boxes.')).toBeVisible();
  await laser.getByRole('button', { name: 'Make ammo' }).click({ force: true });
  await expect(says(page)).toHaveText('Find a red ruby in the blue boxes.');
  await ammoPage(page).locator('.bench-card', { hasText: 'Snowman Maker' }).tap();
  await shown(page, 'Snowman Maker').getByRole('button', { name: 'Reload' }).click({ force: true });
  await expect(says(page)).toHaveText("It's full!");
});

test('with nothing built it says what to do first', async ({ browser }) => {
  const page = await garage(browser, await savedPlayer({}));
  await openBench(page);
  await expect(tab(page, 'Weapons')).toHaveAttribute('aria-selected', 'true');
  await tab(page, 'Ammo').tap();
  await expect(ammoPage(page).getByRole('heading', { name: 'Build a weapon first!' })).toBeVisible();
  await ammoPage(page).getByRole('button', { name: 'See the weapons' }).tap();
  await expect(tab(page, 'Weapons')).toHaveAttribute('aria-selected', 'true');
  await expect(bench(page).getByRole('tabpanel')).toHaveAccessibleName('Weapons');
});

test('all of it works by keyboard', async ({ browser }) => {
  const page = await garage(browser, await owner({ laser: holding(0), pie: holding(0.5) }, { ammoParts: partsFor('laser'), charges: { pie: 1 } }));
  await page.getByRole('button', { name: /^Workbench/ }).focus();
  await page.keyboard.press('Enter');
  await expect(shown(page, 'Laser cannon').getByRole('button', { name: 'Make ammo' })).toBeFocused();
  // Round the dialog: Reload, the tabs (one stop), close, the list (one stop), and back.
  await page.keyboard.press('Tab');
  await expect(shown(page, 'Laser cannon').getByRole('button', { name: 'Reload' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(tab(page, 'Ammo')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'Weapons')).toBeFocused();
  await expect(bench(page).getByRole('tabpanel')).toHaveAccessibleName(/^Weapons/);
  // Nothing on the page that's away can be reached.
  await page.keyboard.press('Shift+Tab');
  await expect(bench(page).locator('.bench-show__button')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Ammo')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(bench(page).getByRole('button', { name: 'Close the workbench' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card(page, 'Laser cannon')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(card(page, 'Pie Thrower')).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(says(page)).toHaveText('The pie thrower is reloaded!');
  await page.keyboard.press('Escape');
  await expect(bench(page)).toHaveCount(0);
});

test('an answer that never comes is not waited for for ever, and a second tap loads only one', async ({ browser }) => {
  const player = await owner({ laser: holding(0) }, { charges: { laser: 2 } });
  const page = await garage(browser, player);
  const wire = await tapTheWire(page);
  await intoGarage(page, player);
  await openBench(page);
  wire.lose('reload');
  const laser = shown(page, 'Laser cannon');
  await laser.getByRole('button', { name: 'Reload' }).click();
  await expect(laser.getByRole('button', { name: 'Loading…' })).toBeVisible();
  await expect(says(page)).toHaveText(/That didn't work/, { timeout: 12_000 });
  await laser.getByRole('button', { name: 'Reload' }).click();
  await expect(says(page)).toHaveText('The laser cannon is reloaded!');
  await expect(laser.getByText('×1')).toBeVisible();
  await expect(laser.getByRole('img', { name: '4 reloads left' })).toBeVisible();
});

/** Names of whatever is cut off, or lies over something else. */
const spills = (page: Page) =>
  page.evaluate(() => {
    const seen = (el: Element) => el.getClientRects().length > 0;
    const cut = [...document.querySelectorAll('.bench__says, .bench__tab, .ammo-show, .ammo-show .bench-show__name, .ammo-part__name, .ammo-button, .ammo-step, .ammo-card, .ammo-card .bench-card__name, .ammo-pips, .ammo-show__gauge, .ammo-rules')]
      .filter((el) => seen(el) && el.scrollWidth > el.clientWidth + 1)
      .map((el) => `cut off: ${el.className} ${el.textContent?.trim()}`);
    // Each group on its own: what's scrolled out of sight isn't over what's above it.
    const groups = ['.bench__title, .bench__tabs, .bench__says, .bench__close', '.ammo-show .bench-show__name, .ammo-show__gauge, .ammo-pips, .ammo-part__name, .ammo-part__picture, .ammo-box__picture, .ammo-button, .ammo-steps__arrow, .ammo-show__advice, .ammo-show__picture', '.ammo-card, .ammo-rules'];
    const over = groups.flatMap((group) => {
      const boxes = [...document.querySelectorAll(group)].filter(seen).map((el) => ({ name: el.className, r: el.getBoundingClientRect() }));
      return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1).map((b) => `${a.name} on ${b.name}`));
    });
    // In the tray, a gauge keeps off the words beside it.
    const tray = [...document.querySelectorAll('.part-tile--weapon')].filter((tile) => {
      const [foot, match] = ['.part-tile__ammo', '.part-tile__match'].map((part) => tile.querySelector(part)!.getBoundingClientRect());
      return foot!.width > 0 && foot!.right > match!.left && foot!.bottom > match!.top;
    }).map((tile) => `gauge on words: ${(tile as HTMLElement).dataset.part}`);
    return [...cut, ...over, ...tray];
  });

for (const size of SIZES) {
  const [width, height] = size;
  test(`at ${width} x ${height} the gauges and the whole Ammo page fit, and can be tapped`, async ({ browser }) => {
    const all = Object.fromEntries(WEAPON_IDS.map((id) => [id, holding(0.6, 2)]));
    const ammo = { ...all, laser: holding(0, 2), quack: holding(0.7, RELOADS), banana: holding(1.4, 1), pie: holding(0.2) };
    const aboard = carWith('laser', 'banana');
    const player = await owner(ammo, { build: aboard, builds: { car: aboard }, ammoParts: { ...partsFor('laser', 3), 'plunger-ammo-1': 12, ...partsFor('boombox', 1) }, charges: { boombox: 1, popcorn: 2 } });
    const page = await garage(browser, player, size);
    await expect(page.locator('.fitted-gauge')).toHaveCount(2);
    await page.waitForTimeout(700); // the screen comes in
    await page.screenshot({ path: `${SHOTS}/ammo-garage-${width}x${height}.png` });
    await page.locator('.part-tile[data-part="laser"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ammo-aboard-${width}x${height}.png` });
    await page.locator('.part-tile[data-part="quack"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ammo-tray-${width}x${height}.png` });

    await page.getByRole('button', { name: /^Workbench/ }).tap();
    await page.waitForTimeout(900);
    await expect(shown(page, 'Laser cannon')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/ammo-empty-${width}x${height}.png` });
    for (const control of [...(await tab(page, '').all()), ...(await ammoPage(page).locator('.bench-card').all()), ...(await bench(page).getByRole('button').all())]) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }

    const found: string[] = [];
    for (const weapon of WEAPON_IDS) {
      await ammoPage(page).locator(`.bench-card[data-weapon="${weapon}"]`).tap();
      found.push(...(await spills(page)).map((spill) => `${weapon}: ${spill}`));
      // On all but the zoomed-in phone, both steps show without any scrolling.
      if (height > 300) await expect(ammoPage(page).getByRole('button', { name: 'Reload' })).toBeInViewport({ ratio: 1 });
      if (['quack', 'plunger', 'boombox'].includes(weapon)) await page.screenshot({ path: `${SHOTS}/ammo-${weapon}-${width}x${height}.png` });
    }
    expect(found).toEqual([]);
    await ammoPage(page).locator('.bench-card[data-weapon="laser"]').tap();
    await shown(page, 'Laser cannon').getByRole('button', { name: 'Make ammo' }).tap();
    await expect(says(page)).toHaveText(/^You made/);
    await shown(page, 'Laser cannon').getByRole('button', { name: 'Reload' }).tap();
    await expect(says(page)).toHaveText(/is reloaded!$/);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/ammo-reloaded-${width}x${height}.png` });
    expect((await spills(page))).toEqual([]);
  });
}

test('a phone with nothing built, and one weapon on an iPad', async ({ browser }) => {
  for (const size of [[568, 320], [1194, 834]] as const) {
    const nothing = await garage(browser, await savedPlayer({}), size);
    await openBench(nothing);
    await tab(nothing, 'Ammo').tap();
    await nothing.waitForTimeout(500);
    await nothing.screenshot({ path: `${SHOTS}/ammo-none-${size.join('x')}.png` });
    await expect(ammoPage(nothing).getByRole('button', { name: 'See the weapons' })).toBeInViewport({ ratio: 1 });
    await nothing.close();
    const one = await garage(browser, await owner({ laser: holding(0.6) }), size);
    await openBench(one);
    await tab(one, 'Ammo').tap();
    await one.waitForTimeout(500);
    await one.screenshot({ path: `${SHOTS}/ammo-one-${size.join('x')}.png` });
    await one.close();
  }
});

test('on the smallest phone, the gauges at the back and on the nose keep clear of the edge and the buttons', async ({ browser }) => {
  const build: Build = { parts: { middle: 'cabin', back: 'quack', nose: 'punch', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
  const player = await owner({ quack: holding(1, RELOADS), punch: holding(1, RELOADS) }, { foundParts: ['quack', 'punch', 'walker'], build, builds: { car: build } });
  const page = await garage(browser, player, [568, 320]);
  await expect(page.locator('.fitted-gauge')).toHaveCount(2);
  await expect(page.locator('.body-switch')).toBeVisible();
  await page.waitForTimeout(700); // the screen comes in
  const hidden = await page.evaluate(() => {
    const stage = document.querySelector('.garage__stage')!.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.body-switch, .garage__tools button')].map((el) => el.getBoundingClientRect());
    return [...document.querySelectorAll<HTMLElement>('.fitted-gauge')].filter((gauge) => {
      const r = gauge.getBoundingClientRect();
      const outside = r.left < stage.left || r.right > stage.right || r.bottom > stage.bottom;
      return outside || buttons.some((b) => r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom);
    }).map((gauge) => gauge.dataset.gauge);
  });
  expect(hidden).toEqual([]);
});
