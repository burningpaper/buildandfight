/** A car and a helicopter in a level together (Stage 18d). */
import { describe, expect, it } from 'vitest';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { playTogether } from '../support/pairGame.ts';
import { TEAM_WRECKS, LOW_M, brawler, heli, flyingBrawler } from '../support/pilots.ts';

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('a car and a helicopter on %s', (_id, level) => {
  it('both get to the gate, with the same robots left on both screens', () => {
    const { finished, wrecks, left } = playTogether(level, { build: starterFull, play: brawler }, { build: heli, play: flyingBrawler(LOW_M) });
    expect(finished).toEqual([true, true]);
    for (const count of wrecks) expect(count).toBeLessThanOrEqual(TEAM_WRECKS);
    expect(left[1]).toEqual(left[0]);
  }, 120_000);
});
