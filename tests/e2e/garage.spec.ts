import { pickLevel } from './map.ts';
import { expect, test, type Page } from '@playwright/test';

async function openGarage(page: Page, player: 'Player 1' | 'Player 2' = 'Player 1'): Promise<void> {
  await page.goto('/');
  await page.getByRole('radio', { name: player }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeVisible();
}

test('picking a part shows every place it can go, and nowhere else', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('button', { name: /^Booster:/ }).click();
  await expect(page.locator('.mount')).toHaveCount(1);
  await page.getByRole('button', { name: /^Cannon:/ }).click();
  // rear deck, bonnet, cabin roof are free or swappable; the middle holds the cabin
  await expect(page.locator('.mount')).toHaveCount(4);
});

test('parts can be fitted, swapped and removed by tapping', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('button', { name: /^Wing:/ }).click();
  await page.getByRole('button', { name: 'Fit the wing to the bonnet' }).click();
  await expect(page.locator('.part--wing')).toHaveCount(1);
  await page.getByRole('button', { name: /^Engine:/ }).click();
  await page.getByRole('button', { name: 'Fit the engine to the bonnet' }).click();
  await expect(page.locator('.part--wing')).toHaveCount(0);
  await page.getByRole('button', { name: 'Take the engine off the bonnet' }).click();
  await expect(page.locator('.part[data-mount="bonnet"]')).toHaveCount(0);
});

test('a car needs a cabin and two wheels to leave', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('button', { name: 'Start again' }).click();
  const go = page.locator('.garage__go');
  await expect(go).toHaveText('Add a cabin and wheels');
  await page.getByRole('button', { name: 'Fit the cabin to the middle' }).click();
  await expect(go).toHaveText('Add wheels');
  await page.getByRole('button', { name: /^Wheel:/ }).click();
  await page.getByRole('button', { name: 'Fit the wheel to the back axle' }).click();
  await page.getByRole('button', { name: 'Fit the wheel to the front axle' }).click();
  await expect(go).toHaveText('Go and explore');
});

test('the build is still there after closing Safari and coming back', async ({ browser }) => {
  const first = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const page = await first.newPage();
  await openGarage(page, 'Player 2');
  await page.getByRole('button', { name: /^Cannon:/ }).click();
  await page.getByRole('button', { name: 'Fit the cannon to the bonnet' }).click();
  await page.waitForTimeout(800); // the garage batches saves for a moment
  await first.close();

  // A brand-new browser has no cache at all: only the server's save can bring it back.
  const second = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const again = await second.newPage();
  await openGarage(again, 'Player 2');
  await expect(again.locator('.part[data-mount="bonnet"].part--cannon')).toHaveCount(1);
  await second.close();
});

test('drives what was built, and the garage button comes back', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Drive right' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Boost' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeVisible();
});

test('on a phone in Safari, the spots to fit a part never overlap', async ({ browser }) => {
  // An iPhone 16 Pro Max on its side, less Safari's bars and the notch and home-bar safe areas.
  const context = await browser.newContext({ viewport: { width: 838, height: 319 }, hasTouch: true });
  const page = await context.newPage();
  await openGarage(page);
  for (const part of [/^Cannon:/, /^Engine:/, /^Wing:/]) {
    await page.getByRole('button', { name: part }).click();
    const boxes = await page.locator('.mount').evaluateAll((mounts) =>
      mounts.map((mount) => mount.getBoundingClientRect().toJSON() as DOMRect),
    );
    expect(boxes.length).toBeGreaterThan(1);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `spots ${i} and ${j} overlap`).toBe(true);
      }
    }
  }
  await context.close();
});

for (const [width, height] of [
  [838, 319],
  [956, 440],
  [765, 264],
  [637, 220],
] as const) {
  test(`at ${width} x ${height} the Go button is on screen, uncovered, and works`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await context.newPage();
    await openGarage(page);
    const go = page.getByRole('button', { name: 'Go and explore' });
    const box = await go.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(height);
    const onTop = await go.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
    });
    expect(onTop, 'something covers the Go button').toBe(true);
    await go.click();
    await pickLevel(page);
    await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
    await context.close();
  });
}
