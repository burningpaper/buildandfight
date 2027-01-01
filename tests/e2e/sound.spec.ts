import { pickLevel } from './map.ts';
import { startingBuild } from './pretendPlayer.ts';
import { expect, test, type Page } from '@playwright/test';
import { choosePlayer } from './devices.ts';
import { SOUND_NAMES } from '../../client/src/audio/recipes.ts';

/** Counts the sounds that really start, in the browser's own audio. */
async function countSounds(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const counted = window as unknown as { started: number };
    counted.started = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      counted.started++;
      return start.apply(this, args);
    };
  });
  return () => page.evaluate(() => (window as unknown as { started: number }).started);
}

test('firing makes a noise, until the sound is turned off, and that is remembered', async ({ page, baseURL }) => {
  await startingBuild(baseURL!);
  const errors: string[] = [];
  page.on('console', (message) => message.text().includes('[sound]') && errors.push(message.text()));
  const started = await countSounds(page);
  const drive = async () => {
    await choosePlayer(page, 'Player 1');
    await page.getByRole('button', { name: 'Play alone' }).click();
    await page.getByRole('button', { name: 'Go and explore' }).click();
    await pickLevel(page);
    await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  };
  await page.goto('/');
  await drive();
  await page.keyboard.down('KeyF');
  await expect.poll(started).toBeGreaterThan(3);

  await page.getByRole('button', { name: 'Turn the sound off' }).click();
  const after = await started();
  await page.waitForTimeout(1500);
  expect(await started()).toBe(after);
  await page.keyboard.up('KeyF');

  await page.reload();
  await drive();
  await page.keyboard.down('KeyF');
  await page.waitForTimeout(1500);
  expect(await started()).toBe(0);
  await page.getByRole('button', { name: 'Turn the sound on' }).click();
  await expect.poll(started).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('the listening page plays every sound, from the very first tap', async ({ page }) => {
  const started = await countSounds(page);
  await page.goto('/?gallery=sounds');
  const cards = page.locator('[data-sound]');
  await expect(cards).toHaveCount(SOUND_NAMES.length);
  await cards.first().click();
  await expect.poll(started).toBe(1);
  for (let i = 1; i < SOUND_NAMES.length; i++) {
    // Only so many play at once. All of them in one go is more than that, so halfway the first ones get time to finish.
    if (i === Math.floor(SOUND_NAMES.length / 2)) await page.waitForTimeout(2500);
    await cards.nth(i).click();
    await expect.poll(started, { message: `${await cards.nth(i).getAttribute('data-sound')} plays` }).toBe(i + 1);
  }
  await page.getByRole('button', { name: 'Play a fight' }).click();
  await expect.poll(started, { timeout: 12_000 }).toBeGreaterThan(40);
});
