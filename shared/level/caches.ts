/**
 * Every purple chest, gathered from the levels as the ordinary ones are
 * (chests.ts). In code they are "caches". There are three in each long level,
 * and what is in one isn't settled until somebody opens it
 * (rules/collection.ts).
 */
import type { LevelId } from './levels.ts';
import { LEVEL_DATA } from './registry.ts';

export interface CacheDef {
  id: string;
  level: LevelId;
}

export const CACHES: readonly CacheDef[] = [...LEVEL_DATA.values()].flatMap((level) => level.caches.map(({ id }) => ({ id, level: level.id })));

const ids = CACHES.map((cache) => cache.id);
if (new Set(ids).size !== ids.length) throw new Error(`every cache needs its own id: ${ids.join(', ')}`);

export function cacheById(id: string): CacheDef | undefined {
  return CACHES.find((cache) => cache.id === id);
}

export function cachesIn(level: LevelId): CacheDef[] {
  return CACHES.filter((cache) => cache.level === level);
}
