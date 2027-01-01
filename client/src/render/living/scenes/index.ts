/** Which scenery each level has. One without its own wears Green Hills'. */
import type { LevelId } from '../../../../../shared/level/levels.ts';
import type { LivingScene } from '../scene.ts';
import { cloudIslands } from './cloudIslands.ts';
import { deepSea } from './deepSea.ts';
import { dustyDunes } from './dustyDunes.ts';
import { arena, dinoVolcano } from './fire.ts';
import { frozenPeak } from './frozenPeak.ts';
import { giantsPlayroom } from './giantsPlayroom.ts';
import { greenHills } from './greenHills.ts';
import { moonBase } from './moonBase.ts';
import { stadium } from './stadium.ts';
import { trainYard } from './trainYard.ts';
import { skyscraperSite } from './skyscraperSite.ts';
import { WORLD_2_SCENES } from './world2/index.ts';
import { whisperingWoods } from './whisperingWoods.ts';

const SCENES: Partial<Record<LevelId, LivingScene>> = {
  'green-hills': greenHills,
  'whispering-woods': whisperingWoods,
  'dusty-dunes': dustyDunes,
  'frozen-peak': frozenPeak,
  'train-yard': trainYard,
  'deep-sea': deepSea,
  'giants-playroom': giantsPlayroom,
  'skyscraper-site': skyscraperSite,
  'cloud-islands': cloudIslands,
  'moon-base': moonBase,
  'dino-volcano': dinoVolcano,
  clankosaurus: arena,
  'big-grudge': stadium,
};

export const sceneFor = (level: LevelId): LivingScene => SCENES[level] ?? WORLD_2_SCENES[level] ?? greenHills;
