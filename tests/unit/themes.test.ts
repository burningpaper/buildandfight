/** Every level is dressed: ground of its own, and living scenery behind it. */
import { describe, expect, it } from 'vitest';
import { sceneFor } from '../../client/src/render/living/scenes/index.ts';
import { DINO_VOLCANO_THEME, themeFor } from '../../client/src/render/themes.ts';
import { LEVEL_DATA } from '../../shared/level/registry.ts';

const LEVELS = [...LEVEL_DATA.keys()];

describe('how levels look', () => {
  it('is different for every level', () => {
    expect(new Set(LEVELS.map(themeFor)).size).toBe(LEVELS.length);
    expect(new Set(LEVELS.map(sceneFor)).size).toBe(LEVELS.length);
    expect(themeFor('dino-volcano')).toBe(DINO_VOLCANO_THEME);
  });

  it.each(LEVELS)('of %s gives every edge a cap or a line', (id) => {
    const { capped, strokes } = themeFor(id).ground;
    for (const { style } of LEVEL_DATA.get(id)!.strokes) expect(capped.includes(style) || Boolean(strokes[style])).toBe(true);
  });

  it('never dresses ice as something you can grip', () => {
    for (const id of LEVELS) expect(themeFor(id).ground.capped).not.toContain('ice');
  });
});
