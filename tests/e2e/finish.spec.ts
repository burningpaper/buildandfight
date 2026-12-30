import { GREEN_HILLS } from '../../shared/level/greenHills.ts';
import { ROBOTS } from '../../shared/sim/robots/index.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { expect, test, type Page } from '@playwright/test';

/** Player 1, on a real screen, in Green Hills with a pretend Player 2. */
async function driveWithAFriend(page: Page, baseURL: string): Promise<PretendPlayer> {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  const label = await page.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const friend = await PretendPlayer.connect(baseURL, 'p2');
  friend.say({ t: 'join', code: label!.replace('Game code ', '').replace(/ /g, '') });
  await friend.hears((m) => m.t === 'room');
  friend.say({ t: 'ready', ready: true, place: 'garage', level: null });
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  friend.say({ t: 'ready', ready: false, place: 'level', level: 'green-hills' });
  await friend.hears((m) => m.t === 'robots');
  return friend;
}

/** The friend beats every robot in the level, Snapjaw included. */
function beatEveryone(friend: PretendPlayer): void {
  for (const { id, kind } of GREEN_HILLS.robots) {
    for (let done = 0; done < ROBOTS[kind].health * 2; done += 100) friend.say({ t: 'hitRobot', hit: { level: 'green-hills', id, damage: 100, shell: null } });
  }
}

/**
 * The whole of Green Hills in a real browser. Its fences can't be driven
 * through, and a test that only holds buttons can't fight, so a pretend
 * friend beats the robots. (The unit tests' pilots win those fights properly.)
 * Then it's driven like a child would: hold right, keep driving past found
 * parts, and tap "Stuck?" when it appears. The gate shows the card.
 */
test('a fence holds the road until its robots are beaten; then driving to the gate finishes Green Hills', async ({ page, baseURL }) => {
  // Green Hills is about 1,100 m: two to three minutes of real driving.
  test.setTimeout(420_000);
  const friend = await driveWithAFriend(page, baseURL!);
  const keepDriving = page.getByRole('button', { name: 'Keep driving' });
  const stuck = page.getByRole('button', { name: /Stuck\?/ });
  const done = page.getByRole('dialog', { name: 'Level complete!' });

  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('Beat the robots to open the fence!')).toBeVisible({ timeout: 20_000 });
  // The drill is on the hill behind the first fence: nobody gets it by just driving.
  await page.waitForTimeout(5_000);
  await expect(page.getByRole('dialog', { name: 'The drill!' })).toBeHidden();
  beatEveryone(friend);
  await expect(page.getByText('The fence is down! Go!')).toBeVisible();

  const deadline = Date.now() + 340_000;
  while (Date.now() < deadline && !(await done.isVisible())) {
    if (await keepDriving.isVisible()) await keepDriving.click();
    if (await stuck.isVisible()) await stuck.click();
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(400);
  }
  await expect(done).toBeVisible();
  await expect(done).toContainText('Green Hills');
  await expect(done).toContainText('Whispering Woods is open!');
  await expect(done.getByRole('button')).toBeFocused();
  await done.getByRole('button', { name: 'Back to the map' }).click();
  // Back on the map, Green Hills has its tick, and it opened both the Woods and Dusty Dunes.
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Level 1, Green Hills\..* Finished\./ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Level 2, Whispering Woods\./ })).not.toHaveAttribute('aria-disabled');
  await expect(page.getByRole('button', { name: /^Level 3, Dusty Dunes\./ })).not.toHaveAttribute('aria-disabled');
});

/**
 * Runs after the test above has opened Dusty Dunes (the e2e suite shares one
 * data folder). The desert says who it is with its cards, then takes them away.
 */
test('Dusty Dunes opens with its level cards, which slide away on their own', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Dusty Dunes');
  const cards = page.getByRole('status', { name: /^Level 3, Dusty Dunes\./ });
  await expect(cards).toBeVisible();
  await expect(cards).toContainText(/paddle wheels/i);
  await expect(cards).toHaveCount(0, { timeout: 8_000 });
});

/** A reload comes back to the last flag, so that's the quick way to the gate. */
test("the other player starting the level again doesn't take your win away", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const friend = await driveWithAFriend(page, baseURL!);
  await page.evaluate((checkpoint) => {
    const resume = JSON.parse(sessionStorage.getItem('bnf.resume')!) as object;
    sessionStorage.setItem('bnf.resume', JSON.stringify({ ...resume, checkpoint }));
  }, GREEN_HILLS.checkpoints.length - 1);
  await page.reload();
  // A key pressed before the drive is up goes unheard, and the car never moves.
  await expect(page.getByRole('button', { name: 'Drive right' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  const done = page.getByRole('dialog', { name: 'Level complete!' });
  await expect(async () => {
    // Again until it's heard: the robots change hands for a moment during the reload.
    beatEveryone(friend);
    await expect(done).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });

  friend.say({ t: 'restartLevel', level: 'green-hills' });
  await friend.hears((m) => m.t === 'restartLevel');
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Level 1, Green Hills\..* Finished\./ })).toBeVisible();
  friend.leave();
});
