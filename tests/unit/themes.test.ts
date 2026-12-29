/** Every level's scenery can be drawn: the backdrop only reads straight-line paths. */
import { describe, expect, it } from 'vitest';
import { straightPath } from '../../client/src/render/backdrop.ts';
import { circlePath, dashedCurve } from '../../client/src/render/shapePaths.ts';
import { DINO_VOLCANO_THEME, themeFor } from '../../client/src/render/themes.ts';
import { LEVEL_DATA } from '../../shared/level/registry.ts';

describe('the scenery', () => {
  it.each([...LEVEL_DATA.keys()])('of %s reads as whole shapes', (id) => {
    for (const row of themeFor(id).rows) {
      if (row.kind !== 'shapes') continue;
      for (const { path } of row.shapes) for (const shape of straightPath(path)) expect(shape.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives Dino Volcano its own look', () => {
    expect(themeFor('dino-volcano')).toBe(DINO_VOLCANO_THEME);
  });

  it('draws circles as big as asked, and dashes with gaps between them', () => {
    const [circle] = straightPath(circlePath(100, 50, 20));
    for (const [x, y] of circle!) expect(Math.hypot(x - 100, y - 50)).toBeCloseTo(20, 0);
    const dashes = straightPath(dashedCurve([0, 0], [50, 0], [100, 0], { width: 6, dash: 20, gap: 10 }));
    expect(dashes.length).toBe(4);
  });
});
