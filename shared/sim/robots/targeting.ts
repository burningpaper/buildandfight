/**
 * Who a robot goes for when more than one player is in the level: the nearest one
 * still driving. It sticks with that player until another is clearly
 * closer, and never changes its mind in the middle of an attack.
 */
import { ANTI_AIR, GIVE_UP_DISTANCE, ROBOT_SIGHT_UP_DOWN, ROBOTS, SWITCH_TARGET_M } from './kinds.ts';
import type { Prey, Robot } from './types.ts';

const distance = (robot: Robot, prey: Prey) => Math.hypot(prey.x - robot.x, prey.y - robot.y);

/** The nearest of `preys`, or null if there are none. */
export function nearestTo(robot: Robot, preys: readonly Prey[]): Prey | null {
  let best: Prey | null = null;
  for (const prey of preys) if (!best || distance(robot, prey) < distance(robot, best)) best = prey;
  return best;
}

/** Whether a sleeping robot notices this player: close by, and on its own level. */
export function notices(robot: Robot, prey: Prey): boolean {
  const stats = ROBOTS[robot.kind];
  const above = prey.y - (robot.y + stats.centreHeight);
  const sameLayer = above > -ROBOT_SIGHT_UP_DOWN && above < (prey.flying ? ANTI_AIR.sightUp : ROBOT_SIGHT_UP_DOWN);
  return prey.alive() && sameLayer && Math.abs(prey.x - robot.x) < stats.wakeRange;
}

/** Whether it has lost this player: wrecked, or too far off to chase. */
export function lost(robot: Robot, prey: Prey, giveUp = GIVE_UP_DISTANCE): boolean {
  return !prey.alive() || distance(robot, prey) > giveUp;
}

/** In the middle of something it has to finish. */
export function midAttack(robot: Robot): boolean {
  return robot.state === 'busy' || robot.state === 'stunned' || robot.holding;
}

/** The player this robot is after. `preys` must not be empty; if everyone is wrecked, it's whoever it was after. */
export function chooseTarget(robot: Robot, preys: readonly Prey[], giveUp = GIVE_UP_DISTANCE): Prey {
  const current = preys.find((p) => p.id === robot.target);
  // Its claws are full, wrecked or not: letting go is part of the attack.
  if (current && robot.holding) return current;
  if (robot.state === 'asleep') {
    const seen = nearestTo(robot, preys.filter((p) => notices(robot, p)));
    if (seen) return seen;
  }
  const nearest = nearestTo(robot, preys.filter((p) => p.alive()));
  if (!nearest) return current ?? preys[0]!;
  if (!current || lost(robot, current, giveUp)) return nearest;
  const attacking = midAttack(robot) || robot.state === 'warning';
  const muchCloser = distance(robot, nearest) < distance(robot, current) - SWITCH_TARGET_M;
  return !attacking && muchCloser ? nearest : current;
}
