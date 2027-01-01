/** Which twist each level has. Most have none: World 1's are in exploreRun.ts itself. */
import type { LevelId } from '../../level/levels.ts';
import type { MakeTwist } from './twist.ts';
import { sugarRushTwist } from './sugarRush.ts';
import { spookyManorTwist } from './spookyManor.ts';
import { lostTempleTwist } from './lostTemple.ts';
import { pirateCoveTwist } from './pirateCove.ts';
import { crystalCavernsTwist } from './crystalCaverns.ts';
import { robotFactoryTwist } from './robotFactory.ts';
import { funfairFrenzyTwist } from './funfairFrenzy.ts';
import { pixelPlanetTwist } from './pixelPlanet.ts';
import { castleSiegeTwist } from './castleSiege.ts';
import { mothershipTwist } from './mothership.ts';

export type { MakeTwist, Twist, TwistContext, TwistEvent } from './twist.ts';

const TWISTS: Partial<Record<LevelId, MakeTwist | null>> = {
  'sugar-rush': sugarRushTwist,
  'spooky-manor': spookyManorTwist,
  'lost-temple': lostTempleTwist,
  'pirate-cove': pirateCoveTwist,
  'crystal-caverns': crystalCavernsTwist,
  'robot-factory': robotFactoryTwist,
  'funfair-frenzy': funfairFrenzyTwist,
  'pixel-planet': pixelPlanetTwist,
  'castle-siege': castleSiegeTwist,
  'mothership': mothershipTwist,
};

export const twistOf = (level: LevelId): MakeTwist | null => TWISTS[level] ?? null;
