import { pickLevel } from './map.ts';
import { expect, test, type Page } from '@playwright/test';
import { choosePlayer } from './devices.ts';

async function openGarage(page: Page, player: 'Player 1' | 'Player 2' = 'Player 1'): Promise<void> {
  await page.goto('/');
  await choosePlayer(page, player);
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeVisible();
}

/**
 * Builds are saved, and every test here plays as Player 1, so a test that
 * changes the car puts it back. A helicopter test ends by switching back to the car and checking, after a reload, that the
 * server really has the car, so the tests after it start from a car.
 */
async function backToCar(page: Page): Promise<void> {
  await page.getByRole('radio', { name: 'Car' }).click();
  await expect(page.locator('.part[data-mount$="Axle"]')).toHaveCount(2);
  await expectSaved(page, () => expect(page.getByRole('radio', { name: 'Car' })).toHaveAttribute('aria-checked', 'true', { timeout: 1000 }));
}

/** Reloads Player 1's garage until `check` passes: the server has the build. */
async function expectSaved(page: Page, check: () => Promise<void>): Promise<void> {
  await expect(async () => {
    await page.reload();
    await choosePlayer(page, 'Player 1');
    await page.getByRole('button', { name: 'Play alone' }).click();
    await check();
  }).toPass({ timeout: 10_000 });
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
  // Undo brings the whole car back, so the tests after this one start with it.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.part--booster')).toHaveCount(1);
  await expectSaved(page, () => expect(page.locator('.part--booster')).toHaveCount(1, { timeout: 1000 }));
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
  await expect(page.getByRole('button', { name: 'Lift' })).toHaveCount(0);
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

test('switching to the helicopter leaves the car as it was, and the other way round', async ({ page }) => {
  await openGarage(page);
  const car = page.getByRole('radio', { name: 'Car' });
  const helicopter = page.getByRole('radio', { name: 'Helicopter' });
  await expect(car).toHaveAttribute('aria-checked', 'true');
  const wheelsBefore = await page.locator('.part[data-mount$="Axle"]').count();
  expect(wheelsBefore).toBe(2);

  await helicopter.click();
  await expect(helicopter).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.vehicle--helicopter .vehicle__rotor')).toHaveCount(1);
  await expect(page.locator('.part[data-mount$="Axle"]')).toHaveCount(0);
  await page.getByRole('button', { name: /^Wheel:/ }).click();
  await expect(page.locator('.mount')).toHaveCount(0);
  await expect(page.locator('.garage__hint')).toHaveText('Helicopters have skids, not wheels');
  await page.getByRole('button', { name: /^Wing:/ }).click();
  await page.getByRole('button', { name: 'Fit the wing to the bonnet' }).click();
  await expect(page.locator('.part--wing')).toHaveCount(1);

  // Arrow keys work like any radio group. The car has its wheels, and not the helicopter's wing.
  await helicopter.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(car).toHaveAttribute('aria-checked', 'true');
  await expect(car).toBeFocused();
  await expect(page.locator('.part[data-mount$="Axle"]')).toHaveCount(2);
  await expect(page.locator('.part--wing')).toHaveCount(0);
  await helicopter.click();
  await expect(page.locator('.part--wing')).toHaveCount(1);
  await page.getByRole('button', { name: /^Wing:/ }).click();
  await page.getByRole('button', { name: 'Take the wing off the bonnet' }).click();
  await backToCar(page);
});

test('a helicopter needs an engine, and Start again keeps it a helicopter', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('radio', { name: 'Helicopter' }).click();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('radio', { name: 'Helicopter' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.garage__go')).toHaveText('Add an engine to turn the rotor');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.garage__go')).toHaveText('Go and explore');
  await backToCar(page);
});

test('on a phone, the helicopter fits and its spots never overlap', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 838, height: 319 }, hasTouch: true });
  const page = await context.newPage();
  await openGarage(page);
  await page.getByRole('radio', { name: 'Helicopter' }).click();
  for (const part of [/^Cannon:/, /^Engine:/]) {
    await page.getByRole('button', { name: part }).click();
    const boxes = await page.locator('.mount').evaluateAll((mounts) =>
      mounts.map((mount) => mount.getBoundingClientRect().toJSON() as DOMRect),
    );
    expect(boxes.length).toBeGreaterThan(1);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `spots ${i} and ${j} overlap`).toBe(true);
      }
    }
  }
  await backToCar(page);
  await context.close();
});

test('after a reload as a helicopter, the car still has its wheels', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('radio', { name: 'Helicopter' }).click();
  await expect(page.locator('.part[data-mount$="Axle"]')).toHaveCount(0);
  await page.waitForTimeout(500); // let the save reach the server
  await page.reload();
  await choosePlayer(page, 'Player 1');
  await page.getByRole('button', { name: 'Play alone' }).click();
  await expect(page.getByRole('radio', { name: 'Helicopter' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Car' }).click();
  await expect(page.locator('.part--wheel')).toHaveCount(2);
  await expect(page.locator('.garage__go')).not.toContainText('wheel');
  await backToCar(page);
});

test('a helicopter flies in a level: it has a Lift button and no Hop, and comes back to the garage', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openGarage(page);
  await page.getByRole('radio', { name: 'Helicopter' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  const lift = page.getByRole('button', { name: 'Lift' });
  await expect(lift).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hop' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Fire' })).toBeVisible();
  // Up on the keyboard means Lift for a helicopter.
  await page.keyboard.down('ArrowUp');
  await expect(lift).toHaveClass(/is-held/);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowUp');
  await expect(lift).not.toHaveClass(/is-held/);
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await expect(page.getByRole('radio', { name: 'Helicopter' })).toHaveAttribute('aria-checked', 'true');
  expect(errors).toEqual([]);
  await backToCar(page);
});

/** The colour a picture in the garage's vehicle is painted: its file is a data URL, so the colour is in it. */
const paintedIn = (page: Page, picture: string, hex: string) =>
  expect.poll(() => page.locator(picture).first().getAttribute('href')).toContain(encodeURIComponent(hex));

test('paint goes on the body and the parts, drives into a level, and is still there after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openGarage(page);
  await page.getByRole('button', { name: 'Paint' }).click();
  await expect(page.getByRole('heading', { name: 'Paint shop' })).toBeVisible();
  await expect(page.locator('.mount')).toHaveCount(0);
  // The vehicle stays put on its stage, whatever tries to scroll it.
  expect(await page.locator('.garage__stage').evaluate((stage) => ((stage.scrollTop = 200), stage.scrollTop))).toBe(0);
  // Nothing painted yet: the player's own orange is the one ticked.
  await expect(page.getByRole('radio', { name: 'Orange' })).toBeChecked();
  await page.getByRole('radio', { name: 'Purple' }).click();
  await page.getByRole('radio', { name: 'Parts' }).click();
  await page.getByRole('radio', { name: 'Lime' }).click();
  await paintedIn(page, '.garage__svg .part--cabin', '#9149f5');
  await paintedIn(page, '.garage__svg .part--cannon', '#93db2e');

  // Paint is taken off again with the player's own colour, and arrow keys work.
  await page.getByRole('radio', { name: 'Body' }).click();
  await page.getByRole('radio', { name: 'Purple' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Pink' })).toBeChecked();
  await paintedIn(page, '.garage__svg .part--cabin', '#ff6fbd');

  await page.getByRole('button', { name: 'Paint' }).click();
  await expect(page.getByRole('button', { name: /^Wing:/ })).toBeVisible();
  await expectSaved(page, () => paintedIn(page, '.garage__svg .part--cabin', '#ff6fbd'));
  await paintedIn(page, '.garage__svg .part--cannon', '#93db2e');

  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Drive right' })).toBeVisible();
  expect(errors).toEqual([]);
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await page.getByRole('button', { name: 'Paint' }).click();
  await page.getByRole('radio', { name: 'Orange' }).click();
  await page.getByRole('radio', { name: 'Parts' }).click();
  await page.getByRole('radio', { name: 'Orange' }).click();
  await paintedIn(page, '.garage__svg .part--cannon', '#ff7a1a');
  await page.waitForTimeout(800); // the garage batches saves for a moment
});

test('"Start again" takes the parts off but keeps the paint, and goes back to the parts', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('button', { name: 'Paint' }).click();
  await page.getByRole('radio', { name: 'Teal' }).click();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByRole('heading', { name: 'Your parts' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit the cabin to the middle' }).click();
  await paintedIn(page, '.garage__svg .part--cabin', '#19c9bb');
  await page.getByRole('button', { name: 'Paint' }).click();
  await page.getByRole('radio', { name: 'Orange' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.part--booster')).toHaveCount(1);
  await paintedIn(page, '.garage__svg .part--cabin', '#ff7a1a');
  await page.waitForTimeout(800);
});

for (const [width, height] of [[838, 319], [637, 220]] as const) {
  test(`at ${width} x ${height} every colour can be reached and tapped`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await context.newPage();
    await openGarage(page, 'Player 2');
    // The Paint button shares the stage with the vehicle: it mustn't cover a spot for a part.
    await page.getByRole('button', { name: /^Cannon:/ }).tap();
    const covered = await page.locator('.mount').evaluateAll((mounts) =>
      mounts.filter((mount) => {
        const { left, top, width: w, height: h } = mount.getBoundingClientRect();
        return document.elementFromPoint(left + w / 2, top + h / 2)?.closest('.garage__tools') !== null;
      }).length,
    );
    expect(covered).toBe(0);
    await page.getByRole('button', { name: 'Paint' }).tap();
    for (const name of ['Black', 'Red', 'Blue']) {
      const swatch = page.getByRole('radio', { name });
      await swatch.tap();
      await expect(swatch).toBeChecked();
      const box = (await swatch.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
    await page.getByRole('button', { name: 'Paint' }).tap();
    await expect(page.getByRole('button', { name: 'Go and explore' })).toBeVisible();
    await page.waitForTimeout(800);
    await context.close();
  });
}

/** What a finger does, told straight to the page: Playwright has only one. */
const finger = (page: Page, part: string, type: string, pointerId: number, x = 200, y = 300) =>
  page.locator(`.part-tile[data-part="${part}"]`).dispatchEvent(type, {
    pointerId, isPrimary: pointerId === 1, pointerType: 'touch', bubbles: true, clientX: x, clientY: y,
  });

test('a second finger on the tray leaves no part stranded on screen', async ({ page }) => {
  await openGarage(page);
  const ghosts = page.locator('.drag-ghost');
  await finger(page, 'wing', 'pointerdown', 1);
  await finger(page, 'wing', 'pointermove', 1, 260);
  await expect(ghosts).toHaveCount(1);
  await finger(page, 'engine', 'pointerdown', 2);
  await finger(page, 'engine', 'pointermove', 2, 300);
  await expect(ghosts).toHaveCount(1);
  // The other finger going is nothing to do with the part being dragged.
  await finger(page, 'engine', 'pointercancel', 2);
  await expect(ghosts).toHaveCount(1);
  await finger(page, 'wing', 'pointerup', 1, 260);
  await expect(ghosts).toHaveCount(0);
});

test('the vehicle is drawn once for each change, and not at all for a swipe of the tray', async ({ page }) => {
  await openGarage(page);
  await page.getByRole('button', { name: /^Wing:/ }).click();
  await page.evaluate(() => {
    const counted = window as unknown as { drawn: number };
    counted.drawn = 0;
    new MutationObserver((records) => (counted.drawn += records.length)).observe(document.querySelector('.garage__car')!, { childList: true });
  });
  const drawn = () => page.evaluate(() => (window as unknown as { drawn: number }).drawn);
  await finger(page, 'wing', 'pointerdown', 1);
  await finger(page, 'wing', 'pointercancel', 1);
  expect(await drawn()).toBe(0);
  await page.getByRole('button', { name: 'Fit the wing to the bonnet' }).click();
  await expect(page.locator('.part--wing')).toHaveCount(1);
  expect(await drawn()).toBe(1);
  await page.getByRole('button', { name: 'Take the wing off the bonnet' }).click();
  await expect(page.locator('.part--wing')).toHaveCount(0);
  await expectSaved(page, () => expect(page.locator('.part--wing')).toHaveCount(0, { timeout: 1000 }));
});

test('nothing is drawn behind the garage, and the next drive still runs', async ({ page }) => {
  // Counts the canvas being wiped, which starts every drawing of it, even an
  // empty one. Pixi asks for frames for its own chores too, so those don't count.
  await page.addInitScript(() => {
    const counted = window as unknown as { draws: number };
    counted.draws = 0;
    const gl = WebGL2RenderingContext.prototype;
    const clear = gl.clear;
    gl.clear = function (mask) {
      counted.draws++;
      clear.call(this, mask);
    };
  });
  const drawsIn = async (ms: number) => {
    const count = () => page.evaluate(() => (window as unknown as { draws: number }).draws);
    const before = await count();
    await page.waitForTimeout(ms);
    return (await count()) - before;
  };
  await openGarage(page);
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect.poll(() => drawsIn(300)).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await expect.poll(() => drawsIn(300)).toBe(0);
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect.poll(() => drawsIn(300)).toBeGreaterThan(3);
});
