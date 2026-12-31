/** A car, a helicopter and a walker together (Stage 98), and three against Clankosaurus. */
import { describe, expect, it } from 'vitest';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { dodger, stander } from '../support/bossPilots.ts';
import { playParty, takingTurns } from '../support/pairGame.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { LOW_M, brawler, flyingBrawler, heli, walker, walkerTeamWrecks } from '../support/pilots.ts';

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('a car, a helicopter and a walker on %s', (id, level) => {
  it('all get to the gate, with the same robots left on every screen', () => {
    const { finished, wrecks, left } = playParty(
      level,
      takingTurns([
        { build: starterFull, play: brawler },
        { build: heli, play: flyingBrawler(LOW_M) },
        { build: walker, play: brawler },
      ]),
    );
    expect(finished).toEqual([true, true, true]);
    for (const count of wrecks) expect(count).toBeLessThanOrEqual(walkerTeamWrecks(id));
    for (const each of left) expect(each).toEqual(left[0]);
  }, 120_000);
});

/** Two take 10 to 11 minutes here; with its health and shield as they are, so do three, or a little longer. */
describe('three against Clankosaurus', () => {
  const car = { build: starterFull, play: dodger };
  it.each([
    ['three cars that dodge', [car, car, car]],
    ['one that never does', [car, car, { build: starterFull, play: stander }]],
    ['a car, a helicopter and a walker', [car, { build: heli, play: dodger }, { build: walker, play: dodger }]],
  ])('%s: a long fight, and they win it', (_name, pilots) => {
    const { finished, seconds, wrecks } = playParty(CLANKOSAURUS_ARENA, pilots, 1200);
    expect(finished).toEqual([true, true, true]);
    expect(seconds).toBeGreaterThan(400);
    expect(Math.max(...wrecks)).toBeLessThan(35);
  }, 120_000);
});
