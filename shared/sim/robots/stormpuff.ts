/**
 * Stormpuff: a thundercloud with an eye in it. It hangs over you, cars and
 * helicopters alike. When it stops moving, the ground under it glows, and a
 * second later lightning comes straight down: be somewhere else.
 *
 * Its cloud soaks up half of every hit. Boosting past it, or flying past
 * flat out, blows the cloud away for a few seconds. Bare, it can't make
 * lightning, and hits hurt it more than usual.
 */
import { firstWall } from '../physicsWorld.ts';
import { ANTI_AIR } from './kinds.ts';
import { FIGHTING } from './fighting.ts';
import { climbAfter, flyTowards } from './hover.ts';
import { ROBOTS } from './kinds.ts';
import { CAR_HALF_LENGTH, type BrainContext, type Prey, type Robot } from './types.ts';

export const STORMPUFF = {
  speed: 6,
  /** It stops and glows once it's this nearly overhead. */
  trigger: 1,
  warning: 1,
  damage: 22,
  /** Lightning hurts this far either side of where it lands. */
  halfWidth: 0.6,
  /** The flash itself. */
  flashSeconds: 0.35,
  rest: 2.2,
  /** Hovers this far over a helicopter. */
  above: 3.4,
  /** Rushing past this close, across and up or down, blows its cloud away... */
  blowM: 4,
  blowUpDownM: 5,
  /** ...for this long. */
  bareSeconds: 5,
  /** What gets through the cloud, and what a hit does without it. */
  cloudShare: 0.5,
  bareTimes: 1.5,
};

export function stormpuff(robot: Robot, ctx: BrainContext): void {
  const { prey, preys, dt } = ctx;
  if (robot.state === 'asleep') return;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  robot.open = Math.max(0, robot.open - dt);
  if (robot.open === 0 && preys.some((p) => blowsAway(robot, p))) {
    robot.open = STORMPUFF.bareSeconds;
    robot.state = 'awake';
    robot.timer = 0;
    ctx.events.push({ type: 'robotStunned', id: robot.id });
  }
  climbAfter(robot, ctx, STORMPUFF.above);
  robot.timer += dt;
  if (robot.state === 'busy') {
    if (robot.timer < STORMPUFF.flashSeconds) return;
    robot.state = 'awake';
    robot.cooldown = STORMPUFF.rest;
    return;
  }
  if (robot.state === 'warning') {
    if (robot.timer >= STORMPUFF.warning) strike(robot, ctx);
    return;
  }
  flyTowards(robot, prey.x, ctx.hunting ? FIGHTING.buzzboltSpeed : prey.flying ? ANTI_AIR.buzzboltSpeed : STORMPUFF.speed, ctx);
  const overhead = prey.alive() && Math.abs(prey.x - robot.x) < STORMPUFF.trigger;
  if (!overhead || robot.open > 0 || robot.cooldown > 0 || !ctx.mayAttack()) return;
  robot.state = 'warning';
  robot.timer = 0;
  ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'zap' });
}

const eyeOf = (robot: Robot) => ({ x: robot.x, y: robot.y + robot.lift + ROBOTS.stormpuff.centreHeight });

function blowsAway(robot: Robot, prey: Prey): boolean {
  const eye = eyeOf(robot);
  return prey.rushing === true && prey.alive() && Math.abs(prey.x - eye.x) < STORMPUFF.blowM && Math.abs(prey.y - eye.y) < STORMPUFF.blowUpDownM;
}

/** Straight down, at everyone in the way. A roof keeps it off. */
function strike(robot: Robot, ctx: BrainContext): void {
  robot.state = 'busy';
  robot.timer = 0;
  const eye = eyeOf(robot);
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'zap', x: robot.x, y: robot.y });
  for (const prey of ctx.preys) {
    const under = Math.abs(prey.x - robot.x) < CAR_HALF_LENGTH + STORMPUFF.halfWidth && prey.y < eye.y && prey.y > robot.y - 1;
    if (!under || !prey.alive() || firstWall(ctx.world, eye, prey) !== Infinity) continue;
    prey.hurt({ amount: STORMPUFF.damage, from: eye, shieldBlocks: false });
    prey.shove(0, -2);
  }
}
