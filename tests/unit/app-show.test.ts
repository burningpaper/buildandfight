/** Swapping screens when one is slow to load and another is asked for meanwhile. */
import type { Application } from 'pixi.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, type Screen } from '../../client/src/app.ts';

vi.mock('../../client/src/audio/soundPlayer.ts', () => ({ SoundPlayer: class { install() {} } }));
vi.mock('../../client/src/net/connection.ts', () => ({ Connection: class { start() {} on() {} onStatus() {} } }));

/** The screens still up, by name. */
let up: string[];
let ticker: { running: boolean; stop(): void };
let app: App;

function screen(name: string): Screen {
  up.push(name);
  return { destroy: () => void (up = up.filter((other) => other !== name)) };
}

/** A screen that loads until it's told to stop, then builds itself if it's still wanted. */
function slow(name: string) {
  let loaded = () => {};
  const loading = new Promise<void>((resolve) => (loaded = resolve));
  const make = async (wanted: () => boolean) => {
    await loading;
    return wanted() ? screen(name) : null;
  };
  return { make, loaded };
}

beforeEach(() => {
  up = [];
  ticker = { running: true, stop: () => void (ticker.running = false) };
  const ui = { replaceChildren: vi.fn(), innerHTML: '' };
  app = new App({ canvas: {}, ticker } as unknown as Application, ui as unknown as HTMLElement);
});
afterEach(() => void vi.restoreAllMocks());

describe('showing a screen', () => {
  it('takes the old one down first', async () => {
    await app.show(() => screen('garage'));
    await app.show(() => screen('map'));
    expect(up).toEqual(['map']);
  });

  it.each([
    ['first', [0, 1]],
    ['last', [1, 0]],
  ] as const)('never builds a drive that was overtaken while loading, if it loads %s', async (_when, order) => {
    const drives = [slow('old drive'), slow('new drive')];
    const shown = drives.map(({ make }) => app.show(make));
    for (const i of order) {
      drives[i]!.loaded();
      await shown[i];
    }
    expect(up).toEqual(['new drive']);
    await app.show(() => screen('garage'));
    expect(up).toEqual(['garage']);
  });

  it('takes down an overtaken screen that built itself anyway', async () => {
    const first = app.show(async () => screen('old drive'));
    await Promise.all([first, app.show(() => screen('garage'))]);
    expect(up).toEqual(['garage']);
  });

  it('says "Oops!" when a screen fails, but not over the one that replaced it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fails = async () => {
      await Promise.resolve();
      throw new Error('no art');
    };
    const first = app.show(fails);
    await Promise.all([first, app.show(() => screen('garage'))]);
    expect(app.ui.innerHTML).toBe('');
    await app.show(fails);
    expect(app.ui.innerHTML).toContain('Oops!');
  });

  it('stops Pixi drawing until a drive starts it again', async () => {
    await app.show(() => screen('garage'));
    expect(ticker.running).toBe(false);
  });
});
