import { pickLevel } from './map.ts';
import { tapTheWire } from './wire.ts';
import { expect, test, type Page } from '@playwright/test';
import { closeDevices, meet, newDevice, openAs } from './devices.ts';

test.afterEach(closeDevices);

/** Both on the map together: Player 1 picks Green Hills, and both go there. */
async function bothPick(one: Page, two: Page): Promise<void> {
  await expect(two.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await pickLevel(one);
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
  // And puts it back: the tests after this one share the save, and there's a fight on the hill.
  await two.getByRole('button', { name: /^Fit the cannon to the .*roof/ }).click();
  await expect.poll(() => one.locator('.partner-strip__car').innerHTML()).toBe(before);
  await two.waitForTimeout(800); // the garage batches saves for a moment
});

test('a new coat of paint shows on the other device, in the garage and out driving', async ({ browser }) => {
  const { one, two } = await meet(browser);
  const errors: string[] = [];
  for (const page of [one, two]) page.on('pageerror', (error) => errors.push(error.message));
  const cabin = one.locator('.partner-strip__car .part--cabin');
  const paint = async (name: string, hex: string) => {
    await two.getByRole('button', { name: 'Paint' }).click();
    await two.getByRole('radio', { name }).click();
    await expect.poll(() => cabin.getAttribute('href')).toContain(encodeURIComponent(hex));
    await two.getByRole('button', { name: 'Paint' }).click();
  };
  await paint('Pink', '#ff6fbd');
  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await bothPick(one, two);
  await expect(one.getByRole('button', { name: 'Drive right' })).toBeVisible();

  // Back for another colour while Player 1 is out: their car is drawn again when they return.
  await two.getByRole('button', { name: 'Back to the garage' }).click();
  await two.getByRole('button', { name: 'Paint' }).click();
  await two.getByRole('radio', { name: 'Blue' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(two);
  await expect(two.getByRole('button', { name: 'Drive right' })).toBeVisible();
  await one.waitForTimeout(800);
  expect(errors).toEqual([]);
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
  test.setTimeout(90_000);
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

  // Player 2 fights its way up the hill to the chest; Player 1 stays put.
  await two.keyboard.down('KeyF');
  await two.keyboard.down('ArrowRight');
  await expect(arrow).toBeVisible({ timeout: 15_000 });
  await expect(arrow).toContainText('Player 2');
  await expect(two.getByRole('dialog', { name: 'The drill!' })).toBeVisible({ timeout: 45_000 });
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

test('a part fitted while the Wi-Fi is off is still there when it comes back, on every screen', async ({ browser }) => {
  const { one, two } = await meet(browser);
  const wire = await tapTheWire(two);
  await two.reload();
  await expect(one.getByRole('heading', { name: 'Player 2 is building too' })).toBeVisible();
  await wire.cut();
  await expect(one.getByRole('heading', { name: 'Player 2 dropped out' })).toBeVisible();

  const engine = two.locator('.garage__car .part--engine[data-mount="bonnet"]');
  await expect(engine).toHaveCount(0);
  await two.getByRole('button', { name: /^Engine:/ }).click();
  await two.getByRole('button', { name: 'Fit the engine to the bonnet' }).click();
  await two.waitForTimeout(500); // the garage batches saves for a moment
  wire.mend();
  await expect(one.getByRole('heading', { name: 'Player 2 is building too' })).toBeVisible({ timeout: 15_000 });
  await expect(one.locator('.partner-strip .part--engine[data-mount="bonnet"]')).toHaveCount(1);
  await expect(engine).toHaveCount(1);

  // And the server has it: a reload asks for nothing else.
  await two.evaluate(() => localStorage.clear());
  await two.reload();
  await expect(engine).toHaveCount(1);
  await two.getByRole('button', { name: /^Engine:/ }).click();
  await two.getByRole('button', { name: 'Take the engine off the bonnet' }).click();
  await expect(one.locator('.partner-strip .part--engine[data-mount="bonnet"]')).toHaveCount(0);
});

/** The iPad's screen goes off, and comes on again this many seconds later. */
async function sleepFor(page: Page, seconds: number): Promise<void> {
  await page.evaluate((ms) => {
    const show = (state: string) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const now = Date.now;
    Date.now = () => now() - ms;
    show('hidden');
    Date.now = now;
    show('visible');
  }, seconds * 1000);
}

test('an iPad that slept is back in the game at once, and its friend never sees it leave', async ({ browser }) => {
  const { one, two } = await meet(browser);
  const friend = await tapTheWire(one);
  const sleeper = await tapTheWire(two);
  await one.reload();
  await two.reload();
  await expect(one.getByRole('heading', { name: 'Player 2 is building too' })).toBeVisible();
  await expect(two.getByRole('heading', { name: 'Player 1 is building too' })).toBeVisible();
  const before = friend.allHeard().length;

  sleeper.goQuiet();
  await sleepFor(two, 25);
  await expect(two.getByRole('heading', { name: 'Player 1 is building too' })).toBeVisible();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await expect(one.getByRole('heading', { name: 'Player 2 is ready!' })).toBeVisible();
  await one.waitForTimeout(500); // the old connection has closed by now
  const rooms = friend.allHeard().slice(before).flatMap((m) => (m.t === 'room' ? [m.room] : []));
  expect(rooms.every((room) => room.members.length === 2 && room.members.every((member) => member.connected))).toBe(true);
});

test('with nothing happening, a drive leaves the page alone', async ({ browser }) => {
  const { one, two } = await meet(browser);
  await driveTogether(one, two);
  await expect(one.locator('.level-cards')).toHaveCount(0, { timeout: 10_000 });
  const touched = await one.evaluate(async () => {
    const seen: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const { target, type, attributeName } of records) seen.push(`${(target as Element).className} ${attributeName ?? type}`);
    });
    for (const part of ['.health-panel', '.controls', '.partner-arrow']) {
      observer.observe(document.querySelector(part)!, { subtree: true, childList: true, characterData: true, attributes: true });
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
    observer.disconnect();
    return seen;
  });
  expect(touched).toEqual([]);
});
