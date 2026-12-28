/**
 * The two small robots.
 *
 * - Zipbug: zooms at the car in a swarm. A car driving at it squashes it; a
 *   slow or stopped car gets bitten.
 * - Buzzbolt: hovers a little ahead of the car, glows, then drops a bolt
 *   straight down. A hop into it, or a shell, finishes it.
 */
import { groundBelow } from '../physicsWorld.ts';
import { BUZZBOLT, ROBOTS, ZIPBUG } from './kinds.ts';
import { rollAlong } from './ground.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type BrainContext, type Robot } from './types.ts';

export function zipbug(robot: Robot, ctx: BrainContext): void {
  const { prey, dt, world } = ctx;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  if (robot.recoil > 0) {
    robot.recoil -= dt;
    rollAlong(world, robot, -robot.facing * ZIPBUG.recoilSpeed * dt, ZIPBUG.maxStepUp, ZIPBUG.maxDrop);
    return;
  }
  if (robot.state === 'asleep') return;

  const gap = Math.abs(prey.x - robot.x) - CAR_HALF_LENGTH - ROBOTS.zipbug.radius;
  const level = Math.abs(prey.y - CAR_RIDE_HEIGHT - robot.y) < 1;
  if (gap > 0 || !level) {
    // Each bug in a swarm runs at a slightly different speed, so they spread out.
    const speed = ZIPBUG.speed * (0.9 + 0.2 * spread(robot.id));
    rollAlong(world, robot, robot.facing * Math.min(speed * dt, Math.max(gap, 0) + 0.01), ZIPBUG.maxStepUp, ZIPBUG.maxDrop);
    return;
  }
  const towardIt = (robot.x - prey.x) * prey.vx > 0 && Math.abs(prey.vx) > ZIPBUG.squashSpeed;
  if (towardIt) {
    ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'squash', x: robot.x, y: robot.y });
    ctx.damage(robot, robot.health);
    return;
  }
  if (robot.cooldown > 0) return;
  prey.hurt({ amount: ZIPBUG.bite, from: { x: robot.x, y: robot.y + 0.3 }, shieldBlocks: false });
  robot.cooldown = ZIPBUG.cooldown;
  robot.recoil = ZIPBUG.recoilSeconds;
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'bite', x: robot.x, y: robot.y + 0.3 });
}

export function buzzbolt(robot: Robot, ctx: BrainContext): void {
  const { prey, dt } = ctx;
  if (robot.state === 'asleep') return;

  // Hover a little ahead of the car, never far from home.
  const want = Math.max(robot.homeX - BUZZBOLT.leash, Math.min(robot.homeX + BUZZBOLT.leash, prey.x + BUZZBOLT.ahead));
  const step = Math.max(-BUZZBOLT.speed * dt, Math.min(BUZZBOLT.speed * dt, want - robot.x));
  robot.x += step;
  robot.y = groundUnder(ctx, robot);

  // Bumping into it, say with a hop, knocks it out of the sky.
  const centreY = robot.y + ROBOTS.buzzbolt.centreHeight;
  if (prey.alive() && Math.abs(prey.x - robot.x) < CAR_HALF_LENGTH && Math.abs(prey.y + 0.4 - centreY) < 0.9) {
    ctx.damage(robot, robot.health);
    return;
  }

  robot.timer += dt;
  if (robot.state === 'awake' && robot.timer >= BUZZBOLT.interval - BUZZBOLT.warning) {
    robot.state = 'warning';
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'drop' });
  }
  if (robot.timer < BUZZBOLT.interval) return;
  robot.timer = 0;
  robot.state = 'awake';
  ctx.drops.push({ x: robot.x, y: centreY - 0.4, vy: 0, from: robot.id });
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'drop', x: robot.x, y: centreY - 0.4 });
}

/** Flying robots keep track of the ground below, for their height and the bolt's landing spot. */
function groundUnder(ctx: BrainContext, robot: Robot): number {
  // Look down from where it flies, so a roof above it never counts.
  return groundBelow(ctx.world, robot.x, robot.y + ROBOTS.buzzbolt.centreHeight, 8) ?? robot.y;
}

/** A steady number in 0..1 from an id. */
function spread(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return (hash % 1000) / 1000;
}
