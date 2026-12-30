/**
 * Which levels are open (LEVELS.md §1). Level 1 is always open. Finishing a
 * level opens the next one that has been built, so the map keeps its final
 * numbers while levels are built out of order.
 *
 * Finishing Moon Base opens Clankosaurus as well as Dino Volcano: he was the
 * next stop before the volcano was built, and nobody should lose him. Green
 * Hills still opens Dusty Dunes, as it did before Whispering Woods was built,
 * Frozen Peak still opens Giant's Playroom and Cloud Islands as well as Train
 * Yard, and Giant's Playroom still opens Cloud Islands as well as Skyscraper Site.
 *
 * Playing together, a level is open if anyone in the room has opened it, so
 * nobody is left behind.
 */
import { FIRST_LEVEL, LEVELS, isLevelId, type LevelId } from '../level/levels.ts';
import { isBuilt } from '../level/registry.ts';

/** Which levels exist. Tests pass their own to try levels that aren't built yet. */
export type BuiltCheck = (id: LevelId) => boolean;

/** Levels that open more than the next stop. */
const ALSO_OPENS: Partial<Record<LevelId, readonly LevelId[]>> = {
  'green-hills': ['dusty-dunes'],
  'frozen-peak': ['giants-playroom', 'cloud-islands'],
  'giants-playroom': ['cloud-islands'],
  'moon-base': ['clankosaurus'],
};

/** The first built level after this one on the map, if there is one yet. */
export function nextLevel(id: LevelId, built: BuiltCheck = isBuilt): LevelId | null {
  const after = LEVELS.slice(LEVELS.findIndex((level) => level.id === id) + 1);
  return after.find((level) => built(level.id))?.id ?? null;
}

/** The first level on the map whose finish opens this one, or null for the very first. */
export function openedBy(id: LevelId, built: BuiltCheck = isBuilt): LevelId | null {
  return LEVELS.find((level) => built(level.id) && (nextLevel(level.id, built) === id || ALSO_OPENS[level.id]?.includes(id)))?.id ?? null;
}

/** Every level the players can start, from the lists of levels each player has finished. */
export function openLevels(finishedLists: readonly (readonly LevelId[])[], built: BuiltCheck = isBuilt): Set<LevelId> {
  const open = new Set<LevelId>([FIRST_LEVEL]);
  for (const finished of finishedLists) {
    for (const id of finished) {
      open.add(id);
      const next = nextLevel(id, built);
      if (next) open.add(next);
      for (const also of ALSO_OPENS[id] ?? []) open.add(also);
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
