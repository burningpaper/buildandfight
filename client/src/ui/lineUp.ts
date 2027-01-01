/**
 * Who is waiting in a level, for the map: worked out from the level itself, as
 * it is at this difficulty, with no page needed, so it can be tested.
 */
import type { Difficulty } from '../../../shared/difficulty.ts';
import { levelInfo, type LevelId } from '../../../shared/level/levels.ts';
import { isBuilt, levelData } from '../../../shared/level/registry.ts';
import { thinned } from '../../../shared/level/thinned.ts';
import type { RobotKind } from '../../../shared/sim/robots/index.ts';
import { GROUP_NAMES, GROUP_OF, ROBOT_GROUPS, type RobotGroup } from '../../../shared/weaponStrengths.ts';

export interface GroupLineUp {
  group: RobotGroup;
  count: number;
  /** Which robots, the most of them first. */
  kinds: { kind: RobotKind; count: number }[];
}

/** The groups in a level, the biggest first. A group with nobody in it is left out. */
export function lineUp(level: LevelId, difficulty: Difficulty): GroupLineUp[] {
  if (!isBuilt(level)) return [];
  const counts = new Map<RobotKind, number>();
  for (const { kind } of thinned(levelData(level), difficulty).robots) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const all = [...counts].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count);
  return ROBOT_GROUPS.map((group) => {
    const kinds = all.filter(({ kind }) => GROUP_OF[kind] === group);
    return { group, kinds, count: kinds.reduce((sum, { count }) => sum + count, 0) };
  })
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
}

/** In an arena, what to know about its boss. */
export function bossLine(level: LevelId): string | null {
  const { boss, name } = levelInfo(level);
  return boss ? `Every weapon hurts ${name} the same.` : null;
}

/** "27 chargers, 15 flyers", or about the boss. For screen readers. */
export function lineUpWords(level: LevelId, difficulty: Difficulty): string {
  const robots = lineUp(level, difficulty).map(({ group, count }) => `${count} ${GROUP_NAMES[group].toLowerCase()}`);
  if (!isBuilt(level)) return '';
  return [bossLine(level), robots.length > 0 ? `Robots: ${robots.join(', ')}.` : null].filter((words) => words !== null).join(' ');
}
