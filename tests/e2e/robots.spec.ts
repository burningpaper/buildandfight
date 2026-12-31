import { expect, test } from '@playwright/test';

const STATES = ['Asleep', 'Awake', 'Warning', 'Weak spot', 'Stunned', 'Attacking', 'Leaping', 'Hit', 'Destroyed', 'Turn round'];

for (const [name, viewport] of [
  ['iPad', { width: 1194, height: 834 }],
  ['iPhone', { width: 844, height: 390 }],
] as const) {
  test(`the robot gallery shows every robot in every state on ${name} without an error`, async ({ browser }, info) => {
    const context = await browser.newContext({ viewport, hasTouch: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto('/?gallery=robots');
    await expect(page.getByRole('navigation', { name: 'Robot states' })).toBeVisible();
    for (const row of ['First six', 'Later five']) {
      await page.getByRole('button', { name: row }).click();
      for (const state of STATES) {
        await page.getByRole('button', { name: state }).click();
        await page.waitForTimeout(500);
        await info.attach(`${name} ${row} ${state}`, { body: await page.screenshot(), contentType: 'image/png' });
      }
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
