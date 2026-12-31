/**
 * Quack Mines: rubber ducks, dropped off the back. A duck lands, waddles off
 * after the nearest robot, and goes bang when it gets there. It hops up at
 * anything flying.
 */
import { groundBelow } from '../physicsWorld.ts';
import type { Target } from '../turrets.ts';
import { advance, along, blast, shotFrom } from './flight.ts';
import { nearest } from './near.ts';
import type { FlightContext, SillyShot, SillyWeapon } from './types.ts';

export const DUCK = {
  gravity: 18,
  waddleSpeed: 5.5,
  /** It goes for robots this close, metres. */
  noticesM: 12,
  /** It won't go off sooner than this after it's dropped, and goes off anyway in the end, seconds. */
  armSeconds: 0.35,
  lifeSeconds: 4.5,
  /** Near enough to go off: its edge to the robot's. */
  touchM: 0.7,
  blastM: 1.7,
  /** Whoever set it off, and anybody else near. */
  shells: 2.1,
  shellsNear: 0.9,
  /** Something this much higher needs a hop, and this is the most it can manage, m/s. */
  hopFromM: 1.2,
  hopSpeed: 18,
  /** How high its middle is off the ground. */
  sits: 0.25,
  stepUp: 0.7,
};

export const quack: SillyWeapon = {
  reload: 1.7,
  slowerEach: 1,
  quick: 1,
  rangeM: 25,
  launch: (muzzle, _targets, velocity) => [{ ...shotFrom('quack', muzzle, 0), vx: velocity.x * 0.4 - 2.5, vy: 1.5 }],
  fly(shot, ctx) {
    const prey = nearest(shot, ctx.targets, DUCK.noticesM);
    const touching = prey !== null && Math.hypot(prey.x - shot.x, prey.y - shot.y) - prey.radius <= DUCK.touchM;
    if ((touching && shot.age >= DUCK.armSeconds) || shot.age >= DUCK.lifeSeconds) return bang(shot, ctx, touching ? prey : null);
    if (shot.turned) waddle(shot, prey, ctx);
    else fall(shot, ctx);
    return { hits: [], ended: null };
  },
};

function bang(shot: SillyShot, ctx: FlightContext, by: Target | null) {
  // From a little above where it sits, so a bump in the ground isn't in the way.
  const at = { x: shot.x, y: shot.y + 0.3 };
  const near = blast(at, DUCK.blastM, DUCK.shellsNear, shot, ctx);
  return { hits: near.map((hit) => (hit.target.id === by?.id ? { ...hit, shells: DUCK.shells * (shot.power ?? 1) } : hit)), ended: at };
}

function fall(shot: SillyShot, ctx: FlightContext): void {
  const move = advance(shot, ctx, DUCK.gravity);
  if (move.wall > 1) return;
  Object.assign(shot, along(move, Math.max(0, move.wall - 0.1)));
  const ground = groundBelow(ctx.world, shot.x, shot.y + 0.3, 0.8);
  // Bumped its head or a wall: it drops from there.
  if (ground === null || shot.vy > 0) Object.assign(shot, { vx: 0, vy: Math.min(0, shot.vy) });
  else Object.assign(shot, { y: ground + DUCK.sits, vx: 0, vy: 0, turned: true });
}

function waddle(shot: SillyShot, prey: Target | null, { world, dt, gravityShare }: FlightContext): void {
  shot.age += dt;
  if (!prey) {
    shot.vx = 0;
    return;
  }
  const dx = prey.x - shot.x;
  const up = prey.y - shot.y;
  if (Math.abs(dx) < 1.5 && up - prey.radius > DUCK.hopFromM) {
    const speed = Math.min(DUCK.hopSpeed, Math.sqrt(2 * DUCK.gravity * gravityShare * (up + 0.5)));
    Object.assign(shot, { vx: dx * 1.5, vy: speed, turned: false });
    return;
  }
  const step = Math.sign(dx) * Math.min(Math.abs(dx), DUCK.waddleSpeed * dt);
  shot.vx = step / dt;
  const ground = groundBelow(world, shot.x + step, shot.y + DUCK.stepUp, DUCK.stepUp + 1);
  if (ground === null) {
    // Off the edge of something: down it goes, if that wasn't a wall.
    shot.vx = 0;
    if (groundBelow(world, shot.x, shot.y + DUCK.stepUp, DUCK.stepUp + 1) === null) shot.turned = false;
    return;
  }
  shot.x += step;
  shot.y = ground + DUCK.sits;
}
