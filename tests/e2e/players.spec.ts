import { expect, test, type Page } from '@playwright/test';
import { closeDevices, newDevice, openAs } from './devices.ts';
import { PretendPlayer } from './pretendPlayer.ts';

test.afterEach(closeDevices);

const SCREENS = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;
const list = (page: Page) => page.getByLabel("Who's playing?");
const chosen = (page: Page) => list(page).evaluate((el: HTMLSelectElement) => el.selectedOptions[0]!.textContent);

async function makePlayer(page: Page, name: string, colour: string): Promise<void> {
  await list(page).selectOption({ label: 'New player…' });
  const box = page.getByRole('dialog', { name: 'New player' });
  await box.getByLabel('Name').fill(name);
  await box.getByText(colour, { exact: true }).click();
  await box.getByRole('button', { name: 'Make player' }).click();
}

/** Every pair of these that touch on screen. */
const overlaps = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) => {
    const boxes = all.filter((el) => el.checkVisibility()).map((el) => [el.className, el.getBoundingClientRect()] as const);
    return boxes.flatMap(([a, p], i) => boxes.slice(i + 1).flatMap(([b, q]) => (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1 ? [`${a} and ${b}`] : [])));
  });

test('a connection that never answers is given up by itself, and then the players are there', async ({ page }) => {
  let connections = 0;
  await page.routeWebSocket(/\/ws$/, (socket) => {
    connections++;
    // The first looks open, and nobody is there.
    if (connections > 1) socket.connectToServer();
  });
  await page.goto('/');
  await expect(list(page).locator('option', { hasText: 'Player 1' })).toBeAttached({ timeout: 15_000 });
  expect(connections).toBe(2);
});

test('makes a player, who is remembered here, can be changed, and can be deleted', async ({ page }) => {
  await page.goto('/');
  await expect(list(page).locator('option').last()).toHaveText('New player…');
  await makePlayer(page, 'player 1', 'Green');
  const box = page.getByRole('dialog', { name: 'New player' });
  await expect(box.getByRole('status')).toContainText('Somebody has that name already');
  await box.getByLabel('Name').fill('Mia');
  await box.getByLabel('Name').press('Enter');
  await expect(box).toBeHidden();
  await expect.poll(() => chosen(page)).toBe('Mia');

  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  await page.reload();
  await expect.poll(() => chosen(page)).toBe('Mia');

  await page.getByRole('button', { name: 'Change Mia' }).click();
  const change = page.getByRole('dialog', { name: 'Change Mia' });
  await expect(change.getByRole('radio', { name: 'Green' })).toBeChecked();
  await change.getByLabel('Name').fill('Mia Rose');
  await change.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => chosen(page)).toBe('Mia Rose');

  await page.getByRole('button', { name: 'Change Mia Rose' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Delete Mia Rose?' })).toBeVisible();
  await page.getByRole('button', { name: 'Hold to delete' }).dispatchEvent('pointerdown');
  await expect(list(page).locator('option', { hasText: 'Mia' })).toHaveCount(0);
});

test('somebody playing on another device can’t be picked until they stop', async ({ page, browser }) => {
  const first = await openAs(browser, 'Player 2');
  await page.goto('/');
  await list(page).selectOption({ label: 'Player 2' });
  await first.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByText('Player 2 is already playing on another device.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play alone' })).toBeDisabled();
  await first.getByRole('button', { name: 'Back to start' }).click();
  await expect(page.getByText('Player 2 is already playing')).toBeHidden();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
});

test('losing a player to another device while away goes back to the start, and says why', async ({ browser, baseURL }) => {
  const device = await newDevice(browser);
  await device.goto('/');
  await list(device).selectOption({ label: 'Player 3' });
  await device.getByRole('button', { name: 'Play alone' }).click();
  await expect(device.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  await device.context().setOffline(true);
  await device.goto('about:blank').catch(() => {});
  await device.context().setOffline(false);
  const other = await PretendPlayer.connect(baseURL!, 'p3');
  await device.goto('/');
  await expect(device.getByText('Player 3 is already playing on another device.')).toBeVisible();
  other.leave();
});

test('fits on every screen with twenty players and the longest names', async ({ page, baseURL }) => {
  const helper = await PretendPlayer.connect(baseURL!, 'p2');
  for (let n = 4; n <= 20; n++) helper.say({ t: 'newPlayer', name: `WWWWWWWWWWWWWW${n}`, colour: '#3d8bff' });
  await page.goto('/');
  await expect(list(page).locator('option')).toHaveCount(21, { timeout: 15_000 });
  await list(page).selectOption({ label: 'WWWWWWWWWWWWWW20' });
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    for (const control of await page.locator('.start button:visible, .start__list').all()) await expect(control, `${width} by ${height}`).toBeInViewport({ ratio: 1 });
    expect(await overlaps(page, '.start__title, .start__who, .start__play button, .start__over, .start .sound-button'), `${width} by ${height}`).toEqual([]);
  }
  await page.getByRole('button', { name: /^Change/ }).click();
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    for (const control of await page.locator('.player-form button, .player-form__name input, .player-form__colour, .difficulty__choice').all()) await expect(control, `box, ${width} by ${height}`).toBeInViewport({ ratio: 1 });
  }
  helper.leave();
});
