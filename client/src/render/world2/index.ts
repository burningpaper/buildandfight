/** What's special to look at in each of World 2's levels. */
import type { LevelId } from '../../../../shared/level/levels.ts';
import type { MakePlaceView } from '../placeViews.ts';
import { sugarRushView } from './sugarRush.ts';
import { spookyManorView } from './spookyManor.ts';
import { lostTempleView } from './lostTemple.ts';
import { pirateCoveView } from './pirateCove.ts';
import { crystalCavernsView } from './crystalCaverns.ts';
import { robotFactoryView } from './robotFactory.ts';
import { funfairFrenzyView } from './funfairFrenzy.ts';
import { pixelPlanetView } from './pixelPlanet.ts';
import { castleSiegeView } from './castleSiege.ts';
import { mothershipView } from './mothership.ts';

const VIEWS: Partial<Record<LevelId, MakePlaceView | null>> = {
  'sugar-rush': sugarRushView,
  'spooky-manor': spookyManorView,
  'lost-temple': lostTempleView,
  'pirate-cove': pirateCoveView,
  'crystal-caverns': crystalCavernsView,
  'robot-factory': robotFactoryView,
  'funfair-frenzy': funfairFrenzyView,
  'pixel-planet': pixelPlanetView,
  'castle-siege': castleSiegeView,
  'mothership': mothershipView,
};

export const world2View = (level: LevelId): MakePlaceView | null => VIEWS[level] ?? null;
