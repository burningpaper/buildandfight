/** The walking robot: found, chosen, built on, and walking on both screens. */
import { expect, test, type Page } from '@playwright/test';
import { closeDevices, meet, openAs } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer, startingBuild } from './pretendPlayer.ts';

test.afterEach(closeDevices);

/** Player 1 opens the walker's chest. Playing there would take a test several minutes. */
async function openWalkerChest(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'openChest', chestId: 'walker-chest' });
  await player.hears((m) => m.t === 'collection' && m.collection.foundParts.includes('walker'));
  player.leave();
}

const body = (page: Page, name: RegExp | string) => page.getByRole('radio', { name });

// These run in order: the walker stays found once its chest is open.
test('is locked until its chest is opened, then says so and switches to it', async ({ browser, baseURL }) => {
  const page = await openAs(browser, 'Player 1');
  await page.getByRole('button', { name: 'Play alone' }).click();
  const locked = body(page, 'Walker, not found yet');
  await expect(locked).toHaveAttribute('aria-disabled', 'true');
  await locked.click({ force: true });
  await expect(page.locator('.garage__hint')).toHaveText('Find the walker in a chest in Dino Volcano');
  await expect(body(page, 'Car')).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await openWalkerChest(baseURL!);
  await expect(page.getByRole('dialog', { name: 'The walking robot!' })).toBeVisible();
  await page.getByRole('button', { name: 'Try it now' }).click();
  await expect(body(page, 'Walker')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.vehicle--walker')).toHaveCount(1);
});

test('takes a cannon but not wheels, and the car gets its wheels back', async ({ browser, baseURL }) => {
  await startingBuild(baseURL!);
  const page = await openAs(browser, 'Player 1');
  await page.getByRole('button', { name: 'Play alone' }).click();
  await body(page, 'Car').click();
  await expect(page.locator('.part[data-mount$="Axle"]')).toHaveCount(2);
  await body(page, 'Walker').click();
  await expect(page.locator('.part[data-mount$="Axle"]')).toHaveCount(0);

  await page.getByRole('button', { name: /^Wheel:/ }).click();
  await expect(page.locator('.mount')).toHaveCount(0);
  await expect(page.locator('.garage__hint')).toHaveText('Walkers have legs, not wheels');
  await page.getByRole('button', { name: /^Cannon:/ }).click();
  await page.getByRole('button', { name: 'Fit the cannon to the bonnet' }).click();
  await expect(page.locator('.part--cannon')).toHaveCount(2);

  await body(page, 'Walker').focus();
  await page.keyboard.press('ArrowRight');
  await expect(body(page, 'Car')).toBeFocused();
  await expect(page.locator('.part[data-mount$="Axle"]')).toHaveCount(2);
  await expect(page.locator('.part--cannon')).toHaveCount(2);
});

test('fits on a small phone, and its spots never overlap', async ({ browser }) => {
  const page = await openAs(browser, 'Player 1');
  await page.setViewportSize({ width: 667, height: 375 });
  await page.getByRole('button', { name: 'Play alone' }).click();
  await body(page, 'Walker').click();
  await page.getByRole('button', { name: /^Cannon:/ }).click();
  const boxes = await page.locator('.mount').evaluateAll((mounts) => mounts.map((m) => m.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes.length).toBeGreaterThan(2);
  const apart = (a: DOMRect, b: DOMRect) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => expect(apart(a, b), `spots ${i} and ${i + 1 + j}`).toBe(true)));
});

test('walks in a level, and the other player sees it', async ({ browser }, info) => {
  const { one, two } = await meet(browser);
  const errors: string[] = [];
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  await body(one, 'Walker').click();
  await expect(two.locator('.partner-strip .vehicle--walker')).toHaveCount(1);
  await expect(two.locator('.partner-strip__line')).toHaveText("They found the walking robot. You haven't yet.");
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await expect(two.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await pickLevel(one);
  await expect(one.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect(two.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await one.waitForTimeout(800);
  await one.keyboard.down('ArrowRight');
  await one.waitForTimeout(700);
  await two.screenshot({ path: info.outputPath('seen-by-player-2.png') });
  await one.waitForTimeout(500);
  await one.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});
