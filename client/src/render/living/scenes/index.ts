/** Which scenery each level has. One without its own wears Green Hills'. */
import type { LevelId } from '../../../../../shared/level/levels.ts';
import type { LivingScene } from '../scene.ts';
import { cloudIslands } from './cloudIslands.ts';
import { dustyDunes } from './dustyDunes.ts';
import { arena, dinoVolcano } from './fire.ts';
import { frozenPeak } from './frozenPeak.ts';
import { giantsPlayroom } from './giantsPlayroom.ts';
import { greenHills } from './greenHills.ts';
import { moonBase } from './moonBase.ts';
import { whisperingWoods } from './whisperingWoods.ts';

const SCENES: Partial<Record<LevelId, LivingScene>> = {
  'green-hills': greenHills,
  'whispering-woods': whisperingWoods,
  'dusty-dunes': dustyDunes,
  'frozen-peak': frozenPeak,
  'giants-playroom': giantsPlayroom,
  'cloud-islands': cloudIslands,
  'moon-base': moonBase,
  'dino-volcano': dinoVolcano,
  clankosaurus: arena,
};

export const sceneFor = (level: LevelId): LivingScene => SCENES[level] ?? greenHills;
