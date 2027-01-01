/**
 * The level builder: sections laid end to end must join up with no step and
 * no gap, whatever they're made of, and a level missing its gate fails loudly.
 */
import { describe, expect, it } from 'vitest';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { LEVEL_DATA } from '../../shared/level/registry.ts';
import { rock, sand, sinkingPit } from '../../shared/level/sections/desert.ts';

const roadChains = (level: { chains: { id: string; points: [number, number][] }[] }) => level.chains.filter((c) => c.id.startsWith('ground-'));

describe('LevelBuilder', () => {
  it('carries the road on from where it got to, without repeating the joining point', () => {
    const b = new LevelBuilder('green-hills', -12, 0, 'grass');
    b.road([[-12, 0], [10, 0]]).road([[20, 1]]);
    b.finish(5);
    const level = b.build();
    expect(level.chains[0]!.points).toEqual([[-12, 12], [-12, 0], [10, 0], [20, 1], [20, 15]]);
    // One stroke, because the two stretches join in the same style; the walls aren't stroked.
    expect(level.strokes).toEqual([{ style: 'grass', points: [[-12, 0], [10, 0], [20, 1]] }]);
    expect(level.gate).toEqual({ x: 15, y: 1 });
  });

  it('starts a new chain where the surface changes, sharing the point where they meet', () => {
    const b = new LevelBuilder('dusty-dunes', -12, 0, 'rock');
    rock(b, 10);
    sand(b, { flat: 5 });
    sinkingPit(b, { width: 4, depth: 0.5 });
    b.finish(1);
    const chains = b.build().chains;
    expect(chains.map((c) => c.surface ?? 'rock')).toEqual(['rock', 'sand', 'sinking', 'rock']);
    expect(chains[1]!.points[0]).toEqual([-2, 0]);
    expect(chains[2]!.points[0]).toEqual([3, 0]);
  });

  it('names robots by kind unless told otherwise, and stands them on the road', () => {
    const b = new LevelBuilder('green-hills', -12, 0, 'grass');
    b.road([[0, 0], [10, 2]]);
    b.robot('zipbug', 5).robot('zipbug', 6).robot('boingo', 7, 0.5, 'boingo-big');
    b.finish(1);
    const robots = b.build().robots;
    expect(robots.map((r) => r.id)).toEqual(['zipbug-1', 'zipbug-2', 'boingo-big']);
    expect(robots[0]!.y).toBeCloseTo(1, 9);
    expect(robots[2]!.y).toBeCloseTo(1.9, 9);
  });

  it('refuses to place a robot where there is no road', () => {
    const b = new LevelBuilder('green-hills', -12, 0, 'grass');
    b.road([[10, 0]]);
    expect(() => b.robot('zipbug', 50)).toThrow(/no road at x = 50/);
  });

  it('refuses to build a level with no gate', () => {
    const b = new LevelBuilder('green-hills', -12, 0, 'grass');
    b.road([[10, 0]]);
    expect(() => b.build()).toThrow(/no end/);
  });

  it('lets a section mark a steep, non-vertical corner as a wall', () => {
    const b = new LevelBuilder('green-hills', -12, 0, 'grass');
    b.road([[0, 0], [1, 1], [5, 1]]);
    b.allowSteep([0, 0], [1, 1]);
    b.finish(1);
    expect(b.build().walls).toContainEqual([[0, 0], [1, 1]]);
  });
});

describe.each([...LEVEL_DATA.values()].map((level) => [level.id, level] as const))('%s, built from sections', (_id, level) => {
  it('has a road with no gaps, unless it is islands or has valleys: each stretch starts where the last one ended', () => {
    const chains = roadChains(level);
    for (let i = 1; i < chains.length; i++) {
      const before = chains[i - 1]!.points;
      const gaps = level.cloudSeaY !== undefined || level.lava !== undefined || level.water !== undefined || level.temple !== undefined || level.factory !== undefined || level.pixels !== undefined || level.upsideDowns !== undefined;
      if (gaps && chains[i]!.points[0]![0] > before[before.length - 1]![0]) continue;
      expect(chains[i]!.points[0], chains[i]!.id).toEqual(before[before.length - 1]);
    }
  });

  it('puts the floor (and the wreck line) well below the lowest ground', () => {
    const lowest = Math.min(...level.chains.flatMap((c) => c.points.map(([, y]) => y)));
    expect(level.bounds.bottom).toBeLessThanOrEqual(lowest - 20);
  });
});
