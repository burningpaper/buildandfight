/** The sums behind the living scenery (client/src/render/living). */
import { describe, expect, it } from 'vitest';
import { rolling, wrap } from '../../client/src/render/living/noise.ts';
import { TILE, skyline } from '../../client/src/render/living/paint.ts';
import { dashesAlong } from '../../client/src/render/living/live.ts';
import { passing } from '../../client/src/render/living/scene.ts';
import { standsBow } from '../../client/src/render/living/scenes/stadium.ts';

describe('scenery that repeats', () => {
  it('has noise that comes round to where it began', () => {
    for (const x of [0, 13, 700]) expect(rolling(x + TILE, 190, 4, TILE)).toBeCloseTo(rolling(x, 190, 4, TILE), 6);
    const values = Array.from({ length: 200 }, (_, i) => rolling(i * 9, 100, 2, TILE));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
  });

  it.each([false, true])('has mountains with no step at the join (sharp: %s)', (sharp) => {
    const height = skyline({ y: 500, h: 200, w: 190, seed: 4, sharp });
    expect(height(TILE)).toBeCloseTo(height(0), 6);
    expect(Math.abs(height(TILE - 1) - height(TILE))).toBeLessThan(12);
  });

  it("has stadium stands with no step at the join, and lowest in the middle of an iPad's screen", () => {
    for (const x of [0, 40, 900]) expect(standsBow(x + TILE)).toBeCloseTo(standsBow(x), 6);
    expect(standsBow(597)).toBeCloseTo(0);
    expect(standsBow(0)).toBeLessThan(-10);
  });

  it('wraps either way', () => {
    expect(wrap(-1, 0, 10)).toBe(9);
    expect(wrap(21, 0, 10)).toBe(1);
  });

  it('moves a thing left as the level goes by, then brings it round again', () => {
    expect(passing(500, 0.5, 100)).toBeLessThan(passing(500, 0.5, 0));
    expect(passing(500, 0.5, 4 * TILE)).toBeCloseTo(passing(500, 0.5, 0));
  });
});

describe('dashes along a stream of lava', () => {
  it('are as long as asked and slide along it', () => {
    const path = [[0, 0], [100, 0]] as const;
    const starts = (slide: number) => dashesAlong(path, 10, 20, slide).map((dash) => dash[0]![0]);
    expect(starts(0)).not.toEqual(starts(5));
    for (const dash of dashesAlong(path, 10, 20, 0)) expect(Math.abs(dash.at(-1)![0] - dash[0]![0])).toBeLessThanOrEqual(10.001);
  });
});
