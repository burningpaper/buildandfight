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
 * Big Grudge is a side stop: finishing Deep Sea or Giant's Playroom opens
 * him, and beating him opens nothing more.
 *
 * World 2 comes after World 1's road, so beating Clankosaurus opens it. So does
 * finishing Dino Volcano: he's the hardest fight there is, and nobody should
 * be stuck behind him.
 *
 * Playing together, a level is open if anyone in the room has opened it, so
 * nobody is left behind.
 */
import { FIRST_LEVEL, LEVELS, ROAD, isLevelId, type LevelId } from '../level/levels.ts';
import { isBuilt } from '../level/registry.ts';

/** Which levels exist. Tests pass their own to try levels that aren't built yet. */
export type BuiltCheck = (id: LevelId) => boolean;

/** Levels that open more than the next stop. */
const ALSO_OPENS: Partial<Record<LevelId, readonly LevelId[]>> = {
  'green-hills': ['dusty-dunes'],
  'frozen-peak': ['giants-playroom', 'cloud-islands'],
  'deep-sea': ['big-grudge'],
  'giants-playroom': ['cloud-islands', 'big-grudge'],
  'moon-base': ['clankosaurus'],
  'dino-volcano': ['sugar-rush'],
};

/** The first built level after this one along the road, if there is one yet. */
export function nextLevel(id: LevelId, built: BuiltCheck = isBuilt): LevelId | null {
  const at = ROAD.findIndex((level) => level.id === id);
  if (at < 0) return null;
  const after = ROAD.slice(at + 1);
  return after.find((level) => built(level.id))?.id ?? null;
}

/** Every level whose finish opens this one, in the map's order. Finishing any one of them is enough. */
export function openersOf(id: LevelId, built: BuiltCheck = isBuilt): LevelId[] {
  if (!built(id)) return [];
  return LEVELS.filter((level) => built(level.id) && (nextLevel(level.id, built) === id || ALSO_OPENS[level.id]?.includes(id))).map((level) => level.id);
}

/** The first level on the map whose finish opens this one, or null for the very first. */
export function openedBy(id: LevelId, built: BuiltCheck = isBuilt): LevelId | null {
  return openersOf(id, built)[0] ?? null;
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
