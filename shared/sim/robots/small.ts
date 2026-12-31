/**
 * The two small robots.
 *
 * - Zipbug: zooms at the car in a swarm. A car driving at it squashes it; a
 *   slow or stopped car gets bitten. A monster wheel rolls over it at any
 *   speed, and isn't bitten. It leaps at anyone hovering over it.
 * - Buzzbolt: follows the car, hovering just ahead of it, glows, then fires
 *   a burst of four quick shots down at it. A hop into it, or a shell,
 *   finishes it. It climbs after a helicopter, and fires down on that too.
 */
import { groundBelow } from '../physicsWorld.ts';
import { ANTI_AIR, BUZZBOLT, LEAP, ROBOTS, ZIPBUG } from './kinds.ts';
import { FIGHTING } from './fighting.ts';
import { leadTarget, makeBullet } from './bullets.ts';
import { canLeapAt, crouch, crouching, flying } from './leap.ts';
import { rollAlong } from './ground.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, rollsOver, type BrainContext, type Robot } from './types.ts';

/** A Zipbug's leap at someone overhead. */
const BUG_LEAP = { damage: ZIPBUG.bite, seconds: LEAP.zipbugSeconds, attack: 'bite' } as const;

export function zipbug(robot: Robot, ctx: BrainContext): void {
  const { prey, dt, world } = ctx;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  if (robot.recoil > 0) {
    robot.recoil -= dt;
    rollAlong(world, robot, -robot.facing * ZIPBUG.recoilSpeed * dt, ZIPBUG.maxStepUp, ZIPBUG.maxDrop);
    return;
  }
  if (robot.state === 'asleep') return;
  if (robot.leaping) return bugLeap(robot, ctx);
  if (robot.cooldown === 0 && canLeapAt(robot, ctx) && ctx.mayBite()) return crouch(robot, ctx, 'bite');

  const gap = Math.abs(prey.x - robot.x) - CAR_HALF_LENGTH - ROBOTS.zipbug.radius;
  const level = Math.abs(prey.y - CAR_RIDE_HEIGHT - robot.y) < 1;
  if (gap > 0 || !level) {
    // Each bug in a swarm runs at a slightly different speed, so they spread out.
    const speed = (ctx.hunting ? FIGHTING.zipbugSpeed : ZIPBUG.speed) * (0.9 + 0.2 * spread(robot.id));
    rollAlong(world, robot, robot.facing * Math.min(speed * dt, Math.max(gap, 0) + 0.01), ZIPBUG.maxStepUp, ZIPBUG.maxDrop);
    return;
  }
  const underMonsterWheel = rollsOver(prey, robot.x);
  const squashSpeed = underMonsterWheel ? ZIPBUG.monsterSquashSpeed : ZIPBUG.squashSpeed;
  const towardIt = (robot.x - prey.x) * prey.vx > 0 && Math.abs(prey.vx) > squashSpeed;
  if (towardIt) {
    // Squashed. Under an ordinary wheel it gets a bite in on the way.
    ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'squash', x: robot.x, y: robot.y });
    if (!underMonsterWheel && ctx.mayBite()) prey.hurt({ amount: ZIPBUG.bite, from: { x: robot.x, y: robot.y + 0.3 }, shieldBlocks: false });
    ctx.damage(robot, robot.health);
    return;
  }
  if (robot.cooldown > 0 || !ctx.mayBite()) return;
  prey.hurt({ amount: ZIPBUG.bite, from: { x: robot.x, y: robot.y + 0.3 }, shieldBlocks: false });
  robot.cooldown = ZIPBUG.cooldown;
  robot.recoil = ZIPBUG.recoilSeconds;
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'bite', x: robot.x, y: robot.y + 0.3 });
}

function bugLeap(robot: Robot, ctx: BrainContext): void {
  if (robot.state === 'warning') return crouching(robot, ctx, BUG_LEAP);
  if (!flying(robot, ctx, BUG_LEAP)) return;
  robot.state = 'awake';
  robot.cooldown = LEAP.zipbugRest;
}

export function buzzbolt(robot: Robot, ctx: BrainContext): void {
  const { prey, preys, dt } = ctx;
  if (robot.state === 'asleep') return;

  // Hover a little ahead of the car, wherever it goes.
  const want = prey.x + BUZZBOLT.ahead;
  const speed = ctx.hunting ? FIGHTING.buzzboltSpeed : prey.flying ? ANTI_AIR.buzzboltSpeed : BUZZBOLT.speed;
  robot.x += Math.max(-speed * dt, Math.min(speed * dt, want - robot.x));
  const ground = groundUnder(ctx, robot);
  // Up high, when the ground steps away (a gap, a cliff), it doesn't jump with it.
  if (prey.flying) robot.lift = Math.max(0, robot.lift + robot.y - ground);
  robot.y = ground;
  climbAfter(robot, ctx);

  // Bumping into it, say with a hop, knocks half its health off: two good
  // hops bring it down.
  const centreY = robot.y + robot.lift + ROBOTS.buzzbolt.centreHeight;
  robot.touchRearm = Math.max(0, robot.touchRearm - dt);
  const bumped = preys.some((p) => p.alive() && Math.abs(p.x - robot.x) < CAR_HALF_LENGTH && Math.abs(p.y + 0.4 - centreY) < 0.9);
  if (bumped && robot.touchRearm === 0) {
    robot.touchRearm = BUZZBOLT.bumpRearm;
    ctx.damage(robot, robot.maxHealth / 2);
    if (robot.state === 'destroyed') return;
  }

  robot.timer += dt;
  if (robot.state === 'busy') return burst(robot, ctx, centreY);
  const interval = prey.flyingHigh ? ANTI_AIR.buzzboltHighInterval : BUZZBOLT.interval;
  if (robot.state === 'awake' && robot.timer >= interval - BUZZBOLT.warning) {
    if (!ctx.mayAttack()) return;
    // The glow always lasts its full time, even if the helicopter has just climbed.
    robot.timer = interval - BUZZBOLT.warning;
    robot.state = 'warning';
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'burst' });
  }
  if (robot.timer < interval) return;
  robot.state = 'busy';
  robot.timer = 0;
  robot.shots = 0;
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'burst', x: robot.x, y: centreY - 0.4 });
  burst(robot, ctx, centreY);
}

/**
 * Fires the burst's shots one after another, each aimed where the car will
 * be, spread from its back to its front so a few always land.
 */
function burst(robot: Robot, ctx: BrainContext, centreY: number): void {
  const { prey } = ctx;
  while (robot.shots < BUZZBOLT.shots && robot.timer >= robot.shots * BUZZBOLT.shotGap) {
    const from = { x: robot.x, y: centreY - 0.4 };
    const aim = leadTarget(from, prey, BUZZBOLT.shotSpeed);
    const along = robot.shots / (BUZZBOLT.shots - 1) - 0.5;
    const at = { x: aim.x + along * BUZZBOLT.spread, y: aim.y };
    ctx.bullets.push(makeBullet({ from, at, speed: BUZZBOLT.shotSpeed, damage: BUZZBOLT.shotDamage, robotId: robot.id }));
    robot.shots++;
  }
  if (robot.shots < BUZZBOLT.shots) return;
  robot.state = 'awake';
  robot.timer = 0;
}

/** Climbs to hover over a helicopter; over a car, comes back down to its usual height. */
function climbAfter(robot: Robot, { prey, dt }: BrainContext): void {
  const want = prey.flying ? Math.max(0, prey.y + ANTI_AIR.buzzboltAbove - robot.y - ROBOTS.buzzbolt.centreHeight) : 0;
  const step = ANTI_AIR.buzzboltClimb * dt;
  robot.lift += Math.max(-step, Math.min(step, want - robot.lift));
}

/** This close to its prey, side to side, it flies over the same ground, metres. */
const BESIDE_M = 3;
/** How far down it looks from its prey's height: helicopters fly high. */
const LOOK_DOWN_M = 20;

/**
 * Flying robots keep track of the ground below, for their height and the
 * bolt's landing spot. Beside its prey that's whatever the prey is over: a
 * Buzzbolt that follows somebody up a ledge has to come up with them, or it
 * would fly on inside the rock, where nobody could hit it.
 */
function groundUnder(ctx: BrainContext, robot: Robot): number {
  const { prey, world } = ctx;
  const beside = Math.abs(prey.x - robot.x) < BESIDE_M;
  const shared = beside ? groundBelow(world, robot.x, prey.y + 0.5, LOOK_DOWN_M) : null;
  // Look down from where it flies, so a roof above it never counts.
  return shared ?? groundBelow(world, robot.x, robot.y + ROBOTS.buzzbolt.centreHeight, 8) ?? robot.y;
}

/** A steady number in 0..1 from an id. */
function spread(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return (hash % 1000) / 1000;
}
