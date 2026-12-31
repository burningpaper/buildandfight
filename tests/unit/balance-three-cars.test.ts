/**
 * Three cars in a level together (Stage 98).
 *
 * More players is harder for each of them, on purpose (Stage 122): see
 * difficulty-ladder.test.ts. This checks that it can still be done.
 */
import { describe, expect, it } from 'vitest';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { playParty, takingTurns } from '../support/pairGame.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { TEAM_WRECKS, brawler, driver } from '../support/pilots.ts';

const threeOf = <T,>(thing: T): T[] => [thing, thing, thing];

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('three cars on %s', (_id, level) => {
  it('get to the gate by fighting, with the same robots left on every screen', () => {
    const { finished, wrecks, left, usualBytes, mostBytes } = playParty(level, takingTurns(threeOf({ build: starterFull, play: brawler })));
    expect(finished).toEqual([true, true, true]);
    for (const count of wrecks) expect(count).toBeLessThanOrEqual(TEAM_WRECKS);
    for (const each of left) expect(each).toEqual(left[0]);
    // No more to say about the robots than with two.
    expect(usualBytes).toBeLessThan(2000);
    expect(mostBytes).toBeLessThan(32_000);
  }, 120_000);

  it('never get to the gate by just driving', () => {
    expect(playParty(level, threeOf({ build: starterFull, play: driver }), 180).finished).toEqual([false, false, false]);
  }, 120_000);
});
