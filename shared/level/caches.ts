/**
 * Every hidden cache and the weapon piece in it, gathered from the levels as
 * the chests are (chests.ts). There is one cache for each piece, so the
 * pieces a player has found also say which caches they have opened.
 */
import type { PieceId } from '../pieces.ts';
import type { LevelId } from './levels.ts';
import { LEVEL_DATA } from './registry.ts';

export interface CacheDef {
  id: string;
  piece: PieceId;
  level: LevelId;
}

export const CACHES: readonly CacheDef[] = [...LEVEL_DATA.values()].flatMap((level) =>
  level.caches.map(({ id, piece }) => ({ id, piece, level: level.id })),
);

for (const key of ['id', 'piece'] as const) {
  const seen = CACHES.map((cache) => cache[key]);
  if (new Set(seen).size !== seen.length) throw new Error(`every cache needs its own ${key}: ${seen.join(', ')}`);
}

export function cacheById(id: string): CacheDef | undefined {
  return CACHES.find((cache) => cache.id === id);
}
