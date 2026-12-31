/**
 * A level with fewer robots, for Easy and Medium. The rest stay at home: the
 * same ones every time and on every device, because they are picked by a rule
 * and never by chance.
 *
 * Each fence keeps some of its own pack, a mixture still, and Snapjaw always
 * guards the gate. Nothing else about the level changes.
 */
import type { Difficulty } from '../difficulty.ts';
import type { RobotKind } from '../sim/robots/kinds.ts';
import type { RobotPlacement } from '../sim/robots/types.ts';
import type { LevelData } from './types.ts';

/** The share of robots that turn up. */
export const TURN_UP: Readonly<Record<Difficulty, number>> = { easy: 0.5, medium: 0.75, hard: 1 };
/** One robot isn't a pack. */
export const SMALLEST_PACK = 2;

/** Who stays at home first, when there are as many of each: the hardest to beat. */
const TOUGHEST_FIRST: readonly RobotKind[] = [
  'moltworm', 'saucerer', 'rivetron', 'blockhead', 'stormpuff', 'chatterbox', 'rumbleball', 'boingo', 'buzzbolt', 'zipbug',
];

export function thinned(level: LevelData, difficulty: Difficulty): LevelData {
  const share = TURN_UP[difficulty];
  if (share === 1) return level;
  const byId = new Map(level.robots.map((robot) => [robot.id, robot]));
  const inPacks = new Set(level.fights?.flatMap((fight) => fight.robots));
  const packs = level.fights?.map(({ robots }) => pick(robots.map((id) => byId.get(id)!), share, SMALLEST_PACK));
  const loose = level.robots.filter((robot) => !inPacks.has(robot.id) && robot.kind !== 'snapjaw');
  const staying = new Set([...(packs ?? []).flat(), ...pick(loose, share, 1)]);
  return {
    ...level,
    robots: level.robots.filter((robot) => staying.has(robot) || robot.kind === 'snapjaw'),
    ...(level.fights && { fights: level.fights.map((fight, i) => ({ ...fight, robots: packs![i]!.map((robot) => robot.id) })) }),
  };
}

/** Sends robots home one at a time, always from the kind there are most of, so what's left is still a mixture. */
function pick(robots: readonly RobotPlacement[], share: number, least: number): RobotPlacement[] {
  const left = [...robots];
  const keep = Math.max(Math.min(least, left.length), Math.round(left.length * share));
  while (left.length > keep) {
    const count = (kind: RobotKind) => left.filter((robot) => robot.kind === kind).length;
    const most = Math.max(...TOUGHEST_FIRST.map(count));
    const kind = TOUGHEST_FIRST.find((k) => count(k) === most)!;
    // From the middle of them, so they thin out evenly along the road.
    const same = left.filter((robot) => robot.kind === kind);
    left.splice(left.indexOf(same[same.length >> 1]!), 1);
  }
  return left;
}
