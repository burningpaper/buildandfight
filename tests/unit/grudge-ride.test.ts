/** Big Grudge riding up over the squashed cars. */
import { describe, expect, it } from 'vitest';
import { grudgeRide } from '../../client/src/render/grudgeRide.ts';
import { BIG_GRUDGE_STADIUM, wreckHeightAt } from '../../shared/level/bigGrudge.ts';
import { GRUDGE_WHEEL } from '../../shared/sim/boss/index.ts';

const [wreck] = BIG_GRUDGE_STADIUM.wrecks!;

describe('Big Grudge on the squashed cars', () => {
  it('is on the flat away from them, even over the pit', () => {
    for (const x of [0, 11, 28]) expect(grudgeRide({ x, y: 0, facing: -1 })).toEqual({ up: 0, roll: 0 });
  });

  it('lifts his nose as his front wheel climbs one, whichever way he goes', () => {
    for (const facing of [-1, 1] as const) {
      const { up, roll } = grudgeRide({ x: wreck!.x - facing * GRUDGE_WHEEL.front.ahead, y: 0, facing });
      expect(up).toBeCloseTo(wreck!.height / 2, 1);
      expect(roll).toBeGreaterThan(0.1);
    }
  });

  it('is not lifted when he jumps over one', () => {
    expect(wreckHeightAt(wreck!.x)).toBe(wreck!.height);
    expect(grudgeRide({ x: wreck!.x - GRUDGE_WHEEL.front.ahead, y: 2, facing: 1 }).up).toBe(0);
  });
});
