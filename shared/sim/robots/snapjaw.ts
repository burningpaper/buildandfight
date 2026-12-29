/**
 * Snapjaw, the mini boss at the gate. It's a solid block, so no car gets
 * past until it's destroyed. When a car comes within reach, its claws open
 * for a second, then grab and shake it.
 *
 * Getting free never depends on anyone else: swap left and right a few
 * times, or hurt it enough, or simply wait, because it never holds on for
 * long. The other player's shells count too: they can shoot you free.
 */
import { ROBOTS, SNAPJAW } from './kinds.ts';
import { CAR_HALF_LENGTH, type BrainContext, type Prey, type Robot } from './types.ts';

export function snapjaw(robot: Robot, ctx: BrainContext): void {
  const { dt } = ctx;
  robot.cooldown = Math.max(0, robot.cooldown - dt);
  if (robot.holding) return shake(robot, ctx);
  if (robot.state === 'warning') {
    robot.timer += dt;
    if (robot.timer < SNAPJAW.warning) return;
    robot.state = 'awake';
    if (inReach(robot, ctx)) grab(robot, ctx);
    else robot.cooldown = 1;
    return;
  }
  if (robot.state === 'awake' && robot.cooldown === 0 && inReach(robot, ctx)) {
    robot.state = 'warning';
    robot.timer = 0;
    ctx.events.push({ type: 'robotWarning', id: robot.id, attack: 'grab' });
  }
}

/** Its front edge faces the car; the claws reach a little beyond it. */
function inReach(robot: Robot, ctx: BrainContext): boolean {
  const { prey } = ctx;
  if (!prey.alive()) return false;
  const front = robot.x + robot.facing * SNAPJAW.halfWidth;
  const carNose = prey.x - robot.facing * CAR_HALF_LENGTH;
  const gap = (carNose - front) * -robot.facing;
  const level = Math.abs(prey.y - robot.y) < SNAPJAW.height + 1;
  return gap < SNAPJAW.reach && level;
}

function grab(robot: Robot, ctx: BrainContext): void {
  robot.state = 'busy';
  robot.holding = true;
  robot.timer = 0;
  robot.wiggles = 0;
  robot.lastSteer = 0;
  robot.heldDamage = 0;
  robot.fromX = ctx.prey.x;
  ctx.events.push({ type: 'robotAttacked', id: robot.id, attack: 'grab', x: ctx.prey.x, y: ctx.prey.y, player: ctx.prey.id });
}

/** Shakes the car in its claws side to side, a little off the ground. */
export function shakeCar(robot: Robot, prey: Pick<Prey, 'hold'>): void {
  const shakeX = Math.sin(robot.timer * Math.PI * 2 * 3) * 0.25;
  prey.hold(robot.fromX + shakeX, robot.y + SNAPJAW.lift + 0.66);
}

function shake(robot: Robot, ctx: BrainContext): void {
  const { prey, dt } = ctx;
  robot.timer += dt;
  if (prey.steer !== 0 && prey.steer !== robot.lastSteer) {
    if (robot.lastSteer !== 0) robot.wiggles++;
    robot.lastSteer = prey.steer;
  }
  const free =
    !prey.alive() ||
    robot.wiggles >= SNAPJAW.wiggles ||
    robot.heldDamage >= SNAPJAW.releaseDamage ||
    robot.timer >= SNAPJAW.maxHoldSeconds;
  if (free) return letGo(robot, ctx);

  shakeCar(robot, prey);
  // Damage in small bites, twice a second.
  const before = Math.floor((robot.timer - dt) * 2);
  if (Math.floor(robot.timer * 2) > before) {
    prey.hurt({ amount: SNAPJAW.damagePerSecond / 2, from: { x: robot.x, y: robot.y + ROBOTS.snapjaw.centreHeight }, shieldBlocks: false });
  }
}

/** Opens its claws and rests before it grabs again. */
export function letGo(robot: Robot, ctx: Pick<BrainContext, 'prey' | 'events'>): void {
  robot.holding = false;
  robot.state = 'awake';
  robot.cooldown = SNAPJAW.cooldown;
  if (ctx.prey.alive()) ctx.prey.shove(robot.facing * 5, 3);
  ctx.events.push({ type: 'robotLetGo', id: robot.id });
}
