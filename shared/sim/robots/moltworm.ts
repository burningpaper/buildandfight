/**
 * Moltworm: a worm of hot rock. It tunnels after you as a glowing bump, and
 * nothing can touch it down there. Under you it stops, the ground bubbles,
 * and it bursts out in an arc with its jaws open. Then it lies there getting
 * its breath back, and everything hurts it twice as much, until it digs in.
 *
 * It swims through any ground, not just beside lava: a pack with a worm in it
 * must never be left waiting for a lava pool that has risen or gone.
 */
import { groundBelow } from '../physicsWorld.ts';
import { FIGHTING } from './fighting.ts';
import { faceToward, rollAlong } from './ground.ts';
import { ROBOTS } from './kinds.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type BrainContext, type Prey, type Robot } from './types.ts';

export const MOLTWORM = {
  /** This near under you, it stops and bubbles. */
  trigger: 1.5,
  warning: 1,
  digSpeed: 5,
  airSeconds: 1.3,
  /** At least this high, and as high as any helicopter flies. */
  height: 3.2,
  highest: 14,
  /** Over you and down on the other side: this far at least, and at most. */
  shortest: 4,
  furthest: 7,
  damage: 24,
  /** Out of breath, above the ground, for this long. */
  dizzySeconds: 2.6,
  rest: 0.8,
  /** It comes down on ground no further up or down than this, or back in its own hole. */
  landUpDown: 3,
  maxStepUp: 1,
  maxDrop: 3,
};

/** Down in the ground, where nothing reaches it and guns don't look for it. */
export const isUnderground = (robot: Robot): boolean => robot.kind === 'moltworm' && robot.state !== 'busy' && robot.state !== 'stunned';

export function moltworm(robot: Robot, ctx: BrainContext): void {
  const { prey, world, dt } = ctx;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  robot.open = Math.max(0, robot.open - dt);
  if (robot.state === 'stunned') {
    if (robot.open === 0) robot.state = 'awake';
    return;
  }
  if (robot.state === 'busy') return burst(robot, ctx);
  if (robot.state === 'warning') {
    robot.timer += dt;
    if (robot.timer >= MOLTWORM.warning) erupt(robot, ctx);
    return;
  }
  if (robot.state !== 'awake' || !prey.alive()) return;
  if (Math.abs(prey.x - robot.x) > MOLTWORM.trigger) {
    faceToward(robot, prey.x);
    rollAlong(world, robot, robot.facing * (ctx.hunting ? FIGHTING.rumbleballFollowSpeed : MOLTWORM.digSpeed) * dt, MOLTWORM.maxStepUp, MOLTWORM.maxDrop);
    return;
  }
  const up = prey.y - robot.y;
  if (robot.cooldown > 0 || up < -1 || up > MOLTWORM.highest || !ctx.mayAttack()) return;
  robot.state = 'warning';
  robot.timer = 0;
  ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'erupt' });
}

/** It picks its arc now, at where you are: moving off while it bubbled is what saves you. */
function erupt(robot: Robot, ctx: BrainContext): void {
  const { prey, world } = ctx;
  const { centreHeight, radius } = ROBOTS.moltworm;
  const dx = prey.x - robot.x;
  const way = dx === 0 ? robot.facing : Math.sign(dx);
  const far = Math.max(MOLTWORM.shortest, Math.min(MOLTWORM.furthest, Math.abs(dx) * 2));
  // Up against a fence there's less room, but never the other way: that would make the fence a safe place to wait.
  const x = Math.max(ctx.fences.left + radius, Math.min(ctx.fences.right - radius, robot.x + way * far));
  const lands = [x, prey.x].find((to) => groundBelow(world, to, robot.y + MOLTWORM.landUpDown, MOLTWORM.landUpDown * 2) !== null);
  // Nowhere to come down but its own hole: straight up, and back.
  const toX = lands ?? robot.x;
  Object.assign(robot, {
    state: 'busy', timer: 0, leapHit: false, fromX: robot.x, toX,
    leapHeight: Math.max(MOLTWORM.height, Math.min(MOLTWORM.highest, prey.y - robot.y - centreHeight + 0.5)),
  });
  if (toX !== robot.x) robot.facing = toX > robot.x ? 1 : -1;
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'erupt', x: robot.x, y: robot.y });
}

function burst(robot: Robot, ctx: BrainContext): void {
  robot.timer += ctx.dt;
  const t = Math.min(1, robot.timer / (MOLTWORM.airSeconds * ctx.hangTime));
  robot.x = robot.fromX + (robot.toX - robot.fromX) * t;
  robot.lift = 4 * robot.leapHeight * t * (1 - t);
  const prey = robot.leapHit ? undefined : ctx.preys.find((p) => touches(robot, p));
  if (prey) {
    robot.leapHit = true;
    prey.hurt({ amount: MOLTWORM.damage, from: { x: robot.x, y: robot.y }, shieldBlocks: false });
    prey.shove(robot.facing * 2, 4);
  }
  if (t < 1) return;
  robot.lift = 0;
  robot.y = groundBelow(ctx.world, robot.x, robot.y + MOLTWORM.landUpDown, MOLTWORM.landUpDown * 2) ?? robot.y;
  robot.state = 'stunned';
  robot.timer = 0;
  robot.open = MOLTWORM.dizzySeconds;
  robot.cooldown = MOLTWORM.dizzySeconds + MOLTWORM.rest;
  ctx.events.push({ type: 'robotStunned', id: robot.id });
}

function touches(robot: Robot, prey: Prey): boolean {
  const { centreHeight, radius } = ROBOTS.moltworm;
  const y = robot.y + robot.lift + centreHeight;
  return prey.alive() && Math.abs(prey.x - robot.x) <= CAR_HALF_LENGTH + radius * 0.6 && Math.abs(prey.y - y) <= CAR_RIDE_HEIGHT + radius;
}
