/** Two cars in a level together (Stage 18d): as hard as alone, and light on the Wi-Fi. */
import { describe, expect, it } from 'vitest';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { playTogether } from '../support/pairGame.ts';
import { TEAM_WRECKS, driver, brawler } from '../support/pilots.ts';

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('two cars on %s', (_id, level) => {
  it('get to the gate by fighting, with the same robots left on both screens', () => {
    const car = { build: starterFull, play: brawler };
    const { finished, wrecks, left, usualBytes, mostBytes } = playTogether(level, car, car);
    expect(finished).toEqual([true, true]);
    for (const count of wrecks) expect(count).toBeLessThanOrEqual(TEAM_WRECKS);
    expect(left[1]).toEqual(left[0]);
    // Ten a second: about 20 KB/s at most, with one bigger message on arrival.
    expect(usualBytes).toBeLessThan(2000);
    expect(mostBytes).toBeLessThan(32_000);
  }, 120_000);

  it('never get to the gate by just driving', () => {
    const car = { build: starterFull, play: driver };
    expect(playTogether(level, car, car, 180).finished).toEqual([false, false]);
  }, 120_000);
});
