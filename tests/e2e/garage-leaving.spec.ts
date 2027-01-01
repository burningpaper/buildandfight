/**
 * A vehicle is just as it was left, whichever way you leave the garage, in a
 * hurry or not, with the Wi-Fi on or off (Stage 126).
 *
 * Each test has a player of its own with every part, written straight into
 * the server's folder of saves: finding them all would take hours.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { CHEST_PRIZES } from '../../shared/parts.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';
import { tapTheWire } from './wire.ts';

const SAVES = `.e2e-data${process.env.E2E_PORT ? `/${process.env.E2E_PORT}` : ''}`;
let players = 0;
const made: string[] = [];

type BodyName = 'Car' | 'Helicopter' | 'Walker';
const BODIES: BodyName[] = ['Car', 'Helicopter', 'Walker'];
const radio = (page: Page, name: BodyName) => page.getByRole('radio', { name, exact: true });

/** Somebody new, with every chest's prize. */
async function makePlayer(): Promise<string> {
  const name = `Lea${process.pid}x${++players}`;
  const save = { name, foundParts: [...CHEST_PRIZES, 'monster'], openedChests: [], foundPieces: [], finishedLevels: [] };
  const id = `p${name.toLowerCase()}`;
  await writeFile(path.join(SAVES, `${id}.json`), JSON.stringify(save));
  made.push(id);
  return name;
}

/** There's only room for twenty players, and other tests need some of it. */
test.afterEach(async ({ context, baseURL }) => {
  await context.close();
  for (const id of made.splice(0)) {
    await expect(async () => {
      const player = await PretendPlayer.connect(baseURL!, 'p3');
      player.say({ t: 'deletePlayer', profile: id });
      await player.hears((m) => m.t === 'playerDeleted' && m.profile === id, 1).finally(() => player.leave());
    }).toPass({ timeout: 10_000 });
  }
});

async function enter(page: Page, name: string): Promise<void> {
  await page.getByLabel("Who's playing?").selectOption({ label: name });
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeVisible();
}

/** Everything on the vehicle, by place, and how many pictures it's drawn with, which counts its springs. */
const look = (page: Page) =>
  page.locator('.garage__svg').evaluate((svg) => {
    const parts = [...svg.querySelectorAll('[data-mount]')].map((p) => `${p.getAttribute('data-mount')}: ${/part--(?!new)\w+/.exec(p.getAttribute('class')!)?.[0]}`);
    return [...parts.sort(), `pictures: ${svg.querySelectorAll('image').length}`];
  });

/** A finger's taps with no wait between them: each a tile, then a place, then maybe a way out. */
const tapFast = (page: Page, ...buttons: string[]) =>
  page.evaluate((all) => {
    for (const selector of all) document.querySelector<HTMLElement>(selector)!.click();
  }, buttons);

const CHANGE: Record<BodyName, string[]> = {
  Car: ['[data-part="monster"]', '.mount[data-mount="rearAxle"]', '.mount[data-mount="frontAxle"]', '[data-part="spring"]', '.mount[data-mount="rearAxle"]', '[data-part="wing"]', '.mount[data-mount="bonnet"]'],
  Helicopter: ['[data-part="turbo"]', '.mount[data-mount="rotor"]', '[data-part="wing"]', '.mount[data-mount="bonnet"]'],
  Walker: ['[data-part="drill"]', '.mount[data-mount="nose"]', '[data-part="wing"]', '.mount[data-mount="bonnet"]'],
};

/** Each way out, and back in. `last` is what's tapped in the garage, so a hurry can include it. */
const WAYS: { name: string; last: string | null; back(page: Page, name: string): Promise<Page | void> }[] = [
  { name: 'the start screen', last: '.back-button', back: enter },
  {
    name: 'the start screen, with somebody else playing in between',
    last: '.back-button',
    async back(page, name) {
      await enter(page, 'Player 2');
      await page.locator('.back-button').click();
      await enter(page, name);
    },
  },
  {
    name: 'the map',
    last: '.garage__go',
    async back(page) {
      await page.locator('.map__garage').click();
    },
  },
  {
    name: 'a level',
    last: '.garage__go',
    async back(page) {
      await pickLevel(page);
      await page.getByRole('button', { name: 'Back to the garage' }).click();
    },
  },
  {
    name: 'a reload',
    last: null,
    async back(page, name) {
      await page.reload();
      await enter(page, name);
    },
  },
  {
    name: 'closing the page',
    last: null,
    async back(page, name) {
      const next = await page.context().newPage();
      await page.close({ runBeforeUnload: false });
      await next.goto('/');
      await enter(next, name);
      return next;
    },
  },
];

for (const { name: way, last, back } of WAYS) {
  for (const pace of ['unhurried', 'quick'] as const) {
    test(`by ${way}, ${pace}`, async ({ page: first }) => {
      let page = first;
      const name = await makePlayer();
      await page.goto('/');
      await enter(page, name);
      for (const body of BODIES) {
        await radio(page, body).click();
        const before = await look(page);
        await tapFast(page, ...CHANGE[body]);
        const left = await look(page);
        expect(left).not.toEqual(before);
        if (pace === 'unhurried') await page.waitForTimeout(600);
        if (last) await tapFast(page, last);
        page = (await back(page, name)) ?? page;
        await expect(radio(page, body)).toHaveAttribute('aria-checked', 'true');
        expect(await look(page), body).toEqual(left);
      }
    });
  }
}

for (const trouble of ['the Wi-Fi off', 'a connection that has died unnoticed'] as const) {
  for (const { name: way, last, back } of WAYS.filter(({ name }) => ['the start screen', 'the map', 'closing the page'].includes(name))) {
    test(`by ${way}, with ${trouble}`, async ({ page: first }) => {
      let page = first;
      const name = await makePlayer();
      const wire = await tapTheWire(page);
      await page.goto('/');
      await enter(page, name);
      await wire.hears((m) => m.t === 'profile');
      await page.waitForTimeout(300);
      if (trouble === 'the Wi-Fi off') await wire.cut();
      else wire.goQuiet();
      await tapFast(page, ...CHANGE.Car);
      const left = await look(page);
      await page.waitForTimeout(400);
      if (last) await tapFast(page, last);
      if (trouble !== 'the Wi-Fi off') await wire.cut();
      // A page that's closing never sees the Wi-Fi come back. The next one does.
      if (way !== 'closing the page') wire.mend();
      page = (await back(page, name)) ?? page;
      await page.waitForTimeout(1500);
      expect(await look(page)).toEqual(left);
      // And the server has it: a browser that remembers nothing sees it too.
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await enter(page, name);
      await expect.poll(() => look(page)).toEqual(left);
    });
  }
}

test('parts and paint put on one vehicle, or taken off it, leave the others alone', async ({ page }) => {
  const name = await makePlayer();
  await page.goto('/');
  await enter(page, name);
  const left: Partial<Record<BodyName, string[]>> = {};
  const first: Partial<Record<BodyName, string[]>> = {};
  const seeAll = async (into: typeof left) => {
    for (const body of BODIES) {
      await radio(page, body).click();
      into[body] = await look(page);
    }
  };
  await seeAll(first);

  // The car: the cannon comes off, monster wheels and a wing go on, and it's painted.
  await radio(page, 'Car').click();
  await tapFast(page, '[data-part="cannon"]', '.mount[data-mount="cabinRoof"]', ...CHANGE.Car);
  left.Car = await look(page);
  expect(left.Car.join()).not.toContain('cannon');
  await page.getByRole('button', { name: 'Paint' }).click();
  await page.getByRole('radio', { name: 'Pink' }).first().click();
  const pinkBody = page.locator('.garage__svg image').first();
  const pink = await pinkBody.getAttribute('href');
  await page.getByRole('button', { name: 'Paint' }).click();
  for (const body of ['Helicopter', 'Walker'] as const) {
    await radio(page, body).click();
    expect(await look(page), body).toEqual(first[body]);
    expect(await page.locator('.garage__svg').innerHTML()).not.toContain(encodeURIComponent('#ff6fbd'));
  }

  // Then the other two, and everything is still there after a reload.
  for (const body of ['Helicopter', 'Walker'] as const) {
    await radio(page, body).click();
    await tapFast(page, ...CHANGE[body]);
    left[body] = await look(page);
  }
  await page.reload();
  await enter(page, name);
  await expect(radio(page, 'Walker')).toHaveAttribute('aria-checked', 'true');
  const after: typeof left = {};
  await seeAll(after);
  expect(after).toEqual(left);
  await radio(page, 'Car').click();
  expect(await pinkBody.getAttribute('href')).toBe(pink);
});

test('left on another vehicle, each still has its own parts', async ({ page }) => {
  const name = await makePlayer();
  await page.goto('/');
  await enter(page, name);
  const left: Partial<Record<BodyName, string[]>> = {};
  for (const body of BODIES) {
    await radio(page, body).click();
    await tapFast(page, ...CHANGE[body]);
    left[body] = await look(page);
  }
  await page.locator('.back-button').click();
  await enter(page, name);
  for (const body of BODIES) {
    await radio(page, body).click();
    expect(await look(page), body).toEqual(left[body]);
  }
});

test('Undo is only for the vehicle that was cleared, and goes when you switch', async ({ page }) => {
  const name = await makePlayer();
  await page.goto('/');
  await enter(page, name);
  const car = await look(page);
  await radio(page, 'Helicopter').click();
  await page.getByRole('button', { name: 'Start again' }).click();
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await expect(undo).toBeVisible();
  await radio(page, 'Car').click();
  await expect(undo).toBeHidden();
  expect(await look(page)).toEqual(car);
});
