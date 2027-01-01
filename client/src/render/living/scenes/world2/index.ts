/** World 2's backdrops, from the design's World 2 page. */
import type { LevelId } from '../../../../../../shared/level/levels.ts';
import type { LivingScene } from '../../scene.ts';
import { sugarRush } from './sugarRush.ts';
import { spookyManor } from './spookyManor.ts';
import { lostTemple } from './lostTemple.ts';
import { pirateCove } from './pirateCove.ts';
import { crystalCaverns } from './crystalCaverns.ts';
import { robotFactory } from './robotFactory.ts';
import { funfairFrenzy } from './funfairFrenzy.ts';
import { pixelPlanet } from './pixelPlanet.ts';
import { castleSiege } from './castleSiege.ts';
import { mothership } from './mothership.ts';

export const WORLD_2_SCENES: Partial<Record<LevelId, LivingScene | null>> = {
  'sugar-rush': sugarRush,
  'spooky-manor': spookyManor,
  'lost-temple': lostTemple,
  'pirate-cove': pirateCove,
  'crystal-caverns': crystalCaverns,
  'robot-factory': robotFactory,
  'funfair-frenzy': funfairFrenzy,
  'pixel-planet': pixelPlanet,
  'castle-siege': castleSiege,
  'mothership': mothership,
};
