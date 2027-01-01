/**
 * Every purple chest and every blue one, gathered from the levels as the
 * ordinary ones are (chests.ts). In code they are "caches". A purple one holds
 * a weapon's piece, and a blue one ammunition; which, isn't settled until
 * somebody opens it (rules/collection.ts).
 */
import type { LevelId } from './levels.ts';
import { LEVEL_DATA } from './registry.ts';

export interface CacheDef {
  id: string;
  level: LevelId;
  /** Purple holds pieces, blue holds ammunition. */
  holds: 'pieces' | 'ammo';
}

export const CACHES: readonly CacheDef[] = [...LEVEL_DATA.values()].flatMap((level) => level.caches.map(({ id, ammo }) => ({ id, level: level.id, holds: ammo ? 'ammo' : 'pieces' }) as const));

const ids = CACHES.map((cache) => cache.id);
if (new Set(ids).size !== ids.length) throw new Error(`every cache needs its own id: ${ids.join(', ')}`);

export function cacheById(id: string): CacheDef | undefined {
  return CACHES.find((cache) => cache.id === id);
}

export function cachesIn(level: LevelId): CacheDef[] {
  return CACHES.filter((cache) => cache.level === level);
}
