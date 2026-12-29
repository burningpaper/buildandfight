/**
 * The magnet's other trick (Train Yard): wagons are iron, so it grips them.
 * Riding one, you don't bounce, you don't slide, and what would knock you
 * along the train only nudges you.
 */
import { Vec2 } from 'planck';
import type { Movers } from './movers.ts';
import type { Vehicle } from './vehicle.ts';

export const TRAIN_GRIP = {
  /** It holds on from this close: the car's middle above the wagon's top, metres. */
  within: 1.5,
  /** Extra weight on the wheels, m/s². */
  down: 5,
  /** With nobody steering, how quickly the car settles to the wagon's own speed, per second. */
  settles: 6,
  /** How much of a shove is left. */
  shoveShare: 0.35,
} as const;

/** Holds the car to the platform it's riding. False when there's nothing to grip, or it's flying off. */
export function gripTrain(car: Vehicle, movers: Movers, steering: boolean, dt: number): boolean {
  if (!car.hasMagnet) return false;
  const { x, y, lifting } = car.pose();
  const mover = lifting ? null : movers.under(x, y);
  const above = mover ? movers.heightOver(mover, x, y) : Infinity;
  if (!mover || above > TRAIN_GRIP.within) return false;
  const settle = steering ? 0 : 1 - Math.exp(-TRAIN_GRIP.settles * dt);
  for (const body of car.bodies()) {
    const { x: vx, y: vy } = body.getLinearVelocity();
    body.setLinearVelocity(new Vec2(vx + (mover.vx - vx) * settle, vy - TRAIN_GRIP.down * dt));
  }
  return true;
}
