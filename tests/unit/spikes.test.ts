/**
 * Spiked wheels (LEVELS.md §3): the Frozen Peak prize. They go on an axle in
 * place of a wheel and keep their grip on ice, where plain tyres slide.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { MOUNT_IDS, PARTS, STARTER_PARTS, type PartId } from '../../shared/parts.ts';
import { canFit, canLeaveGarage, fit, mountsFor, sanitiseBuild } from '../../shared/rules/build.ts';
import { buildStats } from '../../shared/rules/stats.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, flatGround, makeRig, slopeGround, starterFull } from '../support/physicsHarness.ts';

const withSpikes = (build: Build): Build => ({
  parts: { ...build.parts, rearAxle: 'spikes', frontAxle: 'spikes' },
  springs: { ...build.springs },
});
const owned = new Set<PartId>([...STARTER_PARTS, 'spikes', 'spring']);

describe('fitting spiked wheels', () => {
  it('is a part found in a chest', () => {
    expect(PARTS.spikes.source).toBe('chest');
  });

  it('goes on an axle and nowhere else', () => {
    expect(mountsFor('spikes', bare)).toEqual(['rearAxle', 'frontAxle']);
    for (const mount of MOUNT_IDS.filter((m) => m !== 'rearAxle' && m !== 'frontAxle')) {
      expect(canFit('spikes', mount, bare)).toBe(false);
    }
  });

  it('swaps with a wheel, and counts as one for leaving the garage', () => {
    expect(fit(bare, 'spikes', 'rearAxle').parts.rearAxle).toBe('spikes');
    expect(canLeaveGarage(withSpikes(bare))).toEqual({ ok: true });
  });

  it('takes a spring, and keeps it when swapped for a wheel', () => {
    const sprung = fit(fit(bare, 'spikes', 'frontAxle'), 'spring', 'frontAxle');
    expect(sprung.springs.frontAxle).toBe(true);
    expect(fit(sprung, 'wheel', 'frontAxle').springs.frontAxle).toBe(true);
  });

  it('is kept in a saved build only by a player who found it', () => {
    const saved = withSpikes(bare);
    expect(sanitiseBuild(saved, owned).parts.rearAxle).toBe('spikes');
    expect(sanitiseBuild(saved, new Set(STARTER_PARTS)).parts.rearAxle).toBeUndefined();
  });

  it('still shows speed in the garage', () => {
    expect(buildStats(withSpikes(starterFull), defaultTuning()).speed).toBeGreaterThan(0);
  });
});

describe('spiked wheels on ice', () => {
  function secondsToCross(build: Build, ice: boolean, metres = 40): number {
    const rig = makeRig(build, flatGround(), undefined, undefined, ice ? 'ice' : undefined);
    rig.run(1);
    let crossed = Infinity;
    rig.run(30, { right: true }, (t) => {
      if (rig.car.pose().x < metres) return false;
      crossed = t - 1;
      return true;
    });
    return crossed;
  }

  /** How far up a slope the car gets in 8 s, starting from standstill. */
  function climbed(build: Build, degrees: number, ice: boolean): number {
    const rig = makeRig(build, slopeGround(degrees, 2), undefined, undefined, ice ? 'ice' : undefined);
    rig.run(1);
    const start = rig.car.pose().y;
    rig.run(8, { right: true });
    return rig.car.pose().y - start;
  }

  it('plain wheels spin on ice: getting going takes clearly longer', () => {
    expect(secondsToCross(starterFull, true)).toBeGreaterThan(secondsToCross(starterFull, false) * 1.15);
  });

  it("spiked wheels don't care about ice", () => {
    expect(secondsToCross(withSpikes(starterFull), true)).toBeCloseTo(secondsToCross(withSpikes(starterFull), false), 0);
  });

  it('a 10° icy slope from standstill is hard on wheels and easy on spikes', () => {
    const spiked = climbed(withSpikes(starterFull), 10, true);
    expect(spiked).toBeGreaterThan(5);
    expect(spiked).toBeGreaterThan(climbed(starterFull, 10, true) * 1.5);
  });

  it('on ordinary ground, wheels and spiked wheels are about the same', () => {
    const wheels = secondsToCross(starterFull, false);
    expect(secondsToCross(withSpikes(starterFull), false)).toBeGreaterThan(wheels * 0.95);
    expect(secondsToCross(withSpikes(starterFull), false)).toBeLessThan(wheels * 1.05);
    expect(climbed(withSpikes(bare), 20, false)).toBeGreaterThan(climbed(bare, 20, false) * 0.85);
  });

  it('snow is ordinary ground: plain wheels grip on it', () => {
    const rig = makeRig(starterFull, flatGround(), undefined, undefined, 'snow');
    rig.run(5, { right: true });
    const onSnow = rig.car.pose().x;
    const plain = makeRig(starterFull, flatGround());
    plain.run(5, { right: true });
    expect(onSnow).toBeCloseTo(plain.car.pose().x, 0);
  });
});
