/** The squashed cars in Big Grudge's stadium (client/src/render/wrecks.ts) are drawn just where you drive over them. */
import { describe, expect, it } from 'vitest';
import { wreckOutline } from '../../client/src/render/wrecks.ts';
import { levelData } from '../../shared/level/registry.ts';

const STADIUM = levelData('big-grudge');
const WRECKS = STADIUM.wrecks!;

describe('the squashed cars', () => {
  it.each(WRECKS.map((wreck) => [wreck.x, wreck] as const))('at %s m, the top is the ground over it, from floor to floor', (_x, wreck) => {
    const outline = wreckOutline(STADIUM, wreck);
    expect(outline[0]).toEqual([wreck.x - wreck.width / 2, wreck.y]);
    expect(outline.at(-1)).toEqual([wreck.x + wreck.width / 2, wreck.y]);
    expect(Math.max(...outline.map(([, y]) => y))).toBeCloseTo(wreck.y + wreck.height);
    // Sloped, flat, sloped: never a step.
    expect(outline).toHaveLength(4);
    expect(outline[1]![1]).toBe(outline[2]![1]);
  });
});
