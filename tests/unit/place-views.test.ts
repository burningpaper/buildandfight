import { expect, it } from 'vitest';
import { LEVEL_DATA } from '../../shared/level/registry.ts';

/** render/placeViews.ts gives a level one special view. One that needed two would silently lose the second. */
it.each([...LEVEL_DATA.values()].map((level) => [level.id, level] as const))('%s needs one special view at most', (id, level) => {
  const needs = [['train-yard', 'deep-sea', 'skyscraper-site'].includes(id), level.gusts, level.lava, level.bridges, level.toys ?? level.marbleRuns];
  expect(needs.filter(Boolean).length).toBeLessThanOrEqual(1);
});
