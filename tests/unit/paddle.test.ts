/**
 * Paddle wheels (LEVELS.md §3): the Dusty Dunes prize. They go on an axle in
 * place of a wheel, and sand can't slow them down.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { MOUNT_IDS, PARTS, STARTER_PARTS, type PartId } from '../../shared/parts.ts';
import { canFit, canLeaveGarage, fit, mountsFor, remove, sanitiseBuild } from '../../shared/rules/build.ts';
import { buildStats } from '../../shared/rules/stats.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, flatGround, makeRig, slopeGround, starterFull } from '../support/physicsHarness.ts';

const withPaddles = (build: Build): Build => ({
  parts: { ...build.parts, rearAxle: 'paddle', frontAxle: 'paddle' },
  springs: { ...build.springs },
});
const owned = new Set<PartId>([...STARTER_PARTS, 'paddle', 'spring']);

describe('fitting paddle wheels', () => {
  it('is a part found in a chest', () => {
    expect(PARTS.paddle.source).toBe('chest');
  });

  it('goes on an axle and nowhere else', () => {
    expect(mountsFor('paddle', bare)).toEqual(['rearAxle', 'frontAxle']);
    for (const mount of MOUNT_IDS.filter((m) => m !== 'rearAxle' && m !== 'frontAxle')) {
      expect(canFit('paddle', mount, bare)).toBe(false);
    }
  });

  it('swaps with a wheel, and counts as one for leaving the garage', () => {
    const one = fit(bare, 'paddle', 'rearAxle');
    expect(one.parts.rearAxle).toBe('paddle');
    expect(canLeaveGarage(one)).toEqual({ ok: true });
    expect(canLeaveGarage(withPaddles(bare))).toEqual({ ok: true });
  });

  it('takes a spring, which comes off with it', () => {
    const sprung = fit(fit(bare, 'paddle', 'frontAxle'), 'spring', 'frontAxle');
    expect(sprung.springs.frontAxle).toBe(true);
    expect(remove(sprung, 'frontAxle').springs.frontAxle).toBeUndefined();
  });

  it('keeps the spring when a wheel is swapped for a paddle wheel', () => {
    const sprung = fit(bare, 'spring', 'rearAxle');
    expect(fit(sprung, 'paddle', 'rearAxle').springs.rearAxle).toBe(true);
  });

  it('is kept in a saved build only by a player who found it', () => {
    const saved = withPaddles(bare);
    expect(sanitiseBuild(saved, owned).parts.rearAxle).toBe('paddle');
    expect(sanitiseBuild(saved, new Set(STARTER_PARTS)).parts.rearAxle).toBeUndefined();
  });

  it('still shows speed in the garage', () => {
    expect(buildStats(withPaddles(starterFull), defaultTuning()).speed).toBeGreaterThan(0);
  });
});

describe('paddle wheels on sand', () => {
  function secondsToCross(build: Build, sand: boolean, metres = 60): number {
    const rig = makeRig(build, flatGround(), undefined, undefined, sand ? 'sand' : undefined);
    rig.run(1);
    let crossed = Infinity;
    rig.run(30, { right: true }, (t) => {
      if (rig.car.pose().x < metres) return false;
      crossed = t - 1;
      return true;
    });
    return crossed;
  }

  function climbed(build: Build, degrees: number, sand: boolean): number {
    const rig = makeRig(build, slopeGround(degrees, 2), undefined, undefined, sand ? 'sand' : undefined);
    rig.run(1);
    const start = rig.car.pose().y;
    rig.run(8, { right: true });
    return rig.car.pose().y - start;
  }

  it('sand slows plain wheels down', () => {
    expect(secondsToCross(bare, true)).toBeGreaterThan(secondsToCross(bare, false) * 1.1);
  });

  it("sand doesn't slow paddle wheels at all", () => {
    expect(secondsToCross(withPaddles(bare), true)).toBeCloseTo(secondsToCross(withPaddles(bare), false), 1);
  });

  it('up a sandy hill, paddle wheels climb about twice as far', () => {
    expect(climbed(withPaddles(bare), 20, true)).toBeGreaterThan(climbed(bare, 20, true) * 1.8);
  });

  it('on ordinary ground, wheels and paddle wheels are about the same', () => {
    const wheels = secondsToCross(starterFull, false);
    expect(secondsToCross(withPaddles(starterFull), false)).toBeGreaterThan(wheels * 0.95);
    expect(secondsToCross(withPaddles(starterFull), false)).toBeLessThan(wheels * 1.05);
    expect(climbed(withPaddles(bare), 20, false)).toBeGreaterThan(climbed(bare, 20, false) * 0.85);
  });

  it('a starter car with an engine still climbs 25° of sand on plain wheels', () => {
    expect(climbed(starterFull, 25, true)).toBeGreaterThan(10);
  });
});
