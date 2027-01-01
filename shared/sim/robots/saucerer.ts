/**
 * Saucerer: a flying saucer in a wizard's hat. It hovers over you and turns
 * on its beam. Get out from under it before the beam is full, or it lifts you
 * up and slams you down.
 *
 * Its red light shows only while the beam is on, and hits hurt it twice as
 * much then. Enough of them break the beam, whoever fires them, and so does
 * swapping left and right, as with Snapjaw. It's dizzy after that.
 */
import type { World } from 'planck';
import { firstWall } from '../physicsWorld.ts';
import { FIGHTING } from './fighting.ts';
import { climbAfter, flyTowards, liftOver } from './hover.ts';
import { ANTI_AIR, ROBOTS } from './kinds.ts';
import type { BrainContext, Prey, Robot } from './types.ts';

export const SAUCERER = {
  speed: 6,
  trigger: 1.5,
  warning: 1.1,
  /** It drifts after you while the beam fills: slower than anything drives. */
  driftSpeed: 3,
  /** Within this far of its middle when the beam is full, you're caught. */
  beamHalfWidth: 1.7,
  /** How high it lifts you, in how long, and when it drops you. */
  rise: 2.6,
  riseSeconds: 1.3,
  holdSeconds: 2.3,
  slam: 32,
  /** Hovers this far over whoever it's after. */
  above: 3.5,
  /** This share of its health, lost while it holds somebody, breaks the beam... */
  breakShare: 0.15,
  /** ...and so do this many swaps left and right. */
  wiggles: 6,
  dizzySeconds: 2,
  rest: 2.5,
};

const lightOf = (robot: Robot) => ({ x: robot.x, y: robot.y + robot.lift + ROBOTS.saucerer.centreHeight });

export function saucerer(robot: Robot, ctx: BrainContext): void {
  const { prey, dt } = ctx;
  if (robot.state === 'asleep') return;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  robot.open = Math.max(0, robot.open - dt);
  if (robot.holding) return beam(robot, ctx);
  climbAfter(robot, ctx, SAUCERER.above);
  if (robot.state === 'stunned') {
    if (robot.open === 0) robot.state = 'awake';
    return;
  }
  if (robot.state === 'warning') {
    robot.timer += dt;
    flyTowards(robot, prey.x, SAUCERER.driftSpeed, ctx);
    if (robot.timer < SAUCERER.warning) return;
    if (inBeam(robot, ctx)) return grab(robot, prey, ctx);
    robot.state = 'awake';
    robot.open = 0;
    robot.cooldown = 1;
    return;
  }
  flyTowards(robot, prey.x, ctx.hunting ? FIGHTING.buzzboltSpeed : prey.flying ? ANTI_AIR.buzzboltSpeed : SAUCERER.speed, ctx);
  const overhead = prey.alive() && !ctx.isHeld(prey.id) && Math.abs(prey.x - robot.x) < SAUCERER.trigger;
  if (!overhead || robot.cooldown > 0 || !ctx.mayAttack()) return;
  robot.state = 'warning';
  robot.timer = 0;
  robot.open = SAUCERER.warning + 0.1;
  ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'beam' });
}

function inBeam(robot: Robot, { prey, world, isHeld }: BrainContext): boolean {
  const light = lightOf(robot);
  return prey.alive() && !isHeld(prey.id) && Math.abs(prey.x - robot.x) < SAUCERER.beamHalfWidth && prey.y < light.y && firstWall(world, light, prey) === Infinity;
}

/** `fromX` and `leapHeight` keep where it caught them, so every device lifts them from the same place. */
function grab(robot: Robot, prey: Prey, ctx: BrainContext): void {
  Object.assign(robot, { state: 'busy', holding: true, timer: 0, wiggles: 0, lastSteer: 0, heldDamage: 0, fromX: prey.x, leapHeight: prey.y });
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'beam', x: prey.x, y: prey.y, player: prey.id });
}

/** Where the beam has its car now: up, slowing at the top, and never through a ceiling. */
export function liftCar(robot: Robot, prey: Pick<Prey, 'hold'>, world: World): void {
  const from = { x: robot.fromX, y: robot.leapHeight };
  const headroom = 1.2;
  const room = firstWall(world, from, { x: from.x, y: from.y + SAUCERER.rise + headroom });
  const rise = room === Infinity ? SAUCERER.rise : Math.max(0, room * (SAUCERER.rise + headroom) - headroom);
  const t = Math.min(1, robot.timer / SAUCERER.riseSeconds);
  prey.hold(from.x, from.y + rise * t * (2 - t));
}

function beam(robot: Robot, ctx: BrainContext): void {
  const { prey, dt, world } = ctx;
  robot.timer += dt;
  robot.open = 0.2;
  robot.x += (robot.fromX - robot.x) * Math.min(1, dt * 6);
  const want = liftOver(robot, { x: robot.fromX, y: robot.leapHeight }, SAUCERER.rise + SAUCERER.above - 0.8, world);
  robot.lift += Math.max(-4 * dt, Math.min(4 * dt, want - robot.lift));
  if (prey.steer !== 0 && prey.steer !== robot.lastSteer) {
    if (robot.lastSteer !== 0) robot.wiggles++;
    robot.lastSteer = prey.steer;
  }
  const broken = robot.wiggles >= SAUCERER.wiggles || robot.heldDamage >= robot.maxHealth * SAUCERER.breakShare;
  if (broken || !prey.alive()) return dropCar(robot, ctx, broken);
  if (robot.timer >= SAUCERER.holdSeconds) {
    dropCar(robot, ctx, false);
    prey.shove(0, -9);
    prey.hurt({ amount: SAUCERER.slam, from: lightOf(robot), shieldBlocks: false });
    ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'slam', x: prey.x, y: prey.y });
    return;
  }
  liftCar(robot, prey, world);
}

/** The beam goes out. Broken by its victim or their friends, it's dizzy for a while. */
export function dropCar(robot: Robot, { events }: Pick<BrainContext, 'events'>, broken = false): void {
  robot.holding = false;
  robot.timer = 0;
  robot.state = broken ? 'stunned' : 'awake';
  robot.open = broken ? SAUCERER.dizzySeconds : 0;
  robot.cooldown = SAUCERER.rest + robot.open;
  events.push({ type: 'robotLetGo', id: robot.id });
  if (broken) events.push({ type: 'robotStunned', id: robot.id });
}
