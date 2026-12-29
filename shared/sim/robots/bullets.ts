/**
 * Bullets: the fast little shots robots fire in bursts (Milestone 9). One
 * system for every robot that shoots, so they all fly, hit and stop the
 * same way.
 *
 * A bullet flies straight (it's too quick for gravity to show), stops at the
 * ground, and hurts the car if it passes through the car's box. A shield
 * facing it stops it, as with scrap and bolts: the car's "front" is judged
 * from the way the bullet is travelling.
 */
import type { World } from 'planck';
import { groundBelow } from '../physicsWorld.ts';
import { CAR_HALF_LENGTH, type Prey } from './types.ts';

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  damage: number;
  from: string;
}

/** How long a bullet flies before it fizzles out. */
export const BULLET_LIFE_SECONDS = 1.2;
/** The car's box, as bullets see it: above and below its centre. */
const CAR_TOP = 0.9;
const CAR_BOTTOM = -0.6;

export interface Shot {
  from: { x: number; y: number };
  /** Where it's aimed. */
  at: { x: number; y: number };
  speed: number;
  damage: number;
  robotId: string;
}

/** A bullet heading from `shot.from` towards `shot.at`. */
export function makeBullet(shot: Shot): Bullet {
  const dx = shot.at.x - shot.from.x;
  const dy = shot.at.y - shot.from.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    x: shot.from.x,
    y: shot.from.y,
    vx: (dx / length) * shot.speed,
    vy: (dy / length) * shot.speed,
    age: 0,
    damage: shot.damage,
    from: shot.robotId,
  };
}

/**
 * Where to aim at the car so a bullet at `speed` meets it: where it will be
 * by the time the bullet gets there, roughly (one look ahead is plenty at
 * these distances).
 */
export function leadTarget(from: { x: number; y: number }, prey: Pick<Prey, 'x' | 'y' | 'vx'>, speed: number): { x: number; y: number } {
  const flight = Math.hypot(prey.x - from.x, prey.y - from.y) / speed;
  return { x: prey.x + prey.vx * flight, y: prey.y };
}

/** Whether a bullet is inside a car's box. */
function inBox(bullet: Bullet, prey: Prey): boolean {
  const above = bullet.y - prey.y;
  return prey.alive() && Math.abs(prey.x - bullet.x) < CAR_HALF_LENGTH && above < CAR_TOP && above > CAR_BOTTOM;
}

/** Moves every bullet one step: hits the car, stops at the ground, or fizzles out. */
export function moveBullets(bullets: Bullet[], dt: number, world: World, preys: readonly Prey[]): void {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bullet = bullets[i]!;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.age += dt;
    const hit = preys.find((p) => inBox(bullet, p));
    if (hit && !hit.remote) {
      // Where it came from, one second back along its path: what a shield faces.
      const from = { x: bullet.x - bullet.vx, y: bullet.y - bullet.vy };
      hit.hurt({ amount: bullet.damage, from, shieldBlocks: true });
    }
    // Ground anywhere between here and a little above: wide enough that a
    // fast bullet can't step right through it.
    const reach = 0.3 + Math.abs(bullet.vy * dt);
    const landed = groundBelow(world, bullet.x, bullet.y + reach, reach) !== null;
    if (hit || landed || bullet.age >= BULLET_LIFE_SECONDS) bullets.splice(i, 1);
  }
}
