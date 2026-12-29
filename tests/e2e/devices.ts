import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

/** Every browser a test opens, closed after it: left open, they slow later tests to a crawl. */
const opened: BrowserContext[] = [];

export async function closeDevices(): Promise<void> {
  await Promise.all(opened.splice(0).map((context) => context.close()));
}

export async function newDevice(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  opened.push(context);
  return context.newPage();
}

export async function openAs(browser: Browser, player: 'Player 1' | 'Player 2'): Promise<Page> {
  const page = await newDevice(browser);
  await page.goto('/');
  await page.getByRole('radio', { name: player }).click();
  return page;
}

/** Player 1 makes a game, Player 2 types the code. Returns both pages in their garages. */
export async function meet(browser: Browser): Promise<{ one: Page; two: Page; code: string }> {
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
