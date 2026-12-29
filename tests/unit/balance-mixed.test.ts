/** A car and a helicopter in a level together (Stage 18d). */
import { describe, expect, it } from 'vitest';
import { LEVEL_DATA } from '../../shared/level/registry.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { playTogether } from '../support/pairGame.ts';
import { LOW_M, gunner, heli, pilot } from '../support/pilots.ts';

/**
 * Pilots never wait for each other, so on Dusty Dunes the helicopter leaves
 * the car to fight robots made tough for two, and it's wrecked about 9 times.
 */
const MOST_WRECKS: Record<string, number> = { 'dusty-dunes': 12 };

describe.each([...LEVEL_DATA.values()].map((level) => [level.id, level] as const))('a car and a helicopter on %s', (id, level) => {
  it('both get to the gate, with the same robots left on both screens', () => {
    const { finished, wrecks, left } = playTogether(level, { build: starterFull, play: gunner }, { build: heli, play: pilot(LOW_M, true) });
    expect(finished).toEqual([true, true]);
    for (const count of wrecks) expect(count).toBeLessThanOrEqual(MOST_WRECKS[id] ?? 6);
    expect(left[1]).toEqual(left[0]);
  }, 120_000);
});
