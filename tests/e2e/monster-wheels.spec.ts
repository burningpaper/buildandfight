/** Big Grudge's prize, the monster wheels: won once, told once, fitted, and out for a drive. */
import { expect, test, type Page } from '@playwright/test';
import { closeDevices } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer, startingBuild } from './pretendPlayer.ts';

test.afterEach(closeDevices);

const PRIZE = 'Monster wheels!';

/** Player 1 starts the whole game again, then finishes every level on the way to the stadium. */
async function openTheStadium(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  player.say({ t: 'startOver', players: ['p1'] });
  await player.hears((m) => m.t === 'startOverDone' && m.ok);
  for (const level of ['green-hills', 'dusty-dunes', 'frozen-peak', 'cloud-islands', 'giants-playroom', 'whispering-woods', 'train-yard', 'deep-sea', 'moon-base'] as const) player.say({ t: 'finishLevel', level });
  await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes('moon-base'));
  player.leave();
}

/** In the stadium with a pretend Player 2, who does all the fighting. */
async function enterTogether(page: Page, baseURL: string): Promise<PretendPlayer> {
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
  await pickLevel(page, 'Big Grudge');
  await expect(page.getByRole('meter', { name: "Big Grudge's health" })).toBeVisible();
  friend.say({ t: 'ready', ready: false, place: 'level', level: 'big-grudge' });
  await friend.hears((m) => m.t === 'robots');
  return friend;
}

/** Hits him, tyre and engine in turn, until the page says he's in bits. */
async function beatHim(page: Page, friend: PretendPlayer): Promise<void> {
  const won = page.getByRole('dialog', { name: 'You did it!' });
  const health = page.getByRole('meter', { name: "Big Grudge's health" });
  const hit = (id: string) => friend.say({ t: 'hitRobot', hit: { level: 'big-grudge', id, damage: 100, shell: null } });
  await expect.poll(async () => {
    for (const id of ['boss-shield', 'boss-shield', 'boss-core', 'boss-core']) hit(id);
    return (await won.isVisible()) || Number(await health.getAttribute('aria-valuenow')) === 0;
  }, { timeout: 60_000 }).toBe(true);
  await expect(won).toBeVisible({ timeout: 15_000 });
}

test('beating Big Grudge wins monster wheels, told once over the win card, and fitted in the garage', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await startingBuild(baseURL!);
  await openTheStadium(baseURL!);
  const friend = await enterTogether(page, baseURL!);
  await beatHim(page, friend);

  // The win has a moment to itself. Then its prize goes over it, and it waits underneath.
  const prize = page.getByRole('dialog', { name: PRIZE });
  await expect(prize).toBeHidden();
  await expect(prize).toBeVisible();
  await expect(prize).toContainText('You won');
  await expect(prize.getByRole('button', { name: 'Great!' })).toBeFocused();
  await expect(page.locator('.boss-win')).toBeVisible();
  await expect(page.locator('.boss-win')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(prize).toBeHidden();
  const again = page.getByRole('dialog', { name: 'You did it!' }).getByRole('button', { name: 'Play again' });
  await expect(again).toBeFocused();

  // A second win is a win, but there's nothing more to tell.
  await page.keyboard.press('Enter');
  await expect(again).toBeHidden();
  await beatHim(page, friend);
  await page.waitForTimeout(3500);
  await expect(prize).toBeHidden();
  await page.getByRole('dialog', { name: 'You did it!' }).getByRole('button', { name: 'Garage' }).click();
  friend.leave();

  await page.getByRole('button', { name: /^Monster wheel: / }).click();
  await page.getByRole('button', { name: 'Fit the monster wheel to the back axle' }).click();
  await page.getByRole('button', { name: 'Fit the monster wheel to the front axle' }).click();
  await expect(page.locator('.garage__svg .part--monster')).toHaveCount(2);
  expect(errors).toEqual([]);
  // The tests after this one start with the usual car.
  await startingBuild(baseURL!);
});

test('whoever is quick to leave the win card is told first, and "Fit them now" goes to the garage', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await openTheStadium(baseURL!);
  const friend = await enterTogether(page, baseURL!);
  await beatHim(page, friend);
  await page.keyboard.press('Enter');
  const prize = page.getByRole('dialog', { name: PRIZE });
  await expect(prize).toBeVisible();
  await prize.getByRole('button', { name: 'Fit them now' }).click();
  await expect(page.getByRole('button', { name: /^Monster wheel, just won: / })).toHaveAttribute('aria-pressed', 'true');
  friend.leave();
});

test('until then, the garage says how to get them', async ({ page, baseURL }) => {
  const player = await PretendPlayer.connect(baseURL!, 'p1');
  player.say({ t: 'startOver', players: ['p1'] });
  await player.hears((m) => m.t === 'startOverDone' && m.ok);
  player.leave();
  await page.goto(baseURL!);
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('button', { name: 'Monster wheel, not won yet. Beat Big Grudge' })).toHaveText(/Beat Big Grudge/);
});
