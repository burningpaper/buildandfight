/** The strips that carry the ground's look (client/src/render/ground/strips.ts). */
import { describe, expect, it } from 'vitest';
import { columnsAlong, roundEnds, solidDepth, stripOf, topRuns } from '../../client/src/render/ground/strips.ts';
import type { GroundPoint } from '../../shared/level/features.ts';
import { LEVEL_DATA } from '../../shared/level/registry.ts';

/** A block of earth 20 wide and 10 deep, with a cave from 3 to 6 down in the middle of it. */
const EARTH: GroundPoint[][] = [[[0, 0], [20, 0], [20, -10], [0, -10]]];
const CAVE: GroundPoint[][] = [[[8, -3], [12, -3], [12, -6], [8, -6]]];

describe('the tops of things', () => {
  it('are the parts running rightwards, not the sides or the underneath', () => {
    expect(topRuns(EARTH[0]!)).toEqual([[[0, 0], [20, 0]]]);
  });

  it('stop at a cliff', () => {
    expect(topRuns([[0, 0], [5, 0], [5.1, -9], [10, -9]])).toEqual([[[0, 0], [5, 0]], [[5.1, -9], [10, -9]]]);
  });
});

describe('how deep the earth is', () => {
  it('stops at a cave or the bottom, and otherwise goes as far as asked', () => {
    expect(solidDepth(EARTH, CAVE, 2, 0, 4)).toBe(4);
    expect(solidDepth(EARTH, CAVE, 10, 0, 4)).toBeCloseTo(3);
    expect(solidDepth(EARTH, CAVE, 2, 0, 50)).toBeCloseTo(10);
  });

  it('counts from the floor inside a cave', () => {
    expect(solidDepth(EARTH, CAVE, 10, -6, 2)).toBe(2);
    expect(solidDepth(EARTH, CAVE, 10, -6, 9)).toBeCloseTo(4);
  });

  it('is nothing in mid-air', () => {
    expect(solidDepth(EARTH, CAVE, 2, 5, 3)).toBe(0);
  });
});

describe('a strip', () => {
  const size = { period: 5, above: 0.5, below: 2 };

  it('follows the line, with the texture cut off rather than squashed where the earth is thin', () => {
    const { positions, uvs, indices } = stripOf([columnsAlong([[7, 0], [10, 0]], 10, 2, EARTH, [[[8, -1], [12, -1], [12, -6], [8, -6]]])], size);
    expect([...positions]).toEqual([7, -0.5, 7, 2, 10, -0.5, 10, 1]);
    expect(uvs[3]).toBeCloseTo(1);
    expect(uvs[7]).toBeCloseTo(1.5 / 2.5);
    expect(indices).toHaveLength(6);
  });

  it('joins up along the way, and never counts far up the texture', () => {
    const { positions, uvs } = stripOf([columnsAlong([[0, 0], [1100, 0]], 1, 2, [], [])], size);
    for (let quad = 0; quad < 1099; quad++) {
      expect(positions[quad * 8 + 4]).toBeCloseTo(positions[quad * 8 + 8]!, 3);
      const [end, next] = [uvs[quad * 8 + 4]!, uvs[quad * 8 + 8]!];
      expect(Math.abs(end - next - Math.round(end - next))).toBeLessThan(1e-4);
    }
    expect(Math.max(...uvs)).toBeLessThan(1.3);
  });

  it.each([...LEVEL_DATA])('can be made for all of %s', (_id, { earth, caves, strokes }) => {
    const runs = [...earth, ...strokes.map((s) => s.points)].flatMap(topRuns).map((run) => columnsAlong(run, 1, 3, earth, caves));
    expect(runs.length).toBeGreaterThan(0);
    const { positions, uvs } = stripOf(runs, size);
    expect([...positions, ...uvs].every(Number.isFinite)).toBe(true);
  });
});

describe('the end of a strip', () => {
  const columns = [{ x: 0, y: 0, depth: 1 }, { x: 10, y: 0, depth: 1 }];

  it('is rounded off where nothing carries on from it', () => {
    const rounded = roundEnds(columns, false, true, 1);
    expect(rounded[0]!.depth).toBe(1);
    expect(rounded.at(-1)!.depth).toBeCloseTo(0);
    expect(rounded.find(({ x }) => x > 9.6)!.depth).toBeGreaterThan(rounded.at(-2)!.depth);
    expect(rounded.every(({ x }, i) => i === 0 || x > rounded[i - 1]!.x)).toBe(true);
  });

  it('is left alone where something does', () => {
    expect(roundEnds(columns, false, false, 1)).toEqual(columns);
  });
});
