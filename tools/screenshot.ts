/**
 * Takes a WebKit (Safari engine) screenshot of a running game page, at iPad
 * or iPhone size, so screens can be checked without a device in hand.
 *
 *   npx tsx tools/screenshot.ts <url> <out.png> [ipad|iphone|iphoneSE|iphoneSafari|portrait] [waitMs] [keys]
 *
 * `keys` holds keyboard keys before the shot, e.g. "ArrowRight:3000,Space:500"
 * (hold ArrowRight for 3 s, then Space for 0.5 s while still holding it).
 * A leading "-" lets go: "ArrowRight:9000,-ArrowRight:2000" drives, then stops for 2 s.
 *
 * `clicks` taps through screens first, e.g. "radio=Player 1|button=Play alone"
 * (each is an ARIA role and an accessible name).
 *
 * With REDUCE_MOTION=1 in the environment, the page is asked to keep still.
 */
import { webkit } from '@playwright/test';

const SIZES = {
  ipad: { width: 1194, height: 834 },
  iphone: { width: 844, height: 390 },
  iphoneSE: { width: 667, height: 375 },
  // An iPhone 16 Pro Max (956 x 440) in landscape with Safari's address and tab bars showing.
  iphoneSafari: { width: 956, height: 340 },
  // The same, less the notch and home-indicator safe areas (which headless WebKit can't fake).
  iphoneSafariSafe: { width: 838, height: 319 },
  portrait: { width: 390, height: 844 },
} as const;

async function main(): Promise<void> {
  const [url, out, sizeName = 'ipad', wait = '1000', keys = '', clicks = ''] = process.argv.slice(2);
  if (!url || !out) throw new Error('usage: screenshot.ts <url> <out.png> [ipad|iphone|iphoneSE|iphoneSafari|portrait] [waitMs]');
  const viewport = SIZES[sizeName as keyof typeof SIZES];
  if (!viewport) throw new Error(`unknown size ${sizeName}`);
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2, hasTouch: true, reducedMotion: process.env.REDUCE_MOTION ? 'reduce' : 'no-preference' });
    page.on('console', (msg) => console.log(`[page ${msg.type()}]`, msg.text()));
    page.on('pageerror', (error) => console.log('[page error]', error.message));
    await page.goto(url);
    for (const click of clicks.split('|').filter(Boolean)) {
      const [role = 'button', name = ''] = click.split('=');
      await page.getByRole(role as 'button', { name }).click();
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(Number(wait));
    for (const step of keys.split(',').filter(Boolean)) {
      const [key = '', ms = '500'] = step.split(':');
      if (key.startsWith('-')) await page.keyboard.up(key.slice(1));
      else await page.keyboard.down(key);
      await page.waitForTimeout(Number(ms));
    }
    await page.screenshot({ path: out });
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
