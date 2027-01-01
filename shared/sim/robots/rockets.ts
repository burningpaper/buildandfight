/**
 * Homing rockets (Milestone 9): Blockhead's salvo. Each one launches
 * upwards, then curves after the car for about four seconds and bursts.
 *
 * They're quicker than a car at full speed, so plain driving doesn't shake
 * them off. Three things do:
 * - boosting away: a boost is quicker still, and a rocket burns out after 4 s;
 * - a hop at the last moment: a rocket can only turn so tightly;
 * - shooting it down: a rocket is a target, and the cannon puts rockets
 *   coming at you before anything else.
 *
 * After a helicopter they turn more tightly (ANTI_AIR), as it can't hop.
 *
 * A rocket bursts when it reaches the car, hits the ground, or burns out.
 * The blast hurts a car close by. It's a blast, not a bolt, so a shield
 * doesn't stop it.
 */
import type { World } from 'planck';
import { wrapAngle } from '../angles.ts';
import { groundBelow } from '../physicsWorld.ts';
import { shotHits } from './boxes.ts';
import { ANTI_AIR } from './kinds.ts';
import { CAR_HALF_LENGTH, type Prey, type RobotEvent } from './types.ts';

export interface Rocket {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  from: string;
  /** The player it was fired at. */
  target: string;
}

export const ROCKET = {
  /** Quicker than a car at full speed on the flat (14.2 m/s), slower than a boost (about 24). */
  speed: 17,
  /** Radians a second: tight enough to follow a car, loose enough to dodge with a hop. */
  turnRate: 3.2,
  /** Flies straight off the launcher for this long before it starts to home. */
  launchSeconds: 0.35,
  lifeSeconds: 4,
  /** Its hit circle, for shells. */
  radius: 0.35,
  /** A car centre this close to a burst is caught in it. */
  blast: 1.6,
  damage: 26,
};

export function launchRocket(id: string, from: { x: number; y: number }, angle: number, robotId: string, target: string): Rocket {
  return { id, x: from.x, y: from.y, vx: Math.cos(angle) * ROCKET.speed, vy: Math.sin(angle) * ROCKET.speed, age: 0, from: robotId, target };
}

/**
 * Turns a rocket towards `target`, by no more than `turnRate` allows in
 * `dt`. Its speed never changes. Pure, for the tests.
 */
export function steerRocket(rocket: Rocket, target: { x: number; y: number }, dt: number, turnRate = ROCKET.turnRate): void {
  const heading = Math.atan2(rocket.vy, rocket.vx);
  const wanted = Math.atan2(target.y - rocket.y, target.x - rocket.x);
  const off = wrapAngle(wanted - heading);
  const turn = Math.max(-turnRate * dt, Math.min(turnRate * dt, off));
  const angle = heading + turn;
  rocket.vx = Math.cos(angle) * ROCKET.speed;
  rocket.vy = Math.sin(angle) * ROCKET.speed;
}

/** Whether the car's box is touching a rocket. */
function touchesCar(rocket: Rocket, prey: Prey): boolean {
  return prey.alive() && Math.abs(prey.x - rocket.x) < CAR_HALF_LENGTH && shotHits(prey, rocket.y - prey.y);
}

/** Who a rocket chases: whoever it was fired at, or if they're wrecked, the nearest player left. */
function chased(rocket: Rocket, preys: readonly Prey[]): Prey | null {
  const alive = preys.filter((p) => p.alive());
  const away = (p: Prey) => Math.hypot(p.x - rocket.x, p.y - rocket.y);
  return alive.find((p) => p.id === rocket.target) ?? alive.sort((a, b) => away(a) - away(b))[0] ?? null;
}

/** Moves every rocket one step, bursting the ones that reach something. */
export function moveRockets(rockets: Rocket[], dt: number, world: World, preys: readonly Prey[], events: RobotEvent[]): void {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const rocket = rockets[i]!;
    rocket.age += dt;
    const prey = chased(rocket, preys);
    if (rocket.age > ROCKET.launchSeconds && prey) steerRocket(rocket, prey, dt, prey.flying ? ANTI_AIR.rocketTurnRate : ROCKET.turnRate);
    rocket.x += rocket.vx * dt;
    rocket.y += rocket.vy * dt;
    const reach = 0.2 + Math.abs(rocket.vy * dt);
    const landed = groundBelow(world, rocket.x, rocket.y + reach, reach) !== null;
    const touched = preys.filter((p) => touchesCar(rocket, p));
    if (touched.length === 0 && !landed && rocket.age < ROCKET.lifeSeconds) continue;
    rockets.splice(i, 1);
    burst(rocket, preys, touched, events);
  }
}

/** A direct hit always hurts; a burst nearby hurts a car caught in the blast. */
function burst(rocket: Rocket, preys: readonly Prey[], touched: readonly Prey[], events: RobotEvent[]): void {
  events.push({ type: 'rocketExploded', id: rocket.id, x: rocket.x, y: rocket.y, shotDown: false });
  for (const prey of preys) {
    const caught = touched.includes(prey) || Math.hypot(prey.x - rocket.x, prey.y - rocket.y) <= ROCKET.blast;
    if (prey.alive() && caught && !prey.remote) prey.hurt({ amount: ROCKET.damage, from: { x: rocket.x, y: rocket.y }, shieldBlocks: false });
  }
}
