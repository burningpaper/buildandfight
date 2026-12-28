/**
 * Green Hills, checked without a screen: its shape follows the spec's rules,
 * and real Planck cars driven by a simple script get where they should
 * (and can't get where they shouldn't).
 */
import { describe, expect, it } from 'vitest';
import { GREEN_HILLS, HILLS, flagIndex, spawnAt } from '../../shared/level/greenHills.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { JUMP, type GroundPoint } from '../../shared/level/features.ts';
import { CHESTS } from '../../shared/level/chests.ts';
import type { Build } from '../../shared/build.ts';
import { bare, makeLevelRig, starterFull } from '../support/physicsHarness.ts';

const level = GREEN_HILLS;
/** The flag on top of the climb before the spring chest's booster gap. */
const beforeTheGap = () => spawnAt(level, flagIndex(level, 'spring-gap'));
/** The flag in the meadow before the cave. */
const beforeTheCave = () => spawnAt(level, flagIndex(level, 'before-the-cave'));

function segments(points: GroundPoint[], loop = false): [GroundPoint, GroundPoint][] {
  const ring = loop ? [...points, points[0]!] : points;
  return ring.slice(1).map((b, i) => [ring[i]!, b]);
}

function isWall(level: LevelData, a: GroundPoint, b: GroundPoint): boolean {
  return level.walls.some(([wa, wb]) => wa === a && wb === b);
}

const withDrill: Build = { parts: { ...starterFull.parts, nose: 'drill' }, springs: { rearAxle: true, frontAxle: true } };
const noBooster: Build = { parts: { middle: 'cabin', cabinRoof: 'cannon', rearDeck: 'engine', nose: 'armour', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
const drillNoSpring: Build = { parts: { ...withDrill.parts }, springs: {} };

interface Trip {
  reachedX: number;
  maxYBetween(from: number, to: number): number;
  minY: number;
  passed(x: number, nearY: number): boolean;
}

/**
 * Holds right, and boosts on every booster ramp if the car has a booster.
 * Records the path so tests can ask where the car went.
 */
function driveRight(build: Build, seconds: number, options: { boost?: boolean; smashRocks?: boolean; from?: { x: number; y: number } } = {}): Trip {
  const rig = makeLevelRig(build, level, options.from ?? spawnAt(level, 0));
  if (options.smashRocks) rig.level.smashRock('cave-rocks');
  const path: [number, number][] = [];
  rig.run(0.5);
  const step = 0.1;
  for (let t = 0; t < seconds; t += step) {
    const { x } = rig.car.pose();
    const boost = (options.boost ?? true) && HILLS.gaps.some((gap) => x > gap.rampStart + 1 && x < gap.lip);
    const hop = x > HILLS.x.shelf[0] - 3.2 && x < HILLS.x.shelf[0] - 2.4;
    rig.run(step, { right: true, boost, hop }, () => {
      const pose = rig.car.pose();
      path.push([pose.x, pose.y]);
    });
  }
  return {
    reachedX: Math.max(...path.map(([x]) => x)),
    minY: Math.min(...path.map(([, y]) => y)),
    maxYBetween: (from, to) => Math.max(-99, ...path.filter(([x]) => x >= from && x <= to).map(([, y]) => y)),
    passed: (x, nearY) => path.some(([px, py]) => Math.abs(px - x) < 1 && Math.abs(py - nearY) < 2),
  };
}

describe('the shape of Green Hills', () => {
  it('has no slope steeper than 25° except wall faces', () => {
    for (const chain of level.chains) {
      for (const [a, b] of segments(chain.points, chain.loop)) {
        if (isWall(level, a, b)) continue;
        const degrees = (Math.atan2(Math.abs(b[1] - a[1]), Math.abs(b[0] - a[0])) * 180) / Math.PI;
        expect(degrees, `${chain.id} ${a} → ${b}`).toBeLessThanOrEqual(25.01);
      }
    }
  });

  it('keeps the rock mound gentle enough to drive over', () => {
    for (const part of level.rocks[0]!.parts) {
      const [, , top, side] = [part[0]!, part[1]!, part[2]!, part[3]!];
      const degrees = (Math.atan2(Math.abs(top[1] - side[1]), Math.abs(top[0] - side[0])) * 180) / Math.PI;
      expect(degrees).toBeLessThan(25);
    }
  });

  it('is about 1,100 m long', () => {
    expect(level.gate.x).toBeGreaterThan(1000);
    expect(level.gate.x).toBeLessThan(1250);
  });

  it('knows where its own lip is', () => {
    const wall = level.walls.find(([a, b]) => a[1] === HILLS.lip && b[1] === HILLS.road);
    expect(wall?.[0][0]).toBeCloseTo(HILLS.x.lip, 9);
  });

  it('has three booster gaps, each with a long enough run-up and an arch on the far side', () => {
    expect(HILLS.gaps).toHaveLength(3);
    const arches = level.chains.filter((chain) => chain.id.startsWith('arch'));
    expect(arches).toHaveLength(3);
    HILLS.gaps.forEach((gap, i) => {
      expect(gap.farX - gap.lip).toBeCloseTo(JUMP.gapWidth, 5);
      expect(arches[i]!.points[1]![0]).toBeCloseTo(gap.farX, 9);
      expect(gap.rampStart - gap.runUpStart).toBeGreaterThanOrEqual(JUMP.minRunUp - 3);
    });
  });

  it('puts the cave step 1 m above the cave floor', () => {
    expect(HILLS.shelf - HILLS.caveFloor).toBeCloseTo(1, 5);
  });

  it('has a flag at least every 140 m, in order, ending before the boss gate', () => {
    const xs = level.checkpoints.map((checkpoint) => checkpoint.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(xs.length).toBeGreaterThanOrEqual(9);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!, level.checkpoints[i]!.id).toBeLessThanOrEqual(140);
    expect(xs[xs.length - 1]!).toBeLessThan(level.gate.x);
    expect(level.gate.x - xs[xs.length - 1]!).toBeLessThanOrEqual(140);
  });

  it('has a chest for each chest in the rules', () => {
    expect(level.chests.map((chest) => chest.id).sort()).toEqual(CHESTS.filter((chest) => chest.level === 'green-hills').map((chest) => chest.id).sort());
  });
});

describe('driving Green Hills', () => {
  it('a starter build reaches the boss gate, in about a minute and a half of holding right', () => {
    expect(driveRight(starterFull, 130).reachedX).toBeGreaterThan(level.gate.x);
  });

  it('a bare car with no engine or booster still reaches the boss gate', () => {
    expect(driveRight(bare, 150).reachedX).toBeGreaterThan(level.gate.x);
  });

  it('passes the hilltop chest on the way', () => {
    expect(driveRight(starterFull, 12).passed(level.chests[0]!.x, HILLS.hillTop)).toBe(true);
  });

  it('lands on the arch with the booster', () => {
    const trip = driveRight(starterFull, 12, { from: beforeTheGap() });
    expect(trip.maxYBetween(HILLS.x.archTopEnd - 6, HILLS.x.archTopEnd)).toBeGreaterThan(HILLS.lip);
  });

  it('falls to the lower road without the booster', () => {
    const trip = driveRight(noBooster, 15, { from: beforeTheGap() });
    expect(trip.maxYBetween(HILLS.x.archTopEnd - 6, HILLS.x.archTopEnd)).toBeLessThan(HILLS.archCeiling);
    expect(trip.reachedX).toBeGreaterThan(HILLS.x.archTopEnd + 10);
  });

  it('falls short of the arch with the starter build if the booster is not used', () => {
    const trip = driveRight(starterFull, 15, { boost: false, from: beforeTheGap() });
    expect(trip.maxYBetween(HILLS.x.archTopEnd - 6, HILLS.x.archTopEnd)).toBeLessThan(HILLS.archCeiling);
  });

  it('drives over the cracked rocks without dropping into the cave', () => {
    const trip = driveRight(starterFull, 20, { from: beforeTheCave() });
    expect(trip.maxYBetween(HILLS.x.hole[0], HILLS.x.hole[1])).toBeGreaterThan(HILLS.caveRoad);
    expect(trip.passed(HILLS.x.shelf[0] - 3, HILLS.caveFloor)).toBe(false);
  });

  it('drops into the cave once the rocks are smashed, hops to the third chest, and drives out', () => {
    const trip = driveRight(withDrill, 60, { smashRocks: true, from: beforeTheCave() });
    expect(trip.passed(HILLS.x.shelf[0] - 3, HILLS.caveFloor)).toBe(true);
    expect(trip.passed(level.chests[2]!.x, HILLS.shelf)).toBe(true);
    expect(trip.reachedX).toBeGreaterThan(level.gate.x);
  });

  it('a car in the cave with no spring cannot climb the step', () => {
    const trip = driveRight(drillNoSpring, 25, { smashRocks: true, from: beforeTheCave() });
    expect(trip.passed(HILLS.x.shelf[0] - 3, HILLS.caveFloor)).toBe(true);
    expect(trip.reachedX).toBeLessThan(HILLS.x.shelf[0]);
  });

  it('cannot get into the cave the back way, from the exit pit', () => {
    const rig = makeLevelRig(withDrill, level, { x: HILLS.x.exitRamp + 1, y: HILLS.exitPit + 1.2 });
    rig.run(1);
    let highest = -99;
    for (let i = 0; i < 40; i++) {
      rig.run(0.25, { left: true, hop: i % 4 === 0 });
      const pose = rig.car.pose();
      if (pose.x < HILLS.x.shelf[1]) highest = Math.max(highest, pose.y);
    }
    expect(highest).toBeLessThan(HILLS.shelf);
  });
});
