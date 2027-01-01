/** How the ground looks in World 2's levels. */
import type { LevelId } from '../../../../shared/level/levels.ts';
import type { LevelTheme } from '../themes.ts';
import { SUGAR_RUSH_THEME } from './sugarRush.ts';
import { SPOOKY_MANOR_THEME } from './spookyManor.ts';
import { LOST_TEMPLE_THEME } from './lostTemple.ts';
import { PIRATE_COVE_THEME } from './pirateCove.ts';
import { CRYSTAL_CAVERNS_THEME } from './crystalCaverns.ts';
import { ROBOT_FACTORY_THEME } from './robotFactory.ts';
import { FUNFAIR_FRENZY_THEME } from './funfairFrenzy.ts';
import { PIXEL_PLANET_THEME } from './pixelPlanet.ts';
import { CASTLE_SIEGE_THEME } from './castleSiege.ts';
import { MOTHERSHIP_THEME } from './mothership.ts';

export const WORLD_2_THEMES: Partial<Record<LevelId, LevelTheme | null>> = {
  'sugar-rush': SUGAR_RUSH_THEME,
  'spooky-manor': SPOOKY_MANOR_THEME,
  'lost-temple': LOST_TEMPLE_THEME,
  'pirate-cove': PIRATE_COVE_THEME,
  'crystal-caverns': CRYSTAL_CAVERNS_THEME,
  'robot-factory': ROBOT_FACTORY_THEME,
  'funfair-frenzy': FUNFAIR_FRENZY_THEME,
  'pixel-planet': PIXEL_PLANET_THEME,
  'castle-siege': CASTLE_SIEGE_THEME,
  'mothership': MOTHERSHIP_THEME,
};
