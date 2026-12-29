import { pickLevel } from './map.ts';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

/** Every browser a test opens, closed after it: left open, they slow later tests to a crawl. */
const opened: BrowserContext[] = [];

test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((context) => context.close()));
});

async function newDevice(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  opened.push(context);
  return context.newPage();
}

/** Both on the map together: Player 1 picks Green Hills, and both go there. */
async function bothPick(one: Page, two: Page): Promise<void> {
  await expect(two.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await pickLevel(one);
}

async function openAs(browser: Browser, player: 'Player 1' | 'Player 2'): Promise<Page> {
  const page = await newDevice(browser);
  await page.goto('/');
  await page.getByRole('radio', { name: player }).click();
  return page;
}

/** Player 1 makes a game, Player 2 types the code. Returns both pages in their garages. */
async function meet(browser: Browser): Promise<{ one: Page; two: Page; code: string }> {
  const one = await openAs(browser, 'Player 1');
  await one.getByRole('button', { name: 'Play together' }).click();
  await one.getByRole('button', { name: 'New game' }).click();
  const codeBox = one.getByRole('img', { name: /^Game code/ });
  await expect(codeBox).toBeVisible();
  const code = (await codeBox.getAttribute('aria-label'))!.replace('Game code ', '').replace(/ /g, '');
  expect(code).toMatch(/^[A-Z]{4}$/);
  await expect(one.getByText('Waiting for Player 2…')).toBeVisible();

  const two = await openAs(browser, 'Player 2');
  await two.getByRole('button', { name: 'Play together' }).click();
  await two.getByLabel(/Game code/).fill(code.toLowerCase());
  await two.getByRole('button', { name: 'Join' }).click();
  await expect(one.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  await expect(two.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  return { one, two, code };
}

test('two browsers meet with a code and each sees the other building', async ({ browser }) => {
  const { one, two } = await meet(browser);
  await expect(one.getByRole('heading', { name: 'Player 2 is building too' })).toBeVisible();
  await expect(two.getByRole('heading', { name: 'Player 1 is building too' })).toBeVisible();

  // Player 2 takes the cannon off: Player 1's strip redraws without it.
  const before = await one.locator('.partner-strip__car').innerHTML();
  await two.getByRole('button', { name: /^Cannon:/ }).click();
  await two.locator('.mount--remove').first().click();
  await expect.poll(() => one.locator('.partner-strip__car').innerHTML()).not.toBe(before);
});

test('the game starts when both are ready', async ({ browser }) => {
  const { one, two } = await meet(browser);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  const waiting = one.getByRole('button', { name: 'Waiting for Player 2…' });
  await expect(waiting).toHaveAttribute('aria-pressed', 'true');
  await expect(two.getByRole('heading', { name: 'Player 1 is ready!' })).toBeVisible();

  // Changing your mind: tap again.
  await waiting.click();
  await expect(one.getByRole('button', { name: 'Go and explore' })).toBeVisible();
  await expect(two.getByRole('heading', { name: 'Player 1 is building too' })).toBeVisible();

  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await bothPick(one, two);
  await expect(one.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect(two.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
});

test('a scanned QR link joins straight away', async ({ browser }) => {
  const one = await openAs(browser, 'Player 1');
  await one.getByRole('button', { name: 'Play together' }).click();
  await one.getByRole('button', { name: 'New game' }).click();
  const label = await one.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const code = label!.replace('Game code ', '').replace(/ /g, '');

  const two = await newDevice(browser);
  await two.goto(`/?join=${code}`);
  await two.getByRole('radio', { name: 'Player 2' }).click();
  await two.getByRole('button', { name: `Join game ${code}` }).click();
  await expect(two.getByRole('heading', { name: 'Player 1 is building too' })).toBeVisible();
  expect(new URL(two.url()).search).toBe('');
});

test('a wrong code says so, and the same player twice is turned away', async ({ browser }) => {
  const { code } = await meet(browser);
  const stranger = await openAs(browser, 'Player 1');
  await stranger.getByRole('button', { name: 'Play together' }).click();
  await stranger.getByLabel(/Game code/).fill('QQQQ');
  await stranger.getByRole('button', { name: 'Join' }).click();
  await expect(stranger.getByRole('alert')).toContainText('No game called QQQQ');

  await stranger.getByLabel(/Game code/).fill(code);
  await stranger.getByRole('button', { name: 'Join' }).click();
  await expect(stranger.getByRole('alert')).toContainText('already in that game');
});

test('driving together: an arrow follows the other car, and its finds are announced', async ({ browser }) => {
  const { one, two } = await meet(browser);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await bothPick(one, two);
  await expect(one.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect(two.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  // Side by side at the start: no arrow needed.
  // The arrow's wrapper is a zero-size anchor; its name tag is what you see.
  const arrow = one.locator('.partner-arrow__name');
  await one.waitForTimeout(800);
  await expect(arrow).toBeHidden();

  // Player 2 drives off up the hill to the chest; Player 1 stays put.
  await two.keyboard.down('ArrowRight');
  await expect(arrow).toBeVisible({ timeout: 15_000 });
  await expect(arrow).toContainText('Player 2');
  await expect(two.getByRole('dialog', { name: 'The drill!' })).toBeVisible({ timeout: 25_000 });
  await two.keyboard.up('ArrowRight');
  await expect(one.getByText('Player 2 found something!')).toBeVisible();
});

test('a reload mid-drive drops straight back into the game together', async ({ browser }) => {
  const { one, two } = await meet(browser);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await bothPick(one, two);
  await expect(two.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  await two.reload();
  await expect(two.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect(one.locator('.dropout')).toBeHidden({ timeout: 10_000 });
  // Still together: back in the garage, Player 1's vehicle is in the strip.
  await two.getByRole('button', { name: 'Back to the garage' }).click();
  await expect(two.getByRole('heading', { name: /^Player 1 is/ })).toBeVisible();
});

test('when the other player drops out: a banner waits, and "Carry on alone" puts it away', async ({ browser }) => {
  const { one, two } = await meet(browser);
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await bothPick(one, two);
  await expect(one.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  await two.context().close();
  const banner = one.locator('.dropout');
  await expect(banner).toContainText(/Waiting for Player 2… \d+/);
  await banner.getByRole('button', { name: 'Carry on alone' }).click();
  await expect(banner).toBeHidden();
});

/** Both garages to Green Hills. */
async function driveTogether(one: Page, two: Page): Promise<void> {
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await bothPick(one, two);
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
}

/** Counts what the server tells a page about the robots. Only sees connections opened after this call. */
function listenToRobots(page: Page) {
  const heard = { robots: 0, woke: 0, destroyed: new Set<string>(), leftDestroyed: new Set<string>() };
  page.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      const message = JSON.parse(String(payload)) as {
        t: string;
        full?: boolean;
        update?: { robots: { id: string; state: string }[] };
        news?: { events: { type: string; id: string }[] };
      };
      if (message.t === 'robots') heard.robots++;
      if (message.full) for (const r of message.update?.robots ?? []) if (r.state === 'destroyed') heard.leftDestroyed.add(r.id);
      for (const event of message.news?.events ?? []) {
        if (event.type === 'robotWoke') heard.woke++;
        if (event.type === 'robotDestroyed') heard.destroyed.add(event.id);
      }
    }),
  );
  return heard;
}

test('both devices show one fight, and a destroyed robot stays gone after a reload', async ({ browser }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  const { one, two } = await meet(browser);
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  await driveTogether(one, two);
  const heard = listenToRobots(two);
  await two.reload();
  await expect(two.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  // Player 1 never dropped out, so its device runs the robots.
  await expect.poll(() => heard.robots).toBeGreaterThan(5);
  for (const page of [one, two]) {
    await page.keyboard.down('ArrowRight');
    await page.getByRole('button', { name: 'Fire' }).dispatchEvent('pointerdown', { pointerId: 9 });
  }
  await expect.poll(() => heard.woke, { timeout: 45_000 }).toBeGreaterThan(0);
  // Long enough for the robot to drive into view.
  await one.waitForTimeout(700);
  await info.attach('Player 1', { body: await one.screenshot({ path: info.outputPath('player-1.png') }), contentType: 'image/png' });
  await info.attach('Player 2', { body: await two.screenshot({ path: info.outputPath('player-2.png') }), contentType: 'image/png' });
  await expect.poll(() => heard.destroyed.size, { timeout: 45_000 }).toBeGreaterThan(0);

  // The runner reloads: it's told which robots are gone, and Player 2's device takes over.
  const [gone] = heard.destroyed;
  const afterReload = listenToRobots(one);
  await one.reload();
  await expect(one.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect.poll(() => afterReload.leftDestroyed.has(gone!)).toBe(true);
  await expect.poll(() => afterReload.robots).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

test('starting the level again asks first, then starts it for both', async ({ browser }) => {
  const { one, two } = await meet(browser);
  await driveTogether(one, two);
  await one.getByRole('button', { name: 'Start the level again' }).click();
  await expect(one.getByText('You and Player 2 both go back to the very start.')).toBeVisible();
  await one.getByRole('alertdialog').getByRole('button', { name: 'Start again' }).click();
  await expect(two.getByText('Player 1 started the level again')).toBeVisible();
  await expect(one.getByRole('alertdialog')).toBeHidden();
  await expect(one.getByText('Player 1 started the level again')).toBeHidden();
  await expect(two.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
});
