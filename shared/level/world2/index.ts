/** World 2's levels, in order. One that isn't built yet is null, and the map says "Coming soon". */
import type { LevelData } from '../types.ts';
import { SUGAR_RUSH } from './sugarRush.ts';
import { SPOOKY_MANOR } from './spookyManor.ts';
import { LOST_TEMPLE } from './lostTemple.ts';
import { PIRATE_COVE } from './pirateCove.ts';
import { CRYSTAL_CAVERNS } from './crystalCaverns.ts';
import { ROBOT_FACTORY } from './robotFactory.ts';
import { FUNFAIR_FRENZY } from './funfairFrenzy.ts';
import { PIXEL_PLANET } from './pixelPlanet.ts';
import { CASTLE_SIEGE } from './castleSiege.ts';
import { MOTHERSHIP } from './mothership.ts';

const ALL: readonly (LevelData | null)[] = [
  SUGAR_RUSH,
  SPOOKY_MANOR,
  LOST_TEMPLE,
  PIRATE_COVE,
  CRYSTAL_CAVERNS,
  ROBOT_FACTORY,
  FUNFAIR_FRENZY,
  PIXEL_PLANET,
  CASTLE_SIEGE,
  MOTHERSHIP,
];

export const WORLD_2_BUILT: readonly LevelData[] = ALL.filter((level) => level !== null);
