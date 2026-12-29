/**
 * The levels that have been built, by id. A level on the map with no entry
 * here says "Coming soon". Adding a level is adding it to this list.
 */
import { CLOUD_ISLANDS } from './cloudIslands.ts';
import { DINO_VOLCANO } from './dinoVolcano.ts';
import { DUSTY_DUNES } from './dustyDunes.ts';
import { FROZEN_PEAK } from './frozenPeak.ts';
import { GIANTS_PLAYROOM } from './giantsPlayroom.ts';
import { GREEN_HILLS } from './greenHills.ts';
import { CLANKOSAURUS_ARENA } from './clankosaurus.ts';
import { MOON_BASE } from './moonBase.ts';
import { WHISPERING_WOODS } from './whisperingWoods.ts';
import type { LevelId } from './levels.ts';
import type { LevelData } from './types.ts';

const BUILT: readonly LevelData[] = [GREEN_HILLS, WHISPERING_WOODS, DUSTY_DUNES, FROZEN_PEAK, GIANTS_PLAYROOM, CLOUD_ISLANDS, MOON_BASE, DINO_VOLCANO, CLANKOSAURUS_ARENA];

export const LEVEL_DATA: ReadonlyMap<LevelId, LevelData> = new Map(BUILT.map((level) => [level.id, level]));

/** The levels to drive through, without the boss's arena. */
export const LONG_LEVELS: readonly LevelData[] = BUILT.filter((level) => !level.boss);

export function isBuilt(id: LevelId): boolean {
  return LEVEL_DATA.has(id);
}

export function levelData(id: LevelId): LevelData {
  const level = LEVEL_DATA.get(id);
  if (!level) throw new Error(`level ${id} hasn't been built yet`);
  return level;
}
