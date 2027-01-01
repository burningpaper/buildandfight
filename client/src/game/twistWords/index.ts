/** What each of World 2's levels says and sounds like, by what its twist reports (TwistEvent.what). */
import type { LevelId } from '../../../../shared/level/levels.ts';
import type { TwistWords } from './words.ts';
import { sugarRushWords } from './sugarRush.ts';
import { spookyManorWords } from './spookyManor.ts';
import { lostTempleWords } from './lostTemple.ts';
import { pirateCoveWords } from './pirateCove.ts';
import { crystalCavernsWords } from './crystalCaverns.ts';
import { robotFactoryWords } from './robotFactory.ts';
import { funfairFrenzyWords } from './funfairFrenzy.ts';
import { pixelPlanetWords } from './pixelPlanet.ts';
import { castleSiegeWords } from './castleSiege.ts';
import { mothershipWords } from './mothership.ts';

export type { TwistWords } from './words.ts';

const WORDS: Partial<Record<LevelId, TwistWords>> = {
  'sugar-rush': sugarRushWords,
  'spooky-manor': spookyManorWords,
  'lost-temple': lostTempleWords,
  'pirate-cove': pirateCoveWords,
  'crystal-caverns': crystalCavernsWords,
  'robot-factory': robotFactoryWords,
  'funfair-frenzy': funfairFrenzyWords,
  'pixel-planet': pixelPlanetWords,
  'castle-siege': castleSiegeWords,
  'mothership': mothershipWords,
};

export const twistWords = (level: LevelId): TwistWords => WORDS[level] ?? {};
