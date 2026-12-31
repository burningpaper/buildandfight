/**
 * Rivetron: a rivet gun on four legs, and the only robot that would rather
 * not be near you. It keeps its distance, takes aim, and fires three rivets,
 * each where you're about to be. Then it has to reload, with its red light
 * showing: that's when to go for it.
 *
 * Rivets are bullets (bullets.ts), so floors, girders and a shield on the
 * nose stop them. It aims at helicopters as happily as at cars.
 */
import { firstWall } from '../physicsWorld.ts';
import { leadTarget, makeBullet } from './bullets.ts';
import { FIGHTING } from './fighting.ts';
import { faceToward, rollAlong } from './ground.ts';
import type { BrainContext, Robot } from './types.ts';

export const RIVETRON = {
  /** How far off it shoots from. Rivets fly a little further. */
  range: 16,
  /** It likes to be this far away: nearer, it backs off. */
  keepAway: 7,
  walkSpeed: 4,
  backSpeed: 5,
  warning: 0.9,
  rivets: 3,
  rivetGap: 0.28,
  rivetSpeed: 17,
  rivetDamage: 8,
  reloadSeconds: 3,
  /** Its barrel's tip: ahead of its middle, and above the ground. */
  muzzle: { ahead: 1.5, up: 1.25 },
  maxStepUp: 0.8,
  maxDrop: 2,
};

export function muzzleOf(robot: Robot): { x: number; y: number } {
  return { x: robot.x + robot.facing * RIVETRON.muzzle.ahead, y: robot.y + RIVETRON.muzzle.up };
}

export function rivetron(robot: Robot, ctx: BrainContext): void {
  const { prey, world, dt } = ctx;
  robot.open = Math.max(0, robot.open - dt);
  if (robot.state === 'asleep') return;
  if (robot.state === 'busy') return fire(robot, ctx);
  faceToward(robot, prey.x);
  if (robot.state === 'warning') {
    robot.timer += dt;
    if (robot.timer < RIVETRON.warning) return;
    robot.state = 'busy';
    robot.timer = 0;
    robot.shots = 0;
    ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'rivets', ...muzzleOf(robot) });
    return fire(robot, ctx);
  }
  // It stands still to reload.
  if (robot.open > 0 || !prey.alive()) return;
  const clear = canSee(robot, ctx);
  if (clear && ctx.mayAttack()) {
    robot.state = 'warning';
    robot.timer = 0;
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'rivets' });
    return;
  }
  const walk = (speed: number) => rollAlong(world, robot, speed * dt, RIVETRON.maxStepUp, RIVETRON.maxDrop);
  if (!clear) walk(robot.facing * (ctx.hunting ? FIGHTING.rumbleballFollowSpeed : RIVETRON.walkSpeed));
  else if (Math.abs(prey.x - robot.x) < RIVETRON.keepAway) walk(-robot.facing * RIVETRON.backSpeed);
}

/** Near enough, with nothing in the way: nor is its barrel poking through a wall it's standing against. */
function canSee(robot: Robot, { prey, world }: BrainContext): boolean {
  const muzzle = muzzleOf(robot);
  if (Math.hypot(prey.x - muzzle.x, prey.y - muzzle.y) > RIVETRON.range) return false;
  return firstWall(world, { x: robot.x, y: muzzle.y }, muzzle) === Infinity && firstWall(world, muzzle, prey) === Infinity;
}

function fire(robot: Robot, ctx: BrainContext): void {
  robot.timer += ctx.dt;
  while (robot.shots < RIVETRON.rivets && robot.timer >= robot.shots * RIVETRON.rivetGap) {
    const from = muzzleOf(robot);
    const at = leadTarget(from, ctx.prey, RIVETRON.rivetSpeed);
    ctx.bullets.push(makeBullet({ from, at, speed: RIVETRON.rivetSpeed, damage: RIVETRON.rivetDamage, robotId: robot.id }));
    robot.shots++;
  }
  if (robot.shots < RIVETRON.rivets) return;
  robot.state = 'awake';
  robot.timer = 0;
  robot.open = RIVETRON.reloadSeconds;
}
