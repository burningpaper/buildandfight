import { expect, test, type Page } from '@playwright/test';
import type { ServerMessage } from '../../shared/protocol.ts';
import { DISTANCES, Road } from '../support/farAway.ts';
import { closeDevices, meet } from './devices.ts';
import { onTheMap, pickLevel } from './map.ts';

test.afterEach(closeDevices);

/** Robots this page has been told are destroyed. Only sees connections opened after this call. */
function destroyedRobots(page: Page): string[] {
  const destroyed: string[] = [];
  page.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      const message = JSON.parse(String(payload)) as ServerMessage;
      if (message.t !== 'robotEvents') return;
      for (const event of message.news.events) if (event.type === 'robotDestroyed') destroyed.push(event.id);
    }),
  );
  return destroyed;
}

test('two houses, and a server in London: they fight together, and a lost connection comes back', async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  // FAR_PORT: for a machine where only some ports are free to use.
  const road = await Road.open(Number(new URL(baseURL!).port), DISTANCES.london, Number(process.env.FAR_PORT ?? 0));
  try {
    const errors: string[] = [];
    const { one, two } = await meet(browser, road.url);
    for (const page of [one, two]) {
      page.on('pageerror', (error) => errors.push(error.message));
      await page.getByRole('button', { name: 'Go and explore' }).click();
    }
    for (const page of [one, two]) await onTheMap(page);
    // Whoever is far away picks, and both go.
    await pickLevel(two);
    for (const page of [one, two]) await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

    // The connection breaks, and comes back: still the same game.
    const destroyed = destroyedRobots(two);
    road.cut();
    await expect(one.locator('.dropout')).toContainText('Waiting for Player 2…');
    await two.waitForTimeout(3000);
    road.mend();
    await expect(one.getByText('Player 2 is back!')).toBeVisible({ timeout: 15_000 });
    await expect(one.locator('.dropout')).toHaveCount(0);

    for (const page of [one, two]) {
      await page.keyboard.down('ArrowRight');
      await page.getByRole('button', { name: 'Fire' }).dispatchEvent('pointerdown', { pointerId: 9 });
    }
    await expect.poll(() => destroyed.length, { timeout: 45_000 }).toBeGreaterThan(0);
    expect(new Set(destroyed).size).toBe(destroyed.length);
    expect(errors).toEqual([]);
  } finally {
    await road.close();
  }
});
