/**
 * Chatterbox: giant wind-up teeth in trainers. It keeps up with you, winds
 * its key (the warning), and then clatters after you, biting. It can't turn
 * on the spot: drive past it, or over it, and it skids. When its spring runs
 * down it stands there helpless, and everything hurts it twice as much.
 *
 * It bites upwards as well, at anyone hovering over it (leap.ts).
 */
import { FIGHTING } from './fighting.ts';
import { faceToward, rollAlong } from './ground.ts';
import { LEAP, ROBOTS } from './kinds.ts';
import { canLeapAt, crouch, crouching, flying } from './leap.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type BrainContext, type Prey, type Robot } from './types.ts';

export const CHATTERBOX = {
  /** This close, it winds itself up. */
  trigger: 11,
  warning: 0.9,
  followSpeed: 5,
  /** The clatter: this fast, for this long. */
  runSpeed: 12,
  runSeconds: 3,
  bite: 16,
  shove: 4,
  /** Between one bite and the next, it steps back to chew. */
  chewSeconds: 0.8,
  /** You have to be this far behind it before it notices and turns, and it skids for this long. */
  overshootM: 2.5,
  skidSeconds: 0.35,
  /** Run down: helpless, and hurt twice as much. */
  dizzySeconds: 2.6,
  rest: 0.8,
  maxStepUp: 0.6,
  maxDrop: 2,
};

const LEAP_BITE = { damage: CHATTERBOX.bite, seconds: LEAP.rumbleballSeconds, attack: 'bite' } as const;

export function chatterbox(robot: Robot, ctx: BrainContext): void {
  const { prey, dt } = ctx;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  robot.open = Math.max(0, robot.open - dt);
  if (robot.state === 'stunned') {
    if (robot.open === 0) robot.state = 'awake';
    return;
  }
  if (robot.leaping) return leap(robot, ctx);
  if (robot.state === 'busy') return clatter(robot, ctx);
  if (robot.state === 'warning') {
    robot.timer += dt;
    if (robot.timer < CHATTERBOX.warning) return;
    robot.state = 'busy';
    robot.timer = 0;
    robot.recoil = 0;
    faceToward(robot, prey.x);
    ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'clatter', x: robot.x, y: robot.y });
    return;
  }
  if (robot.state !== 'awake' || !prey.alive()) return;
  if (canLeapAt(robot, ctx)) {
    if (robot.cooldown === 0 && ctx.mayAttack()) crouch(robot, ctx, 'bite');
    return;
  }
  const up = prey.y - CAR_RIDE_HEIGHT - robot.y;
  const overhead = up > LEAP.fromM;
  const near = Math.abs(prey.x - robot.x);
  if (near < CHATTERBOX.trigger && !overhead && up > -2 && robot.cooldown === 0 && ctx.mayAttack()) {
    robot.state = 'warning';
    robot.timer = 0;
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'clatter' });
    return;
  }
  // Overhead it has to be nearly under them; otherwise it waits for its turn at a polite distance.
  if (near < (overhead ? LEAP.trigger - 1 : CHATTERBOX.trigger / 2)) return;
  faceToward(robot, prey.x);
  run(robot, ctx, ctx.hunting ? FIGHTING.rumbleballFollowSpeed : CHATTERBOX.followSpeed);
}

function run(robot: Robot, ctx: BrainContext, speed: number): void {
  rollAlong(ctx.world, robot, robot.facing * speed * ctx.dt, CHATTERBOX.maxStepUp, CHATTERBOX.maxDrop);
}

/** Its spring drives it for a few seconds, whatever it meets. `recoil` counts down a skid, or a mouthful. */
function clatter(robot: Robot, ctx: BrainContext): void {
  const { prey, preys, dt } = ctx;
  robot.timer += dt;
  if (robot.timer >= CHATTERBOX.runSeconds) return runDown(robot, ctx);
  if (robot.recoil > 0) {
    robot.recoil = Math.max(0, robot.recoil - dt);
    return;
  }
  const bitten = preys.find((p) => touches(robot, p));
  if (bitten) {
    bitten.hurt({ amount: CHATTERBOX.bite, from: { x: robot.x, y: robot.y + ROBOTS.chatterbox.centreHeight }, shieldBlocks: false });
    bitten.shove((bitten.x >= robot.x ? 1 : -1) * CHATTERBOX.shove, 2);
    robot.recoil = CHATTERBOX.chewSeconds;
    ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'bite', x: robot.x, y: robot.y + ROBOTS.chatterbox.centreHeight });
    return;
  }
  if ((robot.x - prey.x) * robot.facing > CHATTERBOX.overshootM) {
    robot.facing = robot.facing > 0 ? -1 : 1;
    robot.recoil = CHATTERBOX.skidSeconds;
    return;
  }
  run(robot, ctx, CHATTERBOX.runSpeed);
}

/** A little smaller than it looks, so a good hop clears it. */
function touches(robot: Robot, prey: Prey): boolean {
  const { radius } = ROBOTS.chatterbox;
  const underside = prey.y - CAR_RIDE_HEIGHT - robot.y;
  return prey.alive() && Math.abs(prey.x - robot.x) < CAR_HALF_LENGTH + radius && underside < radius * 1.6 && underside > -1;
}

function runDown(robot: Robot, ctx: BrainContext): void {
  robot.state = 'stunned';
  robot.timer = 0;
  robot.recoil = 0;
  robot.open = CHATTERBOX.dizzySeconds;
  robot.cooldown = CHATTERBOX.dizzySeconds + CHATTERBOX.rest;
  ctx.events.push({ type: 'robotStunned', id: robot.id });
}

/** Snapping at someone overhead takes all its spring. */
function leap(robot: Robot, ctx: BrainContext): void {
  if (robot.state === 'warning') return crouching(robot, ctx, LEAP_BITE);
  if (flying(robot, ctx, LEAP_BITE)) runDown(robot, ctx);
}
