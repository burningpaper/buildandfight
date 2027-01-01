/**
 * The levels that have been built, by id. A level on the map with no entry
 * here says "Coming soon". Adding a level is adding it to this list.
 */
import { BIG_GRUDGE_STADIUM } from './bigGrudge.ts';
import { CLOUD_ISLANDS } from './cloudIslands.ts';
import { DEEP_SEA } from './deepSea.ts';
import { DINO_VOLCANO } from './dinoVolcano.ts';
import { DUSTY_DUNES } from './dustyDunes.ts';
import { FROZEN_PEAK } from './frozenPeak.ts';
import { GIANTS_PLAYROOM } from './giantsPlayroom.ts';
import { GREEN_HILLS } from './greenHills.ts';
import { CLANKOSAURUS_ARENA } from './clankosaurus.ts';
import { MOON_BASE } from './moonBase.ts';
import { TRAIN_YARD } from './trainYard.ts';
import { SKYSCRAPER_SITE } from './skyscraperSite.ts';
import { WHISPERING_WOODS } from './whisperingWoods.ts';
import { WORLD_2_BUILT } from './world2/index.ts';
import type { LevelId } from './levels.ts';
import type { LevelData } from './types.ts';

const BUILT: readonly LevelData[] = [GREEN_HILLS, WHISPERING_WOODS, DUSTY_DUNES, FROZEN_PEAK, TRAIN_YARD, DEEP_SEA, GIANTS_PLAYROOM, SKYSCRAPER_SITE, CLOUD_ISLANDS, MOON_BASE, DINO_VOLCANO, CLANKOSAURUS_ARENA, BIG_GRUDGE_STADIUM, ...WORLD_2_BUILT];

export const LEVEL_DATA: ReadonlyMap<LevelId, LevelData> = new Map(BUILT.map((level) => [level.id, level]));

/** The levels to drive through, without the bosses' arenas. */
export const LONG_LEVELS: readonly LevelData[] = BUILT.filter((level) => !level.boss);

export function isBuilt(id: LevelId): boolean {
  return LEVEL_DATA.has(id);
}

export function levelData(id: LevelId): LevelData {
  const level = LEVEL_DATA.get(id);
  if (!level) throw new Error(`level ${id} hasn't been built yet`);
  return level;
}
