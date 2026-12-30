import { expect, test, type Page } from '@playwright/test';
import { closeDevices, meet } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

let talking: ReturnType<typeof setInterval> | undefined;

test.afterEach(async () => {
  clearInterval(talking);
  await closeDevices();
});

const LEVEL = 'green-hills';
const lives = (page: Page, name: string) => page.getByRole('img', { name: new RegExp(`^${name}'s lives: `) });

/** Player 1 on a real screen in Green Hills, with a pretend Player 2 there first, whose device runs the robots. */
async function withFriend(page: Page, baseURL: string): Promise<PretendPlayer> {
  await page.goto(baseURL);
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  const label = await page.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const friend = await PretendPlayer.connect(baseURL, 'p2');
  friend.say({ t: 'join', code: label!.replace('Game code ', '').replace(/ /g, '') });
  await friend.hears((m) => m.t === 'room');
  friend.say({ t: 'ready', ready: false, place: 'level', level: LEVEL });
  // Its device keeps talking, or the server gives the robots to Player 1.
  talking = setInterval(() => friend.say({ t: 'robots', update: { level: LEVEL, robots: [], pickups: [], sentAt: Date.now() } }), 200);
  await friend.hears((m) => m.t === 'room' && m.room.runners[LEVEL] === 'p2');
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(lives(page, 'Player 1')).toHaveAccessibleName("Player 1's lives: 5");
  return friend;
}

/** The robots, run on the friend's device, wreck Player 1. */
async function wreck(page: Page, friend: PretendPlayer, left: number): Promise<void> {
  const blow = { kind: 'hurt', attack: { amount: 100, from: { x: 0, y: 0 }, shieldBlocks: false } } as const;
  await expect(async () => {
    friend.say({ t: 'robotEvents', news: { level: LEVEL, events: [], bullets: [], rockets: [], blows: [{ to: 'p1', blow }] } });
    await expect(lives(page, 'Player 1')).toHaveAccessibleName(`Player 1's lives: ${left}`, { timeout: 250 });
  }).toPass({ timeout: 10_000 });
}

test('five explosions send both players back to the start; a trip to the garage wins no lives back', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const friend = await withFriend(page, baseURL!);
  await wreck(page, friend, 4);
  await expect(page.getByText(/^4 lives left\. Back in/)).toBeVisible();
  await wreck(page, friend, 3);

  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(lives(page, 'Player 1')).toHaveAccessibleName("Player 1's lives: 3");

  await wreck(page, friend, 2);
  await wreck(page, friend, 1);
  await expect(page.getByText(/^Last life!/)).toBeVisible();
  await wreck(page, friend, 0);
  await expect(page.getByText(/^No lives left!/)).toBeVisible();
  expect(await friend.hears((m) => m.t === 'restartLevel')).toMatchObject({ level: LEVEL, by: 'p1', livesGone: true });
  await expect(page.getByText('5 explosions! Back to the start.')).toBeVisible();
  await expect(lives(page, 'Player 1')).toHaveAccessibleName("Player 1's lives: 5");
  friend.leave();
  expect(errors).toEqual([]);
});

test('leaving on the last explosion still sends the other player back', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const friend = await withFriend(page, baseURL!);
  for (const left of [4, 3, 2, 1, 0]) await wreck(page, friend, left);
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await friend.hears((m) => m.t === 'restartLevel' && m.livesGone === true, 2);
  // And it doesn't drag the one who left out of the garage.
  await page.waitForTimeout(800);
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  friend.leave();
});

test("the other player's five explosions send you back, wherever you are", async ({ browser, baseURL }) => {
  const { one, two, code } = await meet(browser);
  for (const page of [one, two]) await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one);
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect(lives(one, 'Player 2')).toHaveAccessibleName("Player 2's lives: 5");

  // Player 2's device is swapped for a pretend one, which says its lives are gone.
  await two.close();
  // Until the server has seen it go, its place is taken and the pretend one is turned away.
  await expect(one.getByText(/^Waiting for Player 2/)).toBeVisible();
  const friend = await PretendPlayer.connect(baseURL!, 'p2');
  const gone = async () => {
    friend.say({ t: 'join', code });
    friend.say({ t: 'ready', ready: false, place: 'level', level: LEVEL });
    friend.say({ t: 'restartLevel', level: LEVEL, livesGone: true });
  };
  await gone();
  const why = one.getByText('Player 2 exploded 5 times! Back to the start.');
  await expect(why).toBeVisible();
  // The level's name card would sit right on top of it.
  await expect(one.getByText('Chest prize')).toBeHidden();

  // In the garage, you hear about it when you go back out.
  await one.getByRole('button', { name: 'Back to the garage' }).click();
  await expect(one.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  await gone();
  await one.waitForTimeout(500);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one);
  await expect(why).toBeVisible();
  friend.leave();
});

test('two health panels never cover the buttons along the top, on any screen', async ({ browser }) => {
  const { one, two } = await meet(browser);
  for (const page of [one, two]) await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(one);
  await expect(lives(one, 'Player 2')).toBeVisible();
  for (const [width, height] of [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const) {
    await one.setViewportSize({ width, height });
    const panels = await Promise.all((await one.locator('.health-pill').all()).map((pill) => pill.boundingBox()));
    const row = (await one.locator('.drive-top').boundingBox())!;
    expect(panels).toHaveLength(2);
    for (const panel of panels) expect(panel!.x + panel!.width, `${width} wide`).toBeLessThanOrEqual(row.x);
    expect(row.x + row.width, `${width} wide`).toBeLessThanOrEqual(width);
  }
});
