import { expect, test, type Locator, type Page } from '@playwright/test';
import { nearlyBeaten } from './bossFight.ts';
import { closeDevices, joinAs, meet, meetThree } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer, openTheArena } from './pretendPlayer.ts';
import { tapTheWire } from './wire.ts';

test.afterEach(closeDevices);

const SCREENS = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;
const LEVEL = 'green-hills';

const go = (page: Page) => page.getByRole('button', { name: 'Go and explore' }).click();
const driving = (page: Page) => expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
const lives = (page: Page, name: string) => page.getByRole('img', { name: new RegExp(`^${name}'s lives: `) });
const arrow = (page: Page, name: string) => page.locator('.partner-arrow__name', { hasText: name });

/** All three from their garages into a level that Player 1 picks. */
async function driveTogether(pages: Page[], level?: string): Promise<void> {
  for (const page of pages) await go(page);
  for (const page of pages) await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await pickLevel(pages[0]!, level);
  for (const page of pages) await driving(page);
}

/** Every pair of these that overlaps, or runs off the screen. */
function clashes(page: Page, selectors: string[]): Promise<string[]> {
  return page.evaluate((wanted) => {
    const boxes = [...document.querySelectorAll<HTMLElement>(wanted.join())]
      .filter((element) => element.checkVisibility())
      .map((element) => ({ name: `${element.className} ${element.getAttribute('aria-label') ?? element.textContent?.trim().slice(0, 20)}`, box: element.getBoundingClientRect() }));
    const found = boxes.filter(({ box }) => box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight).map(({ name }) => `${name} is off the screen`);
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        if (a.box.left < b.box.right - 0.5 && a.box.right > b.box.left + 0.5 && a.box.top < b.box.bottom - 0.5 && a.box.bottom > b.box.top + 0.5) found.push(`${a.name} and ${b.name}`);
      }
    });
    return found;
  }, selectors);
}

async function noClashes(page: Page, what: string, selectors: string[]): Promise<void> {
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(450); // panels drop in
    expect(await clashes(page, selectors), `${what}, ${width} by ${height}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1194, height: 834 });
}

test('a third player joins with the code in the garage, and Go waits for everyone', async ({ browser }) => {
  const { one, two, code } = await meet(browser);
  await expect(one.locator('.partner-strip__free')).toHaveText(`One more can join: ${code}`);
  const three = await joinAs(browser, 'Player 3', code);
  for (const [page, friends] of [[one, ['Player 2', 'Player 3']], [two, ['Player 1', 'Player 3']], [three, ['Player 1', 'Player 2']]] as const) {
    for (const friend of friends) await expect(page.getByRole('heading', { name: `${friend} is building too` })).toBeVisible();
    await expect(page.locator('.partner-strip__free')).toBeHidden();
  }

  await go(one);
  await expect(one.getByRole('button', { name: 'Waiting for Player 2 and Player 3…' })).toBeVisible();
  await go(two);
  await expect(one.getByRole('button', { name: 'Waiting for Player 3…' })).toBeVisible();
  await expect(two.getByRole('button', { name: 'Waiting for Player 3…' })).toBeVisible();
  await go(three);
  for (const page of [one, two, three]) await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();

  // Whoever taps is the one named, not just the first friend in the list.
  await pickLevel(three);
  await expect(one.getByText('Player 3 picked Green Hills!')).toBeVisible();
  await expect(two.getByText('Player 3 picked Green Hills!')).toBeVisible();
  for (const page of [one, two, three]) await driving(page);
});

/** As if this friend had driven to the first flag. Robots may wreck them, but they come back there, still far ahead. */
async function toTheFirstFlag(page: Page): Promise<void> {
  await page.evaluate(() => {
    const resume = JSON.parse(sessionStorage.getItem('bnf.resume')!) as object;
    sessionStorage.setItem('bnf.resume', JSON.stringify({ ...resume, checkpoint: 1 }));
  });
  await page.reload();
  await driving(page);
}

test('three in one level: panels, arrows and names for both friends, and one drops out and comes back', async ({ browser }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  const { one, two, three } = await meetThree(browser);
  for (const page of [one, two, three]) page.on('pageerror', (error) => errors.push(error.message));
  const wire = await tapTheWire(two);
  await two.reload();
  await expect(one.getByRole('heading', { name: 'Player 2 is building too' })).toBeVisible();
  await driveTogether([one, two, three]);
  for (const page of [one, two, three]) await expect(page.locator('.health-pill')).toHaveCount(3);

  // Side by side at the start, nobody needs an arrow.
  await one.waitForTimeout(800);
  for (const friend of ['Player 2', 'Player 3']) await expect(arrow(one, friend)).toBeHidden();

  await one.getByRole('button', { name: 'Start the level again' }).click();
  await expect(one.getByText('You, Player 2 and Player 3 all go back to the very start.')).toBeVisible();
  await one.getByRole('button', { name: 'Keep going' }).click();

  // The first friend in the list goes: the third player must still be heard.
  await wire.cut();
  for (const page of [one, three]) {
    await expect(page.locator('.dropout')).toHaveText(/Waiting for Player 2… \d+\s*Carry on$/);
  }
  await three.keyboard.down('ArrowRight');
  await expect(arrow(one, 'Player 3')).toBeVisible({ timeout: 15_000 });
  await expect(arrow(one, 'Player 2')).toBeHidden();
  await three.keyboard.up('ArrowRight');

  wire.mend();
  await expect(one.getByText('Player 2 is back!')).toBeVisible({ timeout: 15_000 });
  await expect(one.locator('.dropout')).toHaveCount(0);

  // Now both are ahead: two arrows, and neither hides the other.
  await Promise.all([two, three].map(toTheFirstFlag));
  for (const [width, height] of SCREENS) {
    await one.setViewportSize({ width, height });
    await one.waitForTimeout(200);
    for (const friend of ['Player 2', 'Player 3']) await expect(arrow(one, friend)).toBeVisible();
    const names = await Promise.all((await one.locator('.partner-arrow__name').all()).map((name) => name.boundingBox()));
    const [a, b] = names as [NonNullable<(typeof names)[0]>, NonNullable<(typeof names)[0]>];
    expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${width} by ${height}`).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('a third player joins while the other two are out in a level', async ({ browser }) => {
  const { one, two, code } = await meet(browser);
  await driveTogether([one, two]);
  await expect(one.locator('.health-pill')).toHaveCount(2);

  const three = await joinAs(browser, 'Player 3', code);
  await expect(one.getByText('Player 3 joined the game!')).toBeVisible();
  await expect(three.getByRole('heading', { name: 'Player 1 is out exploring' })).toBeVisible();
  await expect(three.getByRole('heading', { name: 'Player 2 is out exploring' })).toBeVisible();
  await go(three);
  await expect(three.getByRole('button', { name: /^Level 1, Green Hills\..*Player 1 and Player 2 are here\.$/ })).toBeVisible();
  await expect(three.locator('.stop__friend')).toHaveText(['Player 1', 'Player 2']);
  await pickLevel(three);
  await driving(three);
  for (const page of [one, two, three]) await expect(page.locator('.health-pill')).toHaveCount(3);
  await expect(lives(one, 'Player 3')).toBeVisible();
});

test("one player's last life sends all three back", async ({ browser, baseURL }) => {
  const { one, two, code } = await meet(browser);
  const friend = await PretendPlayer.connect(baseURL!, 'p3');
  friend.say({ t: 'join', code });
  await friend.hears((m) => m.t === 'room');
  friend.say({ t: 'ready', ready: false, place: 'level', level: LEVEL });
  await driveTogether([one, two]);
  await expect(lives(one, 'Player 3')).toHaveAccessibleName("Player 3's lives: 5");
  friend.say({ t: 'restartLevel', level: LEVEL, livesGone: true });
  for (const page of [one, two]) await expect(page.getByText('Player 3 exploded 5 times! Back to the start.')).toBeVisible();
  await friend.hears((m) => m.t === 'restartLevel' && m.livesGone === true);
  friend.leave();
});

test('three panels and two dropped friends cover nothing, in a level or the arena, on any screen', async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  await openTheArena(baseURL!);
  const { one, two, three } = await meetThree(browser);
  await driveTogether([one, two, three]);
  const parts = ['.health-pill', '.drive-top button', '.boss-bar', '.drive-button', '.action-button', '.dropout'];
  await noClashes(one, 'a level', parts);
  await one.getByRole('button', { name: 'Back to the map' }).click();
  for (const page of [two, three]) await page.getByRole('button', { name: 'Back to the map' }).click();
  await pickLevel(one, 'Clankosaurus');
  for (const page of [one, two, three]) await expect(page.locator('.boss-bar')).toBeVisible();
  await expect(one.locator('.health-pill')).toHaveCount(3);
  await noClashes(one, 'the arena', parts);

  await two.context().close();
  await three.context().close();
  await expect(one.locator('.dropout')).toHaveCount(2);
  await noClashes(one, 'the arena, both dropped out', parts);
  // An iPhone with a notch keeps its edges clear.
  await one.addStyleTag({ content: ':root { --safe-left: 47px !important; --safe-right: 47px !important; }' });
  await one.setViewportSize({ width: 844, height: 390 });
  await one.waitForTimeout(450);
  expect(await clashes(one, parts), 'the arena with a notch').toEqual([]);
});

test('three player cards fit on every screen, with long names too', async ({ page }) => {
  await page.goto('/');
  const fits = async (what: string) => {
    for (const [width, height] of SCREENS) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      const buttons: Locator[] = await page.locator('.start button:visible').all();
      for (const button of buttons) await expect(button, `${what}, ${width} by ${height}`).toBeInViewport({ ratio: 1 });
      expect(await clashes(page, ['.player-card__pick', '.start__play button', '.start__over', '.start .sound-button', '.start__title']), `${what}, ${width} by ${height}`).toEqual([]);
      expect(await clashes(page, ['.player-card__rename', '.start__play button', '.start__over', '.start .sound-button']), `${what}, ${width} by ${height}`).toEqual([]);
    }
  };
  await fits('short names');
  await page.locator('.player-card__name').evaluateAll((names) => names.forEach((name) => (name.textContent = 'Wilhelmina Grace')));
  await fits('long names');
});

test('all three are on the "You did it!" card, and it fits on every screen', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const second = await nearlyBeaten(page, baseURL!);
  const third = await PretendPlayer.connect(baseURL!, 'p3');
  const { room } = (await second.hears((m) => m.t === 'room')) as { room: { code: string } };
  third.say({ t: 'join', code: room.code });
  await third.hears((m) => m.t === 'room');
  third.say({ t: 'ready', ready: false, place: 'level', level: 'clankosaurus' });
  await expect(page.locator('.health-pill')).toHaveCount(3);
  await page.getByRole('button', { name: 'Fire' }).dispatchEvent('pointerdown', { pointerId: 9 });
  const won = page.getByRole('dialog', { name: 'You did it!' });
  await expect(won).toBeVisible({ timeout: 90_000 });
  await expect(won.getByRole('listitem')).toHaveText(['Player 1', 'Player 2', 'Player 3']);
  await page.waitForTimeout(1500);
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    for (const part of [...(await won.getByRole('listitem').all()), ...(await won.getByRole('button').all())]) await expect(part, `${width} by ${height}`).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath(`win-${width}.png`) });
  }
  second.leave();
  third.leave();
});
