/**
 * The three medium robots. All of them come after the car.
 *
 * - Boingo: hops after the car, then crouches, leaps at where it is, and
 *   squashes. It can't be hurt in the air; after an attack it's dizzy, eyes
 *   glowing red. It leaps higher at a low helicopter, and swats it mid-leap.
 * - Rumbleball: rolls after the car, spins up, then rams, again and again.
 *   It leaps at anyone hovering over it, and can be shot on the way up.
 *   Shells bounce off while it charges. If it misses and crashes into a
 *   wall, the crash costs it half its health and leaves it stunned,
 *   taking double damage.
 * - Blockhead: creeps after the car behind a shield that blocks shells from
 *   the front. Every few seconds it lowers its shield, its launcher glows,
 *   and it fires two homing rockets; the shield stays down a moment after.
 */
import { ANTI_AIR, BLOCKHEAD, BOINGO, LEAP, ROBOTS, RUMBLEBALL } from './kinds.ts';
import { FIGHTING } from './fighting.ts';
import { groundBelow } from '../physicsWorld.ts';
import { faceToward, rollAlong } from './ground.ts';
import { canLeapAt, crouch, crouching, flying } from './leap.ts';
import { launchRocket } from './rockets.ts';
import { deckBelow, followCart } from './stowaways.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type BrainContext, type Prey, type Robot } from './types.ts';

/** A Rumbleball's leap at someone overhead. */
const BALL_LEAP = { damage: RUMBLEBALL.damage, seconds: LEAP.rumbleballSeconds, attack: 'ram' } as const;

/** Higher than any hill a leap can end on, metres. */
const SKY_M = 40;

export function boingo(robot: Robot, ctx: BrainContext): void {
  const { prey, dt } = ctx;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  robot.open = Math.max(0, robot.open - dt);
  if (robot.state === 'busy') return leap(robot, ctx);
  if (robot.state === 'warning') {
    robot.timer += dt;
    if (robot.timer < BOINGO.warning) return;
    robot.state = 'busy';
    robot.timer = 0;
    robot.fromX = robot.x;
    robot.leapHit = false;
    aimLeap(robot, ctx);
    return;
  }
  const ready = robot.state === 'awake' && prey.alive() && robot.cooldown === 0 && robot.open === 0;
  if (!ready) return;
  const close = Math.abs(prey.x - robot.x) < BOINGO.trigger;
  if (close) {
    if (!ctx.mayAttack()) return;
    robot.state = 'warning';
    robot.timer = 0;
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'squash' });
    return;
  }
  hopAfter(robot, ctx);
}

/** Leaps at where a car is; at a helicopter, higher, to where it will be at the top of the leap. */
function aimLeap(robot: Robot, { prey, hangTime }: BrainContext): void {
  robot.toX = prey.x;
  robot.leapHeight = BOINGO.height;
  if (!prey.flying) return;
  const reach = prey.y - robot.y - ROBOTS.boingo.centreHeight;
  robot.leapHeight = Math.max(BOINGO.height, Math.min(ANTI_AIR.boingoHeight, reach));
  // It passes the helicopter half way along, so it lands twice as far off.
  const meetX = prey.x + (prey.vx * BOINGO.airSeconds * hangTime) / 2;
  robot.toX = robot.x + (meetX - robot.x) * 2;
}

/** A leaping Boingo that touches a helicopter on the way knocks it down a little, once a leap. */
function swat(robot: Robot, { preys }: BrainContext): void {
  if (robot.leapHit) return;
  const { centreHeight, radius } = ROBOTS.boingo;
  const y = robot.y + robot.lift + centreHeight;
  const inTheWay = (p: Prey) =>
    p.flying && p.alive() && Math.abs(p.x - robot.x) <= CAR_HALF_LENGTH + radius && Math.abs(p.y - y) <= CAR_RIDE_HEIGHT + radius;
  const prey = preys.find(inTheWay);
  if (!prey) return;
  robot.leapHit = true;
  prey.hurt({ amount: BOINGO.damage, from: { x: robot.x, y }, shieldBlocks: false });
  prey.shove(0, -2);
}

/** A short hop towards the car, if there's ground to land on (never into a gap). */
function hopAfter(robot: Robot, ctx: BrainContext): void {
  const dx = ctx.prey.x - robot.x;
  const toX = robot.x + Math.sign(dx) * Math.min(ctx.hunting ? FIGHTING.boingoHop : BOINGO.hop, Math.abs(dx));
  const landing = groundBelow(ctx.world, toX, robot.y + BOINGO.hopHeight, BOINGO.hopHeight + (ctx.hunting ? FIGHTING.boingoHopDown : 2));
  if (landing === null) return;
  robot.state = 'busy';
  robot.hopping = true;
  robot.timer = 0;
  robot.fromX = robot.x;
  robot.toX = toX;
}

function leap(robot: Robot, ctx: BrainContext): void {
  const { preys, dt } = ctx;
  robot.timer += dt;
  const seconds = (robot.hopping ? BOINGO.hopSeconds : BOINGO.airSeconds) * ctx.hangTime;
  const height = robot.hopping ? BOINGO.hopHeight : robot.leapHeight;
  const t = Math.min(1, robot.timer / seconds);
  followCart(robot, ctx, seconds - robot.timer);
  robot.x = robot.fromX + (robot.toX - robot.fromX) * t;
  robot.lift = 4 * height * t * (1 - t);
  if (!robot.hopping) swat(robot, ctx);
  if (t < 1) return;
  robot.lift = 0;
  // Look for the ground from the top of the leap, not from where it took
  // off: landing on higher ground used to bury it inside the hill, where
  // no shell could reach it. A long leap up a hill can end higher still, so
  // if there's nothing there, look from the sky.
  const top = robot.y + height + 1;
  const landing = deckBelow(ctx.world, robot.x, top, height + 2)?.y ?? groundBelow(ctx.world, robot.x, top, height + 8);
  robot.y = landing ?? groundBelow(ctx.world, robot.x, robot.y + SKY_M, SKY_M * 2) ?? robot.y;
  if (robot.hopping) {
    robot.hopping = false;
    robot.state = 'awake';
    robot.timer = 0;
    robot.cooldown = BOINGO.hopRest;
    return;
  }
  robot.state = 'stunned';
  robot.timer = 0;
  robot.open = BOINGO.dizzySeconds;
  robot.cooldown = BOINGO.dizzySeconds + BOINGO.cooldown;
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'squash', x: robot.x, y: robot.y });
  for (const prey of preys) {
    const under = Math.abs(prey.x - robot.x) < CAR_HALF_LENGTH + ROBOTS.boingo.radius && Math.abs(prey.y - CAR_RIDE_HEIGHT - robot.y) < 1.5;
    if (!prey.alive() || !under || robot.leapHit) continue;
    prey.hurt({ amount: BOINGO.damage, from: { x: robot.x, y: robot.y + 2 }, shieldBlocks: false });
    prey.shove(0, -2);
  }
}

/** Boingo's dizzy spell ends on its own. */
export function boingoRecovers(robot: Robot): void {
  if (robot.kind === 'boingo' && robot.state === 'stunned' && robot.open === 0) robot.state = 'awake';
}

export function rumbleball(robot: Robot, ctx: BrainContext): void {
  const { prey, dt } = ctx;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  robot.open = Math.max(0, robot.open - dt);
  robot.recoil = Math.max(0, robot.recoil - dt);
  if (robot.state !== 'busy') spikes(robot, ctx);
  if (robot.state === 'stunned') {
    if (robot.open === 0) robot.state = 'awake';
    return;
  }
  if (robot.leaping) return ballLeap(robot, ctx);
  if (robot.state === 'busy') return charge(robot, ctx);
  if (robot.state === 'warning') {
    robot.timer += dt;
    if (robot.timer < RUMBLEBALL.warning) return;
    robot.state = 'busy';
    robot.timer = 0;
    robot.fromX = robot.x;
    ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'ram', x: robot.x, y: robot.y });
    return;
  }
  if (robot.state !== 'awake' || !prey.alive()) return;
  if (canLeapAt(robot, ctx)) {
    if (robot.cooldown === 0 && ctx.mayAttack()) crouch(robot, ctx, 'ram');
    return;
  }
  // Someone overhead has to be nearly on top of it, so it rolls right under them.
  const overhead = prey.flying && prey.y - CAR_RIDE_HEIGHT - robot.y > LEAP.fromM;
  const close = Math.abs(prey.x - robot.x) < (overhead ? LEAP.trigger - 1 : RUMBLEBALL.trigger);
  const level = Math.abs(prey.y - CAR_RIDE_HEIGHT - robot.y) < 2.5;
  if (close && level && !overhead && robot.cooldown === 0) {
    if (!ctx.mayAttack()) return;
    robot.state = 'warning';
    robot.timer = 0;
    faceToward(robot, prey.x);
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'ram' });
    return;
  }
  // Up or down a slope there's no ram to be had, so it comes closer: standing there is no way to be left alone.
  const outOfLine = !level && !overhead && Math.abs(prey.x - robot.x) > RUMBLEBALL.comesWithin;
  if (!close || outOfLine) {
    faceToward(robot, prey.x);
    rollAlong(ctx.world, robot, robot.facing * (ctx.hunting ? FIGHTING.rumbleballFollowSpeed : RUMBLEBALL.followSpeed) * dt, RUMBLEBALL.maxStepUp, RUMBLEBALL.maxDrop);
  }
}

/**
 * Whether the car touches the ball. It's round: a car hopping over it clears
 * it once its underside is outside the circle, not just above a box around it.
 */
function touches(robot: Robot, prey: Prey): boolean {
  const { radius } = ROBOTS.rumbleball;
  const sideways = Math.max(0, Math.abs(prey.x - robot.x) - CAR_HALF_LENGTH);
  const above = Math.max(0, prey.y - CAR_RIDE_HEIGHT - (robot.y + radius));
  return prey.alive() && sideways * sideways + above * above < radius * radius && prey.y - robot.y > -1;
}

/** Driving into it while it sits or spins: its spikes push you back. */
function spikes(robot: Robot, ctx: BrainContext): void {
  if (robot.recoil > 0) return;
  const prey = ctx.preys.find((p) => touches(robot, p));
  if (!prey || !ctx.mayBite()) return;
  const away = prey.x > robot.x ? 1 : -1;
  prey.hurt({ amount: RUMBLEBALL.spikes, from: { x: robot.x, y: robot.y + ROBOTS.rumbleball.radius }, shieldBlocks: false });
  prey.shove(away * RUMBLEBALL.spikeShove, 2);
  robot.recoil = RUMBLEBALL.spikeCooldown;
}

function charge(robot: Robot, ctx: BrainContext): void {
  const { preys, dt } = ctx;
  const { radius } = ROBOTS.rumbleball;
  // Only while it's still coming at the car: once it has rolled past
  // underneath, it's heading away.
  const prey = preys.find((p) => (p.x - robot.x) * robot.facing > 0 && touches(robot, p));
  if (prey) {
    prey.hurt({ amount: RUMBLEBALL.damage, from: { x: robot.x, y: robot.y + radius }, shieldBlocks: false });
    prey.shove(robot.facing * RUMBLEBALL.shove, 3);
    return stopRolling(robot, RUMBLEBALL.rest);
  }
  const nextX = robot.x + robot.facing * RUMBLEBALL.speed * dt;
  const intoFence = nextX + radius > ctx.fences.right || nextX - radius < ctx.fences.left;
  const moved = !intoFence && rollAlong(ctx.world, robot, nextX - robot.x, RUMBLEBALL.maxStepUp, RUMBLEBALL.maxDrop);
  if (!moved) {
    robot.state = 'stunned';
    robot.open = RUMBLEBALL.stunSeconds;
    robot.cooldown = RUMBLEBALL.stunSeconds + RUMBLEBALL.rest;
    ctx.events.push({ type: 'robotStunned', id: robot.id });
    ctx.damage(robot, (RUMBLEBALL.wallDamage * robot.maxHealth) / ROBOTS.rumbleball.health);
    return;
  }
  if (Math.abs(robot.x - robot.fromX) >= RUMBLEBALL.range) stopRolling(robot, RUMBLEBALL.rest);
}

/** A leap that hits nobody leaves it dizzy: the moment to shoot it. */
function ballLeap(robot: Robot, ctx: BrainContext): void {
  if (robot.state === 'warning') return crouching(robot, ctx, BALL_LEAP);
  if (!flying(robot, ctx, BALL_LEAP)) return;
  if (robot.leapHit) return stopRolling(robot, RUMBLEBALL.rest);
  robot.state = 'stunned';
  robot.open = LEAP.dizzySeconds;
  robot.cooldown = LEAP.dizzySeconds + RUMBLEBALL.rest;
  ctx.events.push({ type: 'robotStunned', id: robot.id });
}

function stopRolling(robot: Robot, rest: number): void {
  robot.state = 'awake';
  robot.timer = 0;
  robot.cooldown = rest;
}

export function blockhead(robot: Robot, ctx: BrainContext): void {
  const { prey, dt } = ctx;
  robot.open = Math.max(0, robot.open - dt);
  if (robot.state === 'asleep') return;
  faceToward(robot, prey.x);
  const leaving = ctx.hunting && (robot.x - robot.homeX) * robot.facing >= FIGHTING.blockheadPost;
  if (Math.abs(prey.x - robot.x) > BLOCKHEAD.keepAway && !leaving) {
    rollAlong(ctx.world, robot, robot.facing * (ctx.hunting ? FIGHTING.blockheadSpeed : BLOCKHEAD.speed) * dt, BLOCKHEAD.maxStepUp, BLOCKHEAD.maxDrop);
  }
  robot.timer += dt;
  if (robot.state === 'busy') return salvo(robot, ctx);
  if (robot.state === 'awake' && robot.timer >= BLOCKHEAD.interval - BLOCKHEAD.warning) {
    // It doesn't wait for a turn, but it does take one.
    ctx.mayAttack();
    robot.state = 'warning';
    // It lowers its shield to aim, and keeps it down until after the salvo.
    robot.open = BLOCKHEAD.warning + (ctx.hunting ? FIGHTING.blockheadPeekSeconds : BLOCKHEAD.peekSeconds);
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'salvo' });
  }
  if (robot.timer < BLOCKHEAD.interval) return;
  robot.state = 'busy';
  robot.timer = 0;
  robot.shots = 0;
  const launcher = launcherOf(robot);
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'salvo', x: launcher.x, y: launcher.y });
  salvo(robot, ctx);
}

/** Where Blockhead's rockets leave from: the launcher on its roof. */
export function launcherOf(robot: Robot): { x: number; y: number } {
  return { x: robot.x - robot.facing * 0.2, y: robot.y + BLOCKHEAD.launcherHeight };
}

/** Fires the salvo's rockets one after another, up and towards the car. */
function salvo(robot: Robot, ctx: BrainContext): void {
  while (robot.shots < BLOCKHEAD.rockets && robot.timer >= robot.shots * BLOCKHEAD.rocketGap) {
    const degrees = BLOCKHEAD.launchDegrees[robot.shots % BLOCKHEAD.launchDegrees.length]!;
    const up = (degrees * Math.PI) / 180;
    const angle = robot.facing > 0 ? up : Math.PI - up;
    ctx.rockets.push(launchRocket(ctx.rocketId(), launcherOf(robot), angle, robot.id, ctx.prey.id));
    robot.shots++;
  }
  if (robot.shots < BLOCKHEAD.rockets) return;
  robot.state = 'awake';
  robot.timer = 0;
}

/**
 * Whether Blockhead's shield stops a shell travelling (vx, vy): it covers the
 * front, but not when it's peeking, and not shells coming down from above.
 */
export function shieldStops(robot: Robot, shell: { vx: number; vy: number }): boolean {
  if (robot.kind !== 'blockhead' || robot.open > 0) return false;
  const towardFace = shell.vx * robot.facing < 0;
  const speed = Math.hypot(shell.vx, shell.vy) || 1;
  const steepDown = -shell.vy / speed > Math.sin((BLOCKHEAD.overShieldDegrees * Math.PI) / 180);
  return towardFace && !steepDown;
}
