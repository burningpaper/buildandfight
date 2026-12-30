/**
 * Three cars in a level together (Stage 98).
 *
 * Measured on 2026-12-30 with five teams of three on all eleven levels, beside
 * six pairs. With robots 2.6 times as tough, three take as long as two (about
 * 350 seconds) and are wrecked a little less often (0.8 times each, against
 * 1.1). At 2.2 times it was over sooner, with 0.6.
 */
import { describe, expect, it } from 'vitest';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { playParty, takingTurns } from '../support/pairGame.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { brawler, driver } from '../support/pilots.ts';

const threeOf = <T,>(thing: T): T[] => [thing, thing, thing];

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('three cars on %s', (_id, level) => {
  it('get to the gate by fighting, with the same robots left on every screen', () => {
    const { finished, wrecks, left, usualBytes, mostBytes } = playParty(level, takingTurns(threeOf({ build: starterFull, play: brawler })));
    expect(finished).toEqual([true, true, true]);
    for (const count of wrecks) expect(count).toBeLessThanOrEqual(6);
    for (const each of left) expect(each).toEqual(left[0]);
    // No more to say about the robots than with two.
    expect(usualBytes).toBeLessThan(2000);
    expect(mostBytes).toBeLessThan(32_000);
  }, 120_000);

  it('never get to the gate by just driving', () => {
    expect(playParty(level, threeOf({ build: starterFull, play: driver }), 180).finished).toEqual([false, false, false]);
  }, 120_000);
});
