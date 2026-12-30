/** The helicopter's two buttons (Stage 106): it stays where it's left, and both fit with every other button. */
import { expect, test, type Page } from '@playwright/test';
import { choosePlayer } from './devices.ts';
import { demoBuild } from '../../shared/build.ts';
import { CHESTS } from '../../shared/level/chests.ts';
import { fit, switchBody } from '../../shared/rules/build.ts';
import { pickLevel } from './map.ts';
import { PretendPlayer } from './pretendPlayer.ts';

const SCREENS = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;

async function newGame(player: PretendPlayer): Promise<void> {
  player.say({ t: 'startOver', players: ['p3'] });
  await player.hears((m) => m.t === 'startOverDone' && m.ok);
  player.leave();
}

/** Player 3 in Green Hills, in a helicopter with as many buttons as one can have. */
test.beforeEach(async ({ page, baseURL }) => {
  await newGame(await PretendPlayer.connect(baseURL!, 'p3'));
  const player = await PretendPlayer.connect(baseURL!, 'p3');
  player.say({ t: 'openChest', chestId: CHESTS.find((chest) => chest.part === 'grab')!.id });
  await player.hears((m) => m.t === 'collection' && m.found === 'grab');
  const build = fit(switchBody(demoBuild(), 'helicopter'), 'grab', 'nose');
  player.say({ t: 'build', build });
  player.say({ t: 'hello', profile: 'p3', device: 'pretend-p3' });
  await player.hears((m) => m.t === 'profile' && m.profile.build.parts.nose === 'grab');
  player.leave();
  await page.goto('/');
  await choosePlayer(page, 'Player 3');
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(button(page, 'Lift')).toBeVisible();
});

test.afterEach(async ({ baseURL }) => newGame(await PretendPlayer.connect(baseURL!, 'p3')));

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('every button fits, and none covers another, on any screen', async ({ page }) => {
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/heli-${width}x${height}.png` });
    const names = ['Drive left', 'Drive right', 'Boost', 'Fire', 'Grab', 'Lift', 'Down', 'Back to the garage', 'Back to the map', 'Start the level again'];
    const boxes = await Promise.all(names.map(async (name) => ({ name, ...(await button(page, name).boundingBox())! })));
    for (const [i, a] of boxes.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height, `${a.name} on ${width} by ${height}`).toBe(true);
      expect(Math.min(a.width, a.height), `${a.name} is big enough to tap on ${width} by ${height}`).toBeGreaterThanOrEqual(44);
      for (const b of boxes.slice(i + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart, `${a.name} and ${b.name} on ${width} by ${height}`).toBe(true);
      }
    }
  }
});

test('Down is a button and a key, and is let go when the finger is', async ({ page }) => {
  const down = button(page, 'Down');
  await page.keyboard.down('ArrowDown');
  await expect(down).toHaveClass(/is-held/);
  await page.keyboard.up('ArrowDown');
  await expect(down).not.toHaveClass(/is-held/);
  await down.dispatchEvent('pointerdown', { pointerId: 9 });
  await expect(down).toHaveClass(/is-held/);
  await down.dispatchEvent('pointerup', { pointerId: 9 });
  await expect(down).not.toHaveClass(/is-held/);
});
