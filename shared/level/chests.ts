/**
 * Every chest in every built level and what it holds (spec §7, LEVELS.md §1).
 * The chests themselves live in each level's data; this gathers them so the
 * chest rules and the server can look one up by id alone. Chest ids are unique
 * across levels, so a saved list of opened chests needs no level beside it.
 */
import { PARTS, PART_IDS, type PartId, type PrizeId } from '../parts.ts';
import type { LevelId } from './levels.ts';
import { LEVEL_DATA } from './registry.ts';

export interface ChestDef {
  id: string;
  part: PrizeId;
  level: LevelId;
}

export const CHESTS: readonly ChestDef[] = [...LEVEL_DATA.values()].flatMap((level) =>
  level.chests.map((chest) => ({ id: chest.id, part: chest.part, level: level.id })),
);

const duplicates = CHESTS.filter((chest, i) => CHESTS.findIndex((other) => other.id === chest.id) !== i);
if (duplicates.length) throw new Error(`chest ids must be unique across levels: ${duplicates.map((c) => c.id).join(', ')}`);

export function chestById(id: string): ChestDef | undefined {
  return CHESTS.find((chest) => chest.id === id);
}

/** Every part there is to get. A prize whose level isn't built yet is in no chest, so the garage keeps quiet about it. */
export const GETTABLE_PARTS: readonly PartId[] = PART_IDS.filter((part) => PARTS[part].source !== 'chest' || CHESTS.some((chest) => chest.part === part));
