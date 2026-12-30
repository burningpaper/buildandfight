import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { meet, closeDevices } from './devices.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { tapTheWire } from './wire.ts';

const opened: BrowserContext[] = [];
test.afterEach(async () => {
  await closeDevices();
  await Promise.all(opened.splice(0).map((context) => context.close()));
});

async function device(browser: Browser, width = 1194, height = 834): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  opened.push(context);
  return context.newPage();
}

async function toMap(page: Page, player: 'Player 1' | 'Player 2' | 'Player 3' = 'Player 1'): Promise<void> {
  await page.goto('/');
  await page.getByRole('radio', { name: player }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
}

test('the map shows every level, with the open one ready to go', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page);
  const stops = page.locator('.stop');
  await expect(stops).toHaveCount(13);
  const hills = page.getByRole('button', { name: /^Level 1, Green Hills\./ });
  await expect(hills).not.toHaveAttribute('aria-disabled');
  // The furthest open level has the focus: Green Hills, or Dusty Dunes once another test finished it.
  await expect(page.locator('.stop.is-newest')).toBeFocused();
  await expect(page.getByRole('button', { name: /^Level 5, Train Yard\..*to open it\./ })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('.map')).toHaveClass(/is-settled/);
  await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/map-ipad.png` });
});

test('a built level that is still closed says which level opens it', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  await expect(page.getByRole('button', { name: /^Level 3, Dusty Dunes\. Deep sand slows you down\..*Finish Green Hills to open it\./ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(page.getByText('Finish Green Hills', { exact: true })).toHaveCount(2);
});

test('Whispering Woods is built, and Green Hills opens it', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  const woods = page.getByRole('button', { name: /^Level 2, Whispering Woods\..*Finish Green Hills to open it\./ });
  await expect(woods).toHaveAttribute('aria-disabled', 'true');
});

test('Frozen Peak is built, and Dusty Dunes opens it', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  const peak = page.getByRole('button', { name: /^Level 4, Frozen Peak\..*Finish Dusty Dunes to open it\./ });
  await expect(peak).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText('Finish Dusty Dunes', { exact: true })).toBeVisible();
});

test("Giant's Playroom is built, and Frozen Peak opens it", async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  const playroom = page.getByRole('button', { name: /^Level 7, Giant's Playroom\. You are tiny\. Dodge the marbles!.*Finish Frozen Peak to open it\./ });
  await expect(playroom).toHaveAttribute('aria-disabled', 'true');
});

test('Cloud Islands is built, and Frozen Peak opens it', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  const islands = page.getByRole('button', { name: /^Level 9, Cloud Islands\. Let the wind carry your jumps\..*Finish Frozen Peak to open it\./ });
  await expect(islands).toHaveAttribute('aria-disabled', 'true');
});

test('Moon Base is built, and Cloud Islands opens it', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  const moon = page.getByRole('button', { name: /^Level 10, Moon Base\. Low gravity makes jumps huge\..*Finish Cloud Islands to open it\./ });
  await expect(moon).toHaveAttribute('aria-disabled', 'true');
});

test('the boss is the last stop, and Moon Base opens it', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  const boss = page.getByRole('button', { name: /^Boss fight, Clankosaurus\. Break the shield, then hit the red core\..*Finish Moon Base to open it\./ });
  await expect(boss).toHaveAttribute('aria-disabled', 'true');
});

test('Big Grudge is a side stop with a star and no number, and says both levels that open him', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page, 'Player 2');
  const stop = page.getByRole('button', { name: /^Boss fight, Big Grudge\..*Finish Deep Sea or Giant's Playroom to open it\./ });
  await expect(stop).toHaveAttribute('aria-disabled', 'true');
  await expect(stop.locator('.stop__number')).toHaveText('★');
  await expect(page.getByText("Finish Deep Sea or Giant's Playroom", { exact: true })).toBeVisible();
  await expect(page.locator('.stop__number')).toHaveText(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '★', '★']);
  await stop.click({ force: true });
  await expect(page.getByRole('status')).toHaveText("Finish Deep Sea or Giant's Playroom to open Big Grudge.");
});

test('once Big Grudge is open he can be picked, but the glow stays on the road', async ({ browser, baseURL }) => {
  const player = await PretendPlayer.connect(baseURL!, 'p3');
  for (const level of ['green-hills', 'dusty-dunes', 'frozen-peak', 'train-yard', 'deep-sea'] as const) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
  const page = await device(browser);
  await toMap(page, 'Player 3');
  const stop = page.getByRole('button', { name: /^Boss fight, Big Grudge\./ });
  await expect(stop).not.toHaveAttribute('aria-disabled');
  await expect(stop).not.toHaveClass(/is-newest/);
  await expect(page.locator('.stop.is-newest')).toHaveAttribute('data-level', 'cloud-islands');
  await expect(page.locator('.stop.is-newest')).toBeFocused();
  await pickLevel(page, 'Big Grudge');
  await expect(page.getByRole('meter', { name: "Big Grudge's health" })).toBeVisible();
});

for (const [name, width, height] of [
  ['iPhone SE', 667, 375],
  ['iPhone', 844, 390],
  ['iPhone 16 Pro Max', 956, 440],
  ['iPad', 1194, 834],
  ['small iPad', 1024, 768],
] as const) {
  test(`on the ${name}, no stop or label touches another, and Big Grudge is beside the bend`, async ({ browser }) => {
    const page = await device(browser, width, height);
    await toMap(page, 'Player 2');
    await expect(page.locator('.map')).toHaveClass(/is-settled/);
    const { stops, bend, road, scrolls } = await page.evaluate(() => {
      const box = ({ left, top, right, bottom }: DOMRect) => ({ left, top, right, bottom });
      /** Each line of the words by itself: a name on two lines has a box wider than either. */
      const lines = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].map(box);
      };
      const map = document.querySelector('.map')!;
      const bed = document.querySelector<SVGPathElement>('.map__road-bed')!;
      const halfWidth = parseFloat(getComputedStyle(bed).strokeWidth) / 2;
      const board = document.querySelector('.map__board')!.getBoundingClientRect();
      const [, bendX, bendY] = bed.getAttribute('d')!.match(/Q\S+ \S+ (\S+) (\S+)T/)!;
      return {
        stops: [...document.querySelectorAll<HTMLElement>('.stop')].map((stop) => ({
          id: stop.dataset.level!,
          disc: box(stop.querySelector('.stop__disc')!.getBoundingClientRect()),
          words: [...stop.querySelectorAll('.stop__name, .stop__note')].flatMap(lines),
        })),
        bend: { right: board.left + Number(bendX) + halfWidth, y: board.top + Number(bendY) },
        road: {
          halfWidth,
          points: Array.from({ length: Math.ceil(bed.getTotalLength() / 4) }, (_, i) => {
            const { x, y } = bed.getPointAtLength(i * 4);
            return { x: board.left + x, y: board.top + y };
          }),
        },
        scrolls: map.scrollWidth > map.clientWidth || map.scrollHeight > map.clientHeight,
      };
    });
    expect(scrolls).toBe(false);
    const shapes = stops.flatMap(({ id, disc, words }) => [disc, ...words].map((shape) => ({ id, ...shape })));
    for (const [i, a] of shapes.entries()) {
      expect(a.left, a.id).toBeGreaterThanOrEqual(0);
      expect(a.right, a.id).toBeLessThanOrEqual(width);
      expect(a.bottom, a.id).toBeLessThanOrEqual(height);
      for (const b of shapes.slice(i + 1).filter((other) => other.id !== a.id)) {
        const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
      }
    }
    const find = (id: string) => stops.find((stop) => stop.id === id)!;
    const grudge = find('big-grudge');
    expect(grudge.disc.right - grudge.disc.left).toBeGreaterThanOrEqual(44);
    // Some of the spur shows, and no words lie on the road near the bend.
    expect(grudge.disc.left - bend.right).toBeGreaterThan(8);
    for (const { id, words } of [grudge, find('giants-playroom'), find('deep-sea')]) {
      for (const { left, top, right, bottom } of words) {
        const gaps = road.points.map(({ x, y }) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom)));
        expect(Math.min(...gaps), `${id}'s words and the road`).toBeGreaterThanOrEqual(road.halfWidth);
      }
    }
    // Halfway: level with the middle of the bend.
    expect(Math.abs((grudge.disc.top + grudge.disc.bottom) / 2 - bend.y)).toBeLessThan(3);
    expect(grudge.disc.top).toBeGreaterThan(find('giants-playroom').disc.top);
    expect(grudge.disc.bottom).toBeLessThan(find('deep-sea').disc.bottom);
    await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/map-${name.replaceAll(' ', '-')}.png` });
  });
}

test('a closed level says why, and starts nothing', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page);
  // Marked aria-disabled, so Playwright won't tap it unless told; a finger can.
  await page.getByRole('button', { name: /^Level 10, Moon Base\./ }).click({ force: true });
  await expect(page.getByRole('status')).toHaveText('Finish Cloud Islands to open Moon Base.');
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
});

test('the keyboard picks a level, and the map button comes back to the map', async ({ browser }) => {
  const page = await device(browser);
  await toMap(page);
  await page.keyboard.press('Enter');
  const back = page.getByRole('button', { name: 'Back to the map' });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await page.getByRole('button', { name: 'Garage' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
});

test('on a phone held sideways, every stop is on screen and none overlap', async ({ browser }) => {
  const page = await device(browser, 932, 430);
  await toMap(page);
  const boxes = await page.locator('.stop__disc').evaluateAll((discs) =>
    discs.map((d) => {
      const r = d.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }),
  );
  for (const [i, a] of boxes.entries()) {
    expect(a.left).toBeGreaterThanOrEqual(0);
    expect(a.right).toBeLessThanOrEqual(932);
    expect(a.bottom).toBeLessThanOrEqual(430);
    for (const b of boxes.slice(i + 1)) {
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      expect(apart, 'two stops overlap').toBe(true);
    }
  }
  await expect(page.locator('.map')).toHaveClass(/is-settled/);
  await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/map-iphone.png` });
});

test('together: either player picks, and both go to that level', async ({ browser }) => {
  const one = await device(browser);
  await one.goto('/');
  await one.getByRole('radio', { name: 'Player 1' }).click();
  await one.getByRole('button', { name: 'Play together' }).click();
  await one.getByRole('button', { name: 'New game' }).click();
  const label = await one.getByRole('img', { name: /^Game code/ }).getAttribute('aria-label');
  const code = label!.replace('Game code ', '').replace(/ /g, '');
  const two = await device(browser);
  await two.goto(`/?join=${code}`);
  await two.getByRole('radio', { name: 'Player 2' }).click();
  await two.getByRole('button', { name: `Join game ${code}` }).click();

  await one.getByRole('button', { name: 'Go and explore' }).click();
  await two.getByRole('button', { name: 'Go and explore' }).click();
  await expect(one.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await pickLevel(two);
  await expect(one.getByRole('status')).toHaveText('Player 2 picked Green Hills!');
  await expect(two.getByRole('status')).toHaveText('You picked Green Hills!');
  await expect(one.getByRole('button', { name: 'Back to the map' })).toBeVisible();
  await expect(two.getByRole('button', { name: 'Back to the map' })).toBeVisible();

  // Player 1 goes back to the map: Player 2 is shown on Green Hills, and a reload stays on the map.
  await one.getByRole('button', { name: 'Back to the map' }).click();
  await expect(one.getByRole('button', { name: /Green Hills\..*Player 2 is here\./ })).toBeVisible();
  await one.reload();
  await expect(one.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
});

test('together: when the room has gone, a tap on the map still starts the level', async ({ browser }) => {
  const { one, two, wire } = await bothOnTheMap(browser);
  await two.close();
  await wire.hears((m) => m.t === 'room' && m.room.members.some((member) => !member.connected));
  // What the server says to someone back after their room has closed.
  wire.tell({ t: 'roomGone', reason: 'notFound' });
  await pickLevel(one);
  await expect(one.getByRole('button', { name: 'Back to the map' })).toBeVisible();
});

test('together: a pick that never arrived can be made again', async ({ browser }) => {
  const { one, two, wire } = await bothOnTheMap(browser);
  wire.lose('pickLevel');
  await pickLevel(one);
  await expect.poll(() => wire.lost).toBe(1);
  // Any news of the room: nothing on the map changes, but it can be tapped again.
  wire.tellRoomAgain();
  await pickLevel(one);
  for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the map' })).toBeVisible();
});

/** Two players on the map, with a hand on Player 1's connection. */
async function bothOnTheMap(browser: Browser) {
  const { one, two } = await meet(browser);
  const wire = await tapTheWire(one);
  await one.reload();
  for (const page of [one, two]) await page.getByRole('button', { name: 'Go and explore' }).click();
  for (const page of [one, two]) await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  return { one, two, wire };
}
