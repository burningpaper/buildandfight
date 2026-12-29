/** Where Giant's Playroom's things are drawn (client/src/render/playroomView.ts, playroomToys.ts). */
import { describe, expect, it } from 'vitest';
import { BOOK_COLOURS, blockColour } from '../../client/src/render/playroomToys.ts';
import { highestUnder, lowestAt, postSpots } from '../../client/src/render/playroomView.ts';
import type { GroundPoint } from '../../shared/level/features.ts';
import { GIANTS_PLAYROOM } from '../../shared/level/giantsPlayroom.ts';

const FLOOR: GroundPoint[] = [[0, 0], [20, 0]];
const SHELF: GroundPoint[] = [[5, 3], [10, 3]];

describe('finding what is under something', () => {
  it('is the nearest thing below, not the lowest or anything above', () => {
    expect(highestUnder([FLOOR, SHELF], 7, 8)).toBe(3);
    expect(highestUnder([FLOOR, SHELF], 7, 2)).toBe(0);
    expect(highestUnder([FLOOR, SHELF], 15, 8)).toBe(0);
    expect(highestUnder([FLOOR], 30, 8)).toBeNull();
  });

  it('follows a slope, and copes with walls', () => {
    expect(highestUnder([[[0, 0], [10, 5], [10, 0]]], 4, 9)).toBe(2);
    expect(highestUnder([[[3, 0], [3, 9]]], 3, 9)).toBeNull();
  });
});

describe('a marble run', () => {
  it('has posts that clear both ends and hold up its lowest pass', () => {
    const spots = postSpots(100, 117);
    expect(spots.length).toBeGreaterThan(1);
    expect(Math.min(...spots)).toBeGreaterThan(101);
    expect(Math.max(...spots)).toBeLessThan(116);
    expect(lowestAt([[10, 8], [0, 8], [0, 6], [10, 6]], 5)).toBe(6);
  });

  it('gives a very short track one post, in the middle', () => {
    expect(postSpots(0, 2)).toEqual([1]);
  });

  it('has a road under every open end, for the ring that shows where marbles land', () => {
    const roads = GIANTS_PLAYROOM.chains.map((chain) => chain.points);
    for (const { track } of GIANTS_PLAYROOM.marbleRuns!) expect(highestUnder(roads, ...track.at(-1)!)).not.toBeNull();
  });
});

describe('the toys', () => {
  it('have covers that differ from the next book, all the way round', () => {
    expect(new Set(BOOK_COLOURS).size).toBe(BOOK_COLOURS.length);
  });

  it('keep the design\'s colours for A, B and C, and have one for any other letter', () => {
    expect(['A', 'B', 'C'].map(blockColour)).toEqual(['#e23645', '#3d8bff', '#22b389']);
    for (const letter of 'JUPZ') expect(blockColour(letter)).toMatch(/^#/);
  });
});
