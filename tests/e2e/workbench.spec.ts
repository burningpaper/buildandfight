import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { CACHES } from '../../shared/level/caches.ts';
import type { ProfileId } from '../../shared/profile.ts';
import { WEAPONS, type WeaponId } from '../../shared/pieces.ts';
import { choosePlayer, closeDevices } from './devices.ts';
import { PretendPlayer, startingBuild } from './pretendPlayer.ts';
import { tapTheWire } from './wire.ts';

/** Every size it has to fit: two iPads, then phones, down to a zoomed-in one. */
const SIZES = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;
const SHOTS = process.env.SHOTS ?? 'test-results';

const opened: BrowserContext[] = [];
test.afterEach(async () => {
  await closeDevices();
  await Promise.all(opened.splice(0).map((context) => context.close()));
});

/** A new game, with this many pieces of each weapon found. */
async function newGameWith(baseURL: string, profile: ProfileId, pieces: Partial<Record<WeaponId, number>>): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, profile);
  player.say({ t: 'startOver', players: [profile] });
  await player.hears((m) => m.t === 'startOverDone' && m.ok);
  player.leave();
  await findMore(baseURL, profile, pieces);
}

async function findMore(baseURL: string, profile: ProfileId, pieces: Partial<Record<WeaponId, number>>): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, profile);
  const wanted = Object.entries(pieces).flatMap(([weapon, count]) => WEAPONS[weapon as WeaponId].slice(0, count));
  for (const piece of wanted) {
    const { id } = CACHES.find((cache) => cache.piece === piece)!;
    player.say({ t: 'openCache', cacheId: id });
    await player.hears((m) => m.t === 'collection' && m.collection.foundPieces.includes(piece));
  }
  player.leave();
}

async function garage(browser: Browser, [width, height]: readonly [number, number] = SIZES[0], player = 'Player 1'): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  opened.push(context);
  const page = await context.newPage();
  await intoGarage(page, player);
  return page;
}

async function intoGarage(page: Page, player = 'Player 1'): Promise<void> {
  await page.goto('/');
  await choosePlayer(page, player);
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
}

const bench = (page: Page) => page.getByRole('dialog', { name: 'Workbench' });
const card = (page: Page, weapon: string) => bench(page).getByRole('region', { name: weapon });

test.beforeEach(({ baseURL }) => startingBuild(baseURL!));

test('pieces fill in a weapon, and a full set builds it, for good', async ({ browser, baseURL }) => {
  await newGameWith(baseURL!, 'p1', { laser: 3 });
  const page = await garage(browser);
  await expect(page.locator('.garage__found')).toHaveText('You have 7 of 22');
  await expect(page.getByRole('button', { name: 'Laser cannon, 3 of 4 pieces found. Open the workbench' })).toHaveText(/Build it\s*3 of 4/);
  await page.getByRole('button', { name: 'Workbench. 3 new pieces!' }).click();

  const laser = card(page, 'Laser cannon');
  await expect(laser.getByRole('listitem')).toHaveText(['Battery', 'Mirror', 'Lens', /Missing piece\. Look in Frozen Peak/]);
  await expect(card(page, 'Rocket launcher').locator('.is-missing')).toHaveCount(5);
  // Marked aria-disabled, so Playwright won't tap it unless told; a finger can.
  await laser.getByRole('button').click({ force: true });
  await expect(bench(page).getByRole('status')).toHaveText('1 more piece to find. Look in Frozen Peak.');

  // The last one turns up while they look (found on another device).
  await findMore(baseURL!, 'p1', { laser: 4 });
  await expect(laser.getByRole('listitem')).toHaveText(['Battery', 'Mirror', 'Lens', 'Barrel']);
  await laser.getByRole('button', { name: 'Laser cannon: Build it!' }).click();
  await expect(bench(page).getByRole('status')).toHaveText('You built the laser cannon!');
  await laser.getByRole('button', { name: 'Laser cannon: Fit it' }).click();

  await expect(bench(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Laser cannon, just found:/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.garage__found')).toHaveText('You have 8 of 22');
  await page.getByRole('button', { name: 'Fit the laser cannon to the bonnet' }).click();
  await expect(page.locator('.part[data-mount="bonnet"].part--laser')).toHaveCount(1);
  await page.waitForTimeout(800); // the garage batches saves for a moment

  await intoGarage(page);
  await expect(page.locator('.part[data-mount="bonnet"].part--laser')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Workbench', exact: true })).toBeVisible();
});

test('the button counts pieces only until they have been looked at', async ({ browser, baseURL }) => {
  await newGameWith(baseURL!, 'p1', { launcher: 1 });
  const page = await garage(browser);
  await page.getByRole('button', { name: 'Workbench. 1 new piece!' }).click();
  await page.keyboard.press('Escape');
  const button = page.getByRole('button', { name: 'Workbench', exact: true });
  await expect(button).toBeFocused();
  await intoGarage(page);
  await expect(button).toBeVisible();
  await findMore(baseURL!, 'p1', { laser: 4 });
  await expect(page.getByRole('button', { name: 'Workbench. You can build the laser cannon!' })).toBeVisible();
});

test('a weapon in the tray that is not built opens the workbench, by keyboard too', async ({ browser, baseURL }) => {
  await newGameWith(baseURL!, 'p1', {});
  const page = await garage(browser);
  await page.getByRole('button', { name: /^Rocket launcher, 0 of 5/ }).focus();
  await page.keyboard.press('Enter');
  await expect(card(page, 'Rocket launcher').getByRole('button')).toBeFocused();
  // Tab stays in the dialog: close, laser, launcher, and round again.
  await page.keyboard.press('Tab');
  await expect(bench(page).getByRole('button', { name: 'Close the workbench' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(bench(page)).toHaveCount(0);
});

test('with the Wi-Fi gone it says so, and it can be tried again', async ({ browser, baseURL }) => {
  await newGameWith(baseURL!, 'p1', { laser: 4 });
  const page = await garage(browser);
  const wire = await tapTheWire(page);
  await intoGarage(page);
  await page.getByRole('button', { name: /^Workbench/ }).click();
  await wire.cut();
  const build = bench(page).getByRole('button', { name: 'Laser cannon: Build it!' });
  await build.click();
  await expect(bench(page).getByRole('status')).toHaveText(/That didn't work/);
  wire.mend();
  // Whichever comes first, the first tap getting through late or a second one, builds it once.
  await expect(bench(page).getByRole('status')).toHaveText('You built the laser cannon!', { timeout: 15_000 });
});

test('an answer that never comes is not waited for for ever', async ({ browser, baseURL }) => {
  await newGameWith(baseURL!, 'p1', { laser: 4 });
  const page = await garage(browser);
  const wire = await tapTheWire(page);
  await intoGarage(page);
  await page.getByRole('button', { name: /^Workbench/ }).click();
  wire.lose('buildWeapon');
  await bench(page).getByRole('button', { name: 'Laser cannon: Build it!' }).click();
  await expect(bench(page).getByRole('button', { name: 'Laser cannon: Building…' })).toBeVisible();
  await expect(bench(page).getByRole('status')).toHaveText(/That didn't work/, { timeout: 12_000 });
  await bench(page).getByRole('button', { name: 'Laser cannon: Build it!' }).click();
  await expect(bench(page).getByRole('status')).toHaveText('You built the laser cannon!');
});

test('the map marks each level that hides a piece, and which are found', async ({ browser, baseURL }) => {
  await newGameWith(baseURL!, 'p1', { laser: 1 });
  for (const size of SIZES) {
    const page = await garage(browser, size);
    await page.getByRole('button', { name: 'Go and explore' }).click();
    await expect(page.getByRole('button', { name: /^Level 1, Green Hills\..*You found the weapon piece here\./ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Level 5, Train Yard\..*A weapon piece is hidden here\./ })).toBeVisible();
    await expect(page.locator('.stop__piece')).toHaveCount(9);
    await expect(page.locator('.stop__piece.is-found')).toHaveCount(1);
    await expect(page.locator('[data-level="moon-base"] .stop__piece')).toHaveCount(0);
    await expect(page.locator('.map')).toHaveClass(/is-settled/);
    for (const marker of await page.locator('.stop__piece').all()) await expect(marker).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `${SHOTS}/bench-map-${size.join('x')}.png` });
    // One player, one device: the next screen can't have them until this one is gone.
    await page.close();
  }
});

/** And two more phones, whose buttons share a small stage with the vehicle. */
for (const size of [...SIZES, [838, 319], [765, 264]] as const) {
  const [width, height] = size;
  test(`at ${width} x ${height} the button and the whole bench can be reached and tapped`, async ({ browser, baseURL }) => {
    await newGameWith(baseURL!, 'p1', { laser: 4, launcher: 2 });
    const page = await garage(browser, size);
    await page.getByRole('button', { name: /^Cannon:/ }).tap();
    // Every button and spot on the stage is itself on top where a finger lands.
    const covered = await page.locator('.mount, .garage__tools button, .body-switch__option').evaluateAll((all) =>
      all.filter((el) => {
        const { left, top, width: w, height: h } = el.getBoundingClientRect();
        return !el.contains(document.elementFromPoint(left + w / 2, top + h / 2));
      }).map((el) => el.className),
    );
    await page.screenshot({ path: `${SHOTS}/bench-garage-${width}x${height}.png` });
    expect(covered).toEqual([]);
    const button = page.getByRole('button', { name: /^Workbench/ });
    expect(Math.min(...Object.values((await button.boundingBox())!).slice(2))).toBeGreaterThanOrEqual(44);
    await button.tap();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SHOTS}/bench-${width}x${height}.png` });
    for (const control of await bench(page).getByRole('button').all()) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
    // No words run into each other or out of their card.
    const spills = await page.locator('.bench-card').evaluateAll((cards) =>
      cards.flatMap((el) => {
        const edge = el.getBoundingClientRect();
        const boxes = [...el.querySelectorAll('.bench-piece, .bench-card__weapon, .bench-card__head, .bench-card__button')].map((b) => ({ name: b.className, r: b.getBoundingClientRect() }));
        const out = [...el.querySelectorAll('.bench-piece__words, .bench-piece img')].filter((b) => {
          const r = b.getBoundingClientRect();
          const cell = b.closest('.bench-piece')!.getBoundingClientRect();
          return r.left < cell.left - 1 || r.right > cell.right + 1 || r.top < edge.top || r.bottom > edge.bottom;
        });
        const over = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1).map((b) => `${a.name} on ${b.name}`));
        return [...out.map((b) => `out: ${b.textContent}`), ...over];
      }),
    );
    expect(spills).toEqual([]);
    await bench(page).getByRole('button', { name: 'Laser cannon: Build it!' }).tap();
    await bench(page).getByRole('button', { name: 'Laser cannon: Fit it' }).tap();
    await expect(page.locator('.mount').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/bench-fit-${width}x${height}.png` });
  });
}
