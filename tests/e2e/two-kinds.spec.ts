/** Two kinds of weapon at most, what each is good against, and who's waiting in each level. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { demoBuild, type Build } from '../../shared/build.ts';
import { LEVELS } from '../../shared/level/levels.ts';
import { isBuilt } from '../../shared/level/registry.ts';
import { GUNS, PART_IDS } from '../../shared/parts.ts';
import { choosePlayer, closeDevices } from './devices.ts';
import { pickLevel } from './map.ts';
import { tapTheWire } from './wire.ts';

const SIZES = [['iPad', 1194, 834], ['iPhone', 844, 390]] as const;
const shot = (name: string) => `${process.env.SHOTS ?? 'test-results'}/${name}.png`;
const armed = (): Build => ({ ...demoBuild(), parts: { ...demoBuild().parts, bonnet: 'laser' } });

test.afterEach(closeDevices);

/**
 * Player 3's garage with every part in it and a cannon and a laser cannon on
 * the car. The page is told so as if by the server, so no save has to have them.
 */
async function fullGarage(browser: Browser, width: number, height: number, build = armed()): Promise<{ page: Page; close(): Promise<void> }> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  const page = await context.newPage();
  const wire = await tapTheWire(page);
  await page.goto('/');
  await choosePlayer(page, 'Player 3');
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('button', { name: 'Go and explore' })).toBeVisible();
  await wire.hears((m) => m.t === 'profile');
  const heard = wire.allHeard().filter((m) => m.t === 'profile').at(-1)!;
  const builds = { ...heard.profile.builds, car: build };
  // Nothing finished, whatever the tests before this one did: the map starts at Green Hills.
  wire.tell({ t: 'profile', profile: { ...heard.profile, foundParts: [...PART_IDS], finishedLevels: [], difficulty: 'medium', build, builds } });
  await expect(page.locator('.part[data-mount="bonnet"].part--laser')).toHaveCount(1);
  return { page, close: () => context.close() };
}

for (const [name, width, height] of SIZES) {
  test(`on the ${name}, a third kind of weapon says why it won't go, and offers what will`, async ({ browser }) => {
    const { page, close } = await fullGarage(browser, width, height);
    await expect(page.locator('.part-tile.is-on')).toHaveCount(2);
    await page.getByRole('button', { name: 'Go to weapons' }).click();
    await page.getByRole('button', { name: /^Pie Thrower:.*Strong against armoured robots, weak against jumpers$/ }).click();
    const hint = page.locator('.garage__hint');
    await expect(hint).toHaveText('Two kinds of weapon at a time. Swap one, or take one off.');
    await expect(hint).toHaveAttribute('aria-live', 'polite');
    // Not the rear deck: that would leave three kinds on.
    await expect(page.locator('.mount')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Fit the pie thrower to the rear deck' })).toHaveCount(0);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot(`two-kinds-${name}`) });

    const off = page.getByRole('button', { name: 'Take the laser cannon off' });
    const box = (await off.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await off.click();
    await expect(page.locator('.part--laser')).toHaveCount(0);
    await expect(hint).toHaveText('Tap a spot to fit the pie thrower');
    await expect(page.locator('.part-tile[data-part="pie"]')).toBeFocused();
    await page.getByRole('button', { name: 'Fit the pie thrower to the rear deck' }).click();
    await expect(page.locator('.part[data-mount="rearDeck"].part--pie')).toHaveCount(1);
    await expect(page.locator('.part[data-mount="cabinRoof"].part--cannon')).toHaveCount(1);
    await close();
  });

  test(`on the ${name}, a third kind can take the place of one that is on`, async ({ browser }) => {
    const { page, close } = await fullGarage(browser, width, height);
    // Nothing to swap with on the nose.
    await page.getByRole('button', { name: /^Big Punch:/ }).click();
    await expect(page.locator('.garage__hint')).toHaveText('Two kinds of weapon at a time. Take one off first.');
    await expect(page.locator('.mount')).toHaveCount(0);
    await page.getByRole('button', { name: /^Banana Boomerang:/ }).click();
    await page.getByRole('button', { name: 'Fit the banana boomerang to the bonnet' }).click();
    await expect(page.locator('.part[data-mount="bonnet"].part--banana')).toHaveCount(1);
    await expect(page.locator('.garage__take-off')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Paint' })).toBeVisible();
    await close();
  });

  test(`on the ${name}, every part in a full tray can be reached, and its words fit`, async ({ browser }) => {
    const { page, close } = await fullGarage(browser, width, height);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot(`tray-parts-${name}`) });
    const weapons = page.getByRole('button', { name: 'Go to weapons' });
    await weapons.click();
    await expect(weapons).toHaveAttribute('aria-current', 'true');
    await page.waitForTimeout(600);
    await page.screenshot({ path: shot(`tray-weapons-${name}`) });
    for (const part of GUNS) {
      const tile = page.locator(`.part-tile[data-part="${part}"]`);
      await tile.scrollIntoViewIfNeeded();
      const { size, spills } = await tile.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const words = [...el.querySelectorAll('.part-tile__name, .strength')].map((word) => {
          const range = document.createRange();
          range.selectNodeContents(word);
          return range.getBoundingClientRect();
        });
        const out = words.some((w) => w.left < box.left || w.right > box.right || w.top < box.top || w.bottom > box.bottom);
        return { size: Math.min(box.width, box.height), spills: out };
      });
      expect(size, part).toBeGreaterThanOrEqual(44);
      expect(spills, `${part}'s words spill out of its tile`).toBe(false);
    }
    await page.getByRole('button', { name: 'Go to parts' }).click();
    await expect(page.getByRole('button', { name: /^Cabin:/ })).toBeInViewport();
    await close();
  });

  test(`on the ${name}, the map says who is waiting in each level`, async ({ browser }) => {
    const { page, close } = await fullGarage(browser, width, height);
    await page.getByRole('button', { name: 'Go and explore' }).click();
    await expect(page.locator('.stop.is-newest')).toBeFocused();
    await expect(page.locator('.map__look')).toContainText('chargers');
    await expect(page.locator('.map')).toHaveClass(/is-settled/);
    await page.screenshot({ path: shot(`map-look-${name}`) });
    const button = page.getByRole('button', { name: 'Robots in each level' });
    await button.click();
    const box = page.getByRole('dialog', { name: "Who's waiting?" });
    await expect(box.getByRole('listitem')).toHaveCount(4);
    await expect(box).toContainText('Green Hills');
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot(`line-up-${name}`) });
    // Back past the first level is World 2, its last built level first, and then the bosses.
    for (const { name: level } of LEVELS.filter(({ id, world }) => world === 2 && isBuilt(id)).reverse()) {
      await box.getByRole('button', { name: 'Level before' }).click();
      await expect(box).toContainText(level);
    }
    await page.keyboard.press('ArrowLeft');
    await expect(box).toContainText('Every weapon hurts Big Grudge the same.');
    await page.keyboard.press('ArrowLeft');
    await expect(box).toContainText('Every weapon hurts Clankosaurus the same.');
    await page.screenshot({ path: shot(`line-up-boss-${name}`) });
    await page.keyboard.press('ArrowLeft');
    await expect(box.getByRole('img', { name: 'Moltworm' })).toBeVisible();
    await page.screenshot({ path: shot(`line-up-volcano-${name}`) });
    const inside = (await box.boundingBox())!;
    expect(inside.y).toBeGreaterThanOrEqual(0);
    expect(inside.y + inside.height).toBeLessThanOrEqual(height);
    await page.keyboard.press('Escape');
    await expect(box).toBeHidden();
    await expect(button).toBeFocused();
    await close();
  });
}

test('the first weak hit in a level says to try another weapon', async ({ browser }) => {
  const errors: string[] = [];
  const launcher = armed();
  launcher.parts.cabinRoof = 'launcher';
  const { page, close } = await fullGarage(browser, 1194, 834, launcher);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Fire' })).toBeVisible();
  await page.keyboard.down('KeyF');
  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('That weapon is weak against chargers. Try another in the garage!')).toBeVisible({ timeout: 20_000 });
  expect(errors).toEqual([]);
  await close();
});
