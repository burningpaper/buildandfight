import { expect, test, type Page } from '@playwright/test';
import { closeDevices, meet, newDevice, openAs } from './devices.ts';
import { onTheMap, pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { tapTheWire } from './wire.ts';

test.afterEach(closeDevices);

const SCREENS = [[1194, 834], [1024, 768], [956, 440], [956, 340], [844, 390], [667, 375], [637, 220]] as const;
const list = (page: Page) => page.getByLabel("Who's playing?");
/** The map's button, which says the player's own difficulty. */
const howHard = (page: Page, now: string) => page.getByRole('button', { name: `${now}. Change how hard it is` });

async function change(page: Page, from: string, to: string): Promise<void> {
  await howHard(page, from).click();
  const box = page.getByRole('dialog', { name: 'How hard?' });
  await expect(box.getByRole('radio', { name: from })).toBeChecked();
  await box.getByText(to, { exact: true }).click();
  await expect(box.getByRole('radio', { name: to })).toBeChecked();
  await box.getByRole('button', { name: 'Done' }).click();
  await expect(box).toBeHidden();
}

test('a new player starts on Medium, can choose another, and can change it later', async ({ page }) => {
  await page.goto('/');
  await list(page).selectOption({ label: 'New player…' });
  const box = page.getByRole('dialog', { name: 'New player' });
  await expect(box.getByRole('radio', { name: 'Medium' })).toBeChecked();
  await expect(box.getByText('Some robots stay at home.')).toBeVisible();
  await box.getByLabel('Name').fill('Mia');
  await box.getByText('Easy', { exact: true }).click();
  await expect(box.getByText('Fewer robots, and they hit softly.')).toBeVisible();
  await box.getByRole('button', { name: 'Make player' }).click();
  await expect(page.locator('.start__level')).toHaveText('Easy');

  await page.reload();
  await list(page).selectOption({ label: 'Mia' });
  await expect(page.locator('.start__level')).toHaveText('Easy');
  await page.getByRole('button', { name: 'Change Mia' }).click();
  const mia = page.getByRole('dialog', { name: 'Change Mia' });
  await expect(mia.getByRole('radio', { name: 'Easy' })).toBeChecked();
  await mia.getByText('Hard', { exact: true }).click();
  await mia.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.start__level')).toHaveText('Hard');

  // Deleting asks only about that.
  await page.getByRole('button', { name: 'Change Mia' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('radio')).toHaveCount(0);
});

test('changed on the map, it is still so after a reload', async ({ browser }) => {
  const page = await openAs(browser, 'Player 1');
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await onTheMap(page);
  await change(page, 'Medium', 'Easy');
  await expect(howHard(page, 'Easy')).toBeFocused();
  await expect(page.getByText('Finish a level to open the next one')).toBeVisible();
  await page.reload();
  await expect(page.locator('.start__level')).toHaveText('Easy');
  // Saved with the player, not on this device.
  const another = await openAs(browser, 'Player 1');
  await expect(another.locator('.start__level')).toHaveText('Easy');
});

test('works from the keyboard', async ({ browser }) => {
  const page = await openAs(browser, 'Player 3');
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await howHard(page, 'Medium').focus();
  await page.keyboard.press('Enter');
  const box = page.getByRole('dialog', { name: 'How hard?' });
  await expect(box.getByRole('radio', { name: 'Medium' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(box.getByRole('radio', { name: 'Hard' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(box.getByRole('button', { name: 'Done' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box.getByRole('radio', { name: 'Hard' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(howHard(page, 'Hard')).toBeFocused();
});

test('together goes by the easiest, says why, and keeps up with changes', async ({ browser, baseURL }) => {
  for (const id of ['p1', 'p2'] as const) {
    const player = await PretendPlayer.connect(baseURL!, id);
    player.say({ t: 'setDifficulty', difficulty: 'hard' });
    await player.hears((m) => m.t === 'profile' && m.profile.difficulty === 'hard');
    player.leave();
  }
  const { one, two } = await meet(browser);
  for (const page of [one, two]) await page.getByRole('button', { name: 'Go and explore' }).click();
  for (const page of [one, two]) await expect(page.getByText("You're both playing on Hard")).toBeVisible();

  await change(two, 'Hard', 'Easy');
  await expect(two.getByText('Playing on Easy, because you are')).toBeVisible();
  await expect(one.getByText('Playing on Easy, because Player 2 is')).toBeVisible();
  await expect(howHard(one, 'Hard')).toBeVisible();

  // Player 2 sets off, and goes back to the map to change it: Player 1's drive carries on as it was.
  await pickLevel(one);
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the map' })).toBeVisible();
  await two.getByRole('button', { name: 'Back to the map' }).click();
  await change(two, 'Easy', 'Medium');
  await expect(two.getByText('Playing on Medium, because you are')).toBeVisible();
  await one.waitForTimeout(800);
  await expect(one.getByText(/Playing on .* now/)).toHaveCount(0);
  await expect(one.getByRole('button', { name: 'Back to the map' })).toBeVisible();
});

test('a drive that set off at the wrong difficulty is put right', async ({ browser }) => {
  const { one, two } = await meet(browser);
  const wire = await tapTheWire(one);
  await one.reload();
  for (const page of [one, two]) await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one);
  // Both there: the room's news of somebody arriving would put the made-up difficulty right by itself.
  await wire.hears((m) => m.t === 'room' && m.room.difficulties['green-hills'] !== undefined && m.room.members.every((member) => member.place === 'level'));
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the map' })).toBeVisible();
  const last = wire.allHeard().filter((m) => m.t === 'room').at(-1)!;
  const other = last.room.difficulties['green-hills'] === 'easy' ? 'hard' : 'easy';
  wire.tell({ ...last, room: { ...last.room, difficulties: { 'green-hills': other } } });
  await expect(one.getByText(`Playing on ${other === 'easy' ? 'Easy' : 'Hard'} now`)).toBeVisible();
  await expect(one.getByRole('button', { name: 'Back to the map' })).toBeVisible();
});

test('fits on every screen, with the longest names', async ({ browser, baseURL }) => {
  const helper = await PretendPlayer.connect(baseURL!, 'p2');
  helper.say({ t: 'rename', profile: 'p2', name: 'WWWWWWWWWWWWWWW2' });
  helper.say({ t: 'setDifficulty', difficulty: 'medium' });
  await helper.hears((m) => m.t === 'profile' && m.profile.difficulty === 'medium');
  const page = await newDevice(browser);
  await page.goto('/');
  await list(page).selectOption({ label: 'Player 1' });
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  const code = (await page.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label'))!.replace('Game code ', '').replace(/ /g, '');
  helper.say({ t: 'join', code });
  await helper.hears((m) => m.t === 'room');
  helper.say({ t: 'ready', ready: true, place: 'garage', level: null });
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await onTheMap(page);
  await expect(page.locator('.map')).toHaveClass(/is-settled/);
  const fits = async (selector: string, where: string) => {
    for (const control of await page.locator(selector).all()) await expect(control, where).toBeInViewport({ ratio: 1 });
  };
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    await fits('.map__top button, .map__title, .map__sub, .stop__disc', `map, ${width} by ${height}`);
    const { words, buttons, discs } = await page.evaluate(() => {
      const box = (selector: string) => [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect().toJSON() as DOMRect);
      return { words: box('.map__title, .map__sub'), buttons: box('.map__buttons'), discs: box('.stop__disc') };
    });
    for (const { right, bottom } of words) {
      expect(right, `words and buttons, ${width} by ${height}`).toBeLessThanOrEqual(buttons[0]!.left);
      expect(bottom, `words and stops, ${width} by ${height}`).toBeLessThanOrEqual(Math.min(...discs.map((disc) => disc.top)));
    }
  }
  await page.locator('.map__difficulty').click();
  await page.waitForTimeout(400);
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    await fits('.how-hard, .how-hard button, .difficulty__choice', `box, ${width} by ${height}`);
  }
  // The tests share their players, and the next one may look for this one by name.
  helper.say({ t: 'rename', profile: 'p2', name: 'Player 2' });
  await helper.hears((m) => m.t === 'profile' && m.profile.name === 'Player 2');
  helper.leave();
});
