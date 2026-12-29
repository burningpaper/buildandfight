/**
 * Rules every built level but the boss's arena keeps, whatever it looks like: about 1,100 m long
 * with 40–60 robots, gentle enough slopes, a flag at least every 140 m,
 * robots on the ground and out of reach of every flag, chests on the
 * ground, and Snapjaw last before the gate.
 */
import { describe, expect, it } from 'vitest';
import type { GroundPoint } from '../../shared/level/features.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { alongTheWay } from '../../shared/level/tower.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { CHECKPOINT_MARGIN, ROBOTS, SNAPJAW } from '../../shared/sim/robots/index.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare } from '../support/physicsHarness.ts';

const LEVELS = LONG_LEVELS;

/** Metres to the gate, and robots, at least and at most. */
const SIZE = { metres: [1000, 1350], robots: [40, 60] } as const;
/** Under water everyone is half as fast, so Deep Sea is half as long to take as many minutes. */
const DEEP_SEA_SIZE = { metres: [500, 700], robots: [25, 40] } as const;
const sizeOf = (level: LevelData) => (level.id === 'deep-sea' ? DEEP_SEA_SIZE : SIZE);

function segments(points: GroundPoint[], loop = false): [GroundPoint, GroundPoint][] {
  const ring = loop ? [...points, points[0]!] : points;
  return ring.slice(1).map((b, i) => [ring[i]!, b]);
}

const isWall = (level: LevelData, a: GroundPoint, b: GroundPoint) => level.walls.some(([wa, wb]) => wa === a && wb === b);

/** How far along the way something is. Everywhere but up a tower, that is its x. */
const along = (level: LevelData, thing: { x: number; y: number }) => alongTheWay(level.tower, thing);

describe.each(LEVELS.map((level) => [level.id, level] as const))('%s', (_id, level) => {
  it('has no slope steeper than 25° except wall faces', () => {
    for (const chain of level.chains) {
      for (const [a, b] of segments(chain.points, chain.loop)) {
        if (isWall(level, a, b)) continue;
        const degrees = (Math.atan2(Math.abs(b[1] - a[1]), Math.abs(b[0] - a[0])) * 180) / Math.PI;
        expect(degrees, `${chain.id} ${a} → ${b}`).toBeLessThanOrEqual(25.01);
      }
    }
  });

  // Fences need clear road in front of them, so levels grew by about a tenth (Stage 71).
  it('is about 1,100 to 1,300 m long (decision 9: five times the first levels)', () => {
    const [least, most] = sizeOf(level).metres;
    expect(along(level, level.gate!)).toBeGreaterThan(least);
    expect(along(level, level.gate!)).toBeLessThan(most);
  });

  it('has 40 to 60 robots, mostly in packs (Stage 33b)', () => {
    const [least, most] = sizeOf(level).robots;
    expect(level.robots.length).toBeGreaterThanOrEqual(least);
    expect(level.robots.length).toBeLessThanOrEqual(most);
  });

  it('has its flags in order, starting at x = 0, never more than 140 m apart, ending before the gate', () => {
    const xs = level.checkpoints.map((c) => along(level, c));
    expect(xs[0]).toBe(0);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!, level.checkpoints[i]!.id).toBeLessThanOrEqual(140);
    expect(xs[xs.length - 1]!).toBeLessThan(along(level, level.gate!));
    expect(along(level, level.gate!) - xs[xs.length - 1]!).toBeLessThanOrEqual(140);
  });

  it('keeps every robot out of reach of every flag, so nobody comes back into a fight', () => {
    for (const placement of level.robots) {
      for (const checkpoint of level.checkpoints) {
        if (Math.abs(placement.y - checkpoint.y) >= 4) continue;
        expect(Math.abs(placement.x - checkpoint.x), `${placement.id} near ${checkpoint.id}`).toBeGreaterThan(
          ROBOTS[placement.kind].dangerRange + CHECKPOINT_MARGIN,
        );
      }
    }
  });

  it('stands every robot, flag and ordinary chest on the ground, and floats sky chests well above it', () => {
    const run = new ExploreRun(bare, level, defaultTuning(), 'me');
    const things = [...run.robots.robots, ...level.chests.filter((c) => !c.sky), ...level.checkpoints];
    for (const thing of things) {
      const ground = groundBelow(run.world, thing.x, thing.y + 0.5, 1);
      expect(ground, thing.id).not.toBeNull();
      expect(thing.y, thing.id).toBeCloseTo(ground!, 1);
    }
    for (const chest of level.chests.filter((c) => c.sky)) expect(groundBelow(run.world, chest.x, chest.y, 5), chest.id).toBeNull();
  });

  it('puts Snapjaw last, across the road just before the gate', () => {
    const snapjaw = level.robots.find((r) => r.kind === 'snapjaw')!;
    expect(snapjaw.x + SNAPJAW.halfWidth).toBeLessThan(level.gate!.x);
    expect(Math.max(...level.robots.map((r) => along(level, r)))).toBe(along(level, snapjaw));
  });

  it('gives every robot, chest and flag its own name', () => {
    for (const list of [level.robots, level.chests, level.checkpoints]) {
      const ids = list.map((thing) => thing.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
