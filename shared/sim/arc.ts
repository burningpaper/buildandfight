/**
 * Throwing a vehicle up so that it comes down in a chosen place: off jelly
 * (twists/sugarRush.ts) and off spring blocks (twists/pixelPlanet.ts). It's
 * helped along in the air until it gets there, so light cars, heavy ones and
 * walkers all make the same jump.
 */
import type { GroundPoint } from '../level/features.ts';
import type { Vehicle } from './vehicle.ts';

export interface Arc {
  /** The ground where it lands. */
  to: GroundPoint;
  /** How far its middle was above the ground as it was thrown. */
  rides: number;
}

/** How high to throw, to come down `rise` metres higher and `distance` along without going faster than `mostAlong`. */
export function heightToGo(distance: number, rise: number, gravity: number, mostAlong: number): number {
  const seconds = Math.abs(distance) / mostAlong;
  // Up and down again in that time, and then the bit more that it lands higher up.
  return (gravity * seconds * seconds) / 8 + rise / 2;
}

/** Brings its speed along to what gets it to the landing as it comes down, by at most `helps` m/s². */
export function helpAlong(car: Vehicle, { to, rides }: Arc, gravity: number, helps: number, dt: number): void {
  const { x, y } = car.at();
  const { x: vx, y: vy } = car.chassis.getLinearVelocity();
  const drop = y - (to[1] + rides);
  const left = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * gravity * drop))) / gravity;
  if (left < 2 * dt) return;
  const missing = (to[0] - x) / left - vx;
  car.pushEverything(Math.max(-helps, Math.min(helps, missing / dt)), 0);
}
