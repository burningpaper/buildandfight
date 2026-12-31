/**
 * Leaping at whatever is overhead (Stage 119). Hovering over a Zipbug or a
 * Rumbleball used to be the safest place in the game: neither could reach up.
 *
 * It crouches first, glowing orange, and only then picks where to leap: where
 * you are, not where you're going. So hanging still gets you hit, and flying
 * on dodges it. It goes up on one side and comes down on the other, unless
 * there's nowhere there to land: then it drops back where it came from.
 */
import { firstWall, footingBelow, groundBelow } from '../physicsWorld.ts';
import { LEAP, ROBOTS } from './kinds.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type BrainContext, type Prey, type Robot } from './types.ts';

interface LeapSpec {
  damage: number;
  seconds: number;
  attack: 'bite' | 'ram';
}

/** How far a vehicle's underside is above the robot's feet. */
const above = (robot: Robot, prey: Prey) => prey.y - CAR_RIDE_HEIGHT - robot.y;

/** A helicopter off the ground, or anything else well clear of it. One parked on a ledge isn't in the air. */
function inTheAir({ world }: BrainContext, prey: Prey): boolean {
  if (prey.flying) return true;
  return footingBelow(world, prey.x, prey.y, CAR_RIDE_HEIGHT + LEAP.carClearM) === null;
}

/** Whether to leap at its prey: in the air, too high for its usual attack, close enough, with nothing between them. */
export function canLeapAt(robot: Robot, ctx: BrainContext): boolean {
  const { prey, world } = ctx;
  const up = above(robot, prey);
  if (!prey.alive() || up < LEAP.fromM || up > LEAP.reachM || Math.abs(prey.x - robot.x) > LEAP.trigger) return false;
  if (!inTheAir(ctx, prey)) return false;
  const centre = { x: robot.x, y: robot.y + ROBOTS[robot.kind].centreHeight };
  return firstWall(world, centre, prey) === Infinity;
}

export function crouch(robot: Robot, ctx: BrainContext, attack: LeapSpec['attack']): void {
  robot.state = 'warning';
  robot.leaping = true;
  robot.timer = 0;
  ctx.events.push({ type: 'robotWarning', id: robot.id, attack });
}

/** The warning before a leap. At the end of it, it takes off. */
export function crouching(robot: Robot, ctx: BrainContext, { attack }: LeapSpec): void {
  const { prey } = ctx;
  robot.timer += ctx.dt;
  if (robot.timer < LEAP.warning) return;
  const { centreHeight } = ROBOTS[robot.kind];
  robot.state = 'busy';
  robot.timer = 0;
  robot.fromX = robot.x;
  robot.leapHit = false;
  // First to the top, over its prey; it can only stretch so far sideways, even if that got away while it crouched.
  robot.toX = robot.x + Math.max(-LEAP.trigger, Math.min(LEAP.trigger, prey.x - robot.x));
  robot.leapHeight = Math.max(LEAP.lowestM, Math.min(LEAP.reachM, prey.y - robot.y - centreHeight));
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack, x: robot.x, y: robot.y + centreHeight });
}

/** Up, over and down. Returns true on the step it lands. */
export function flying(robot: Robot, ctx: BrainContext, spec: LeapSpec): boolean {
  const seconds = spec.seconds * ctx.hangTime;
  const goingUp = robot.timer < seconds / 2;
  robot.timer += ctx.dt;
  const t = Math.min(1, robot.timer / seconds);
  if (goingUp && t >= 0.5) chooseLanding(robot, ctx);
  robot.x = robot.fromX + (robot.toX - robot.fromX) * (t < 0.5 ? t * 2 : t * 2 - 1);
  robot.lift = 4 * robot.leapHeight * t * (1 - t);
  strike(robot, ctx, spec);
  if (t < 1) return false;
  robot.y = landingAt(robot, ctx, robot.x) ?? robot.y;
  robot.lift = 0;
  robot.leaping = false;
  robot.timer = 0;
  return true;
}

/** Ground near enough its own height to have come from, and to get back from. */
function landingAt(robot: Robot, { world }: BrainContext, x: number): number | null {
  return groundBelow(world, x, robot.y + LEAP.landUpDown, LEAP.landUpDown * 2);
}

/** At the top: on to the far side, or back to where it took off if there's no room or no ground there. */
function chooseLanding(robot: Robot, ctx: BrainContext): void {
  const { fromX: home, toX: top } = robot;
  const { radius } = ROBOTS[robot.kind];
  const far = top + (top - home);
  const room = far - radius > ctx.fences.left && far + radius < ctx.fences.right;
  robot.fromX = top;
  robot.toX = room && landingAt(robot, ctx, far) !== null ? far : home;
}

/** Whoever is in the air and in the way is hit, once a leap. */
function strike(robot: Robot, ctx: BrainContext, { damage }: LeapSpec): void {
  if (robot.leapHit) return;
  const { centreHeight, radius } = ROBOTS[robot.kind];
  const y = robot.y + robot.lift + centreHeight;
  const inTheWay = (p: Prey) =>
    p.alive() && Math.abs(p.x - robot.x) <= CAR_HALF_LENGTH + radius && Math.abs(p.y - y) <= CAR_RIDE_HEIGHT + radius && inTheAir(ctx, p);
  const prey = ctx.preys.find(inTheWay);
  if (!prey) return;
  robot.leapHit = true;
  prey.hurt({ amount: damage, from: { x: robot.x, y }, shieldBlocks: false });
  prey.shove(0, -2);
}
