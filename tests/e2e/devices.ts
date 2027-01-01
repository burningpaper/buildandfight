import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

/** Every browser a test opens, closed after it: left open, they slow later tests to a crawl. */
const opened: BrowserContext[] = [];

export async function closeDevices(): Promise<void> {
  await Promise.all(opened.splice(0).map((context) => context.close()));
}

/** `address`: the game's, if this device gets to it by a road of its own (tests/support/farAway.ts). */
export async function newDevice(browser: Browser, address?: string): Promise<Page> {
  const context = await browser.newContext({ ...(address ? { baseURL: address } : {}), viewport: { width: 1194, height: 834 }, hasTouch: true });
  opened.push(context);
  return context.newPage();
}

export async function openAs(browser: Browser, player: 'Player 1' | 'Player 2' | 'Player 3', address?: string): Promise<Page> {
  const page = await newDevice(browser, address);
  await page.goto('/');
  await choosePlayer(page, player);
  return page;
}

/** On another device: types the code, and lands in the garage. */
export async function joinAs(browser: Browser, player: 'Player 2' | 'Player 3', code: string, address?: string): Promise<Page> {
  const page = await openAs(browser, player, address);
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByLabel(/Game code/).fill(code.toLowerCase());
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  return page;
}

/** Player 1 makes a game, Player 2 types the code, from `address` if there is one. Returns both pages in their garages. */
export async function meet(browser: Browser, address?: string): Promise<{ one: Page; two: Page; code: string }> {
  const one = await openAs(browser, 'Player 1');
  await one.getByRole('button', { name: 'Play together' }).click();
  await one.getByRole('button', { name: 'New game' }).click();
  const codeBox = one.getByRole('img', { name: /^Game code/ });
  await expect(codeBox).toBeVisible();
  const code = (await codeBox.getAttribute('aria-label'))!.replace('Game code ', '').replace(/ /g, '');
  expect(code).toMatch(/^[A-Z]{4}$/);
  await expect(one.getByText('Waiting for a friend…')).toBeVisible();

  const two = await joinAs(browser, 'Player 2', code, address);
  await expect(one.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  await expect(two.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  return { one, two, code };
}

/** All three in their garages. */
export async function meetThree(browser: Browser): Promise<{ one: Page; two: Page; three: Page; code: string }> {
  const { one, two, code } = await meet(browser);
  const three = await joinAs(browser, 'Player 3', code);
  await expect(one.getByRole('heading', { name: 'Player 3 is building too' })).toBeVisible();
  return { one, two, three, code };
}

/**
 * Picks a player from the list on the start screen. This page then counts as
 * the same device as a PretendPlayer with that player, so a test can find them
 * a part while they play: a different device would be turned away.
 */
export async function choosePlayer(page: Page, name: string): Promise<void> {
  await page.evaluate((id) => localStorage.setItem('bnf.device', id), `pretend-${name.replace('Player ', 'p')}`);
  await page.getByLabel("Who's playing?").selectOption({ label: name });
}
