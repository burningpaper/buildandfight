/**
 * Which levels are open (LEVELS.md §1). Level 1 is always open. Finishing a
 * level opens the next one that has been built, so the map keeps its final
 * numbers while levels are built out of order: finish Green Hills before
 * Whispering Woods exists and Dusty Dunes opens instead.
 *
 * Playing together, a level is open if either player has opened it, so
 * nobody is left behind.
 */
import { FIRST_LEVEL, LEVELS, isLevelId, type LevelId } from '../level/levels.ts';
import { isBuilt } from '../level/registry.ts';

/** Which levels exist. Tests pass their own to try levels that aren't built yet. */
export type BuiltCheck = (id: LevelId) => boolean;

/** The first built level after this one on the map, if there is one yet. */
export function nextLevel(id: LevelId, built: BuiltCheck = isBuilt): LevelId | null {
  const after = LEVELS.slice(LEVELS.findIndex((level) => level.id === id) + 1);
  return after.find((level) => built(level.id))?.id ?? null;
}

/** Every level the players can start, from the lists of levels each player has finished. */
export function openLevels(finishedLists: readonly (readonly LevelId[])[], built: BuiltCheck = isBuilt): Set<LevelId> {
  const open = new Set<LevelId>([FIRST_LEVEL]);
  for (const finished of finishedLists) {
    for (const id of finished) {
      open.add(id);
      const next = nextLevel(id, built);
      if (next) open.add(next);
    }
  }
  return new Set([...open].filter(built));
}

/** Records a finished level. Pure; finishing twice changes nothing. */
export function finishLevel(finished: readonly LevelId[], id: LevelId): LevelId[] {
  return finished.includes(id) ? [...finished] : [...finished, id];
}

/** Cleans a finished-levels list read from disk or the network. */
export function sanitiseFinished(input: unknown): LevelId[] {
  return Array.isArray(input) ? [...new Set(input.filter(isLevelId))] : [];
}
