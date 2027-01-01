/** The passcode door of the game on the internet, in front of a server of its own. */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { closeDevices, newDevice } from './devices.ts';

const PORT = Number(process.env.E2E_PORT ?? 8099) + 60;
const AT = `http://localhost:${PORT}`;
const SIZES = [[568, 320], [844, 390], [390, 844], [637, 220], [1194, 834]] as const;
let server: ChildProcess;

async function start(passcode: string): Promise<void> {
  const DATA_DIR = await mkdtemp(path.join(os.tmpdir(), 'build-and-fight-door-'));
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), DATA_DIR, ONLINE: '1', PLAIN_HTTP: '1', PASSCODE: passcode }, stdio: 'ignore' });
  await expect.poll(() => fetch(`${AT}/healthz`).then((answer) => answer.status, () => 0), { timeout: 20_000 }).toBe(200);
}

async function stop(): Promise<void> {
  if (server.exitCode !== null) return;
  const gone = new Promise((resolve) => server.once('exit', resolve));
  server.kill('SIGTERM');
  await gone;
}

test.beforeEach(() => start('wobbly purple rhino'));
test.afterEach(async () => {
  await closeDevices();
  await stop();
});

test('a stranger sees the door, a wrong guess is kindly refused, and the right one lets them in for good', async ({ browser }) => {
  const page = await newDevice(browser);
  await page.goto(`${AT}/?join=ACDE`);
  await expect(page.getByRole('heading', { name: "What's the passcode?" })).toBeVisible();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    const button = page.getByRole('button', { name: 'Go!' });
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(page.getByLabel('Passcode')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath(`door-${width}x${height}.png`) });
  }
  const field = page.getByLabel('Passcode');
  await field.fill('purple rhino');
  await field.press('Enter');
  await expect(page.getByRole('status')).toHaveText("That's not it. Try again!");
  await expect(field).toBeFocused();
  await field.fill('Wobbly Purple Rhino');
  await page.getByRole('button', { name: 'Go!' }).click();
  // In, at the same address, and the live connection as well: the players are listed.
  await expect(page.getByRole('button', { name: /Player 1/ })).toBeVisible({ timeout: 15_000 });
  await page.goto(AT);
  await expect(page.getByRole('button', { name: /Player 1/ })).toBeVisible();
});

test('a new passcode sends a page that was open back to the door', async ({ browser }) => {
  const page = await newDevice(browser);
  await page.goto(AT);
  await page.getByLabel('Passcode').fill('wobbly purple rhino');
  await page.getByRole('button', { name: 'Go!' }).click();
  await expect(page.getByRole('button', { name: /Player 1/ })).toBeVisible({ timeout: 15_000 });
  await stop();
  await start('grumpy yellow kettle');
  await expect(page.getByRole('heading', { name: "What's the passcode?" })).toBeVisible({ timeout: 20_000 });
});
