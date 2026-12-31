/** The walking robot in a level with a friend in a car or a helicopter (Stage 55). */
import { describe, expect, it } from 'vitest';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { playTogether, takingTurns, type Pilot } from '../support/pairGame.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { LOW_M, brawler, heli, flyingBrawler, walker, walkerTeamWrecks } from '../support/pilots.ts';

const FRIENDS = [
  ['a car', { build: starterFull, play: brawler }],
  ['a helicopter', { build: heli, play: flyingBrawler(LOW_M) }],
] as const;

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('a walker on %s', (id, level) => {
  it.each(FRIENDS)('gets to the gate with %s, with the same robots left on both screens', (_name, friend) => {
    const { finished, wrecks, left } = playTogether(level, ...(takingTurns([{ build: walker, play: brawler }, friend]) as [Pilot, Pilot]));
    expect(finished).toEqual([true, true]);
    // Test pilots never wait for each other, so whoever is left behind has it harder.
    for (const count of wrecks) expect(count).toBeLessThanOrEqual(walkerTeamWrecks(id));
    expect(left[1]).toEqual(left[0]);
  }, 120_000);
});
