/** Hover pads (LEVELS.md §3): the Moon Base prize. They go on an axle and float over sand, ice and small gaps. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { MOUNT_IDS, PARTS, STARTER_PARTS, type PartId } from '../../shared/parts.ts';
import { canFit, canLeaveGarage, fit, mountsFor, sanitiseBuild } from '../../shared/rules/build.ts';
import { buildStats } from '../../shared/rules/stats.ts';
import type { Surface } from '../../shared/sim/physicsWorld.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, flatGround, makeRig, slopeGround, starterFull, type Point } from '../support/physicsHarness.ts';

const withHover = (build: Build): Build => ({ parts: { ...build.parts, rearAxle: 'hover', frontAxle: 'hover' }, springs: { ...build.springs } });
const owned = new Set<PartId>([...STARTER_PARTS, 'hover', 'spring']);

describe('fitting hover pads', () => {
  it('are found in a chest, and go on an axle and nowhere else', () => {
    expect(PARTS.hover.source).toBe('chest');
    expect(mountsFor('hover', bare)).toEqual(['rearAxle', 'frontAxle']);
    for (const mount of MOUNT_IDS.filter((m) => m !== 'rearAxle' && m !== 'frontAxle')) expect(canFit('hover', mount, bare)).toBe(false);
  });

  it('swap with a wheel, count as one for leaving the garage, and take a spring', () => {
    expect(canLeaveGarage(withHover(bare))).toEqual({ ok: true });
    const sprung = fit(fit(bare, 'hover', 'frontAxle'), 'spring', 'frontAxle');
    expect(fit(sprung, 'wheel', 'frontAxle').springs.frontAxle).toBe(true);
  });

  it('are kept in a saved build only by a player who found them', () => {
    expect(sanitiseBuild(withHover(bare), owned).parts.rearAxle).toBe('hover');
    expect(sanitiseBuild(withHover(bare), new Set(STARTER_PARTS)).parts.rearAxle).toBeUndefined();
  });

  it('show speed in the garage', () => {
    expect(buildStats(withHover(starterFull), defaultTuning()).speed).toBeGreaterThan(0);
  });
});

function secondsToCross(build: Build, surface?: Surface, metres = 40): number {
  const rig = makeRig(build, flatGround(), undefined, undefined, surface);
  rig.run(1);
  let crossed = Infinity;
  rig.run(30, { right: true }, (t) => {
    if (rig.car.pose().x < metres) return false;
    crossed = t - 1;
    return true;
  });
  return crossed;
}

describe('hover pads on the ground', () => {
  const wheels = secondsToCross(starterFull);

  it.each([undefined, 'sand', 'ice', 'sinking'] as const)('are as quick on %s as wheels on ordinary ground', (surface) => {
    const pads = secondsToCross(withHover(starterFull), surface);
    expect(pads).toBeGreaterThan(wheels * 0.93);
    expect(pads).toBeLessThan(wheels * 1.07);
  });

  it("don't sink", () => {
    const rig = makeRig(withHover(starterFull), flatGround(), undefined, undefined, 'sinking');
    rig.run(2);
    expect(rig.car.inSinkingSand()).toBe(false);
  });

  it('climb a hill about as well as wheels', () => {
    const climbed = (build: Build) => {
      const rig = makeRig(build, slopeGround(20, 2));
      rig.run(1);
      rig.run(6, { right: true });
      return rig.car.pose().y;
    };
    expect(climbed(withHover(starterFull))).toBeGreaterThan(climbed(starterFull) * 0.85);
  });
});

describe('hover pads over a gap', () => {
  const gap = (width: number): Point[] => [[-30, 0], [6, 0], [6, -12], [6 + width, -12], [6 + width, 0], [200, 0]];

  /** Rolls up to the edge at walking pace, then holds right. Returns the lowest it got and whether it crossed. */
  function walkAcross(build: Build, width: number) {
    const rig = makeRig(build, gap(width));
    rig.run(1);
    let lowest = Infinity;
    for (let i = 0; i < 60 * 12; i++) {
      const { x, y, vx } = rig.car.pose();
      if (x > 2 && x < 6 + width + 2) lowest = Math.min(lowest, y);
      rig.run(1 / 60, { right: vx < 1.8 });
    }
    return { lowest, crossed: rig.car.pose().x > 6 + width + 3 };
  }

  it('carry the car across 3 m at walking pace without dropping, where wheels fall in', () => {
    const pads = walkAcross(withHover(starterFull), 3);
    expect(pads.crossed).toBe(true);
    expect(pads.lowest).toBeGreaterThan(0.2);
    expect(walkAcross(starterFull, 3).crossed).toBe(false);
  });

  it("don't carry it across 8 m", () => {
    expect(walkAcross(withHover(starterFull), 8).crossed).toBe(false);
  });

  it("don't float off a slope: going downhill stays on the ground", () => {
    const down: Point[] = [[-30, 0], [4, 0], [60, -22], [200, -22]];
    const landing = (build: Build) => {
      const rig = makeRig(build, down);
      rig.run(1);
      let airborne = 0;
      rig.run(5, { right: true }, () => void (rig.car.pose().grounded || airborne++));
      return airborne;
    };
    expect(landing(withHover(starterFull))).toBeLessThanOrEqual(landing(starterFull) + 30);
  });
});
