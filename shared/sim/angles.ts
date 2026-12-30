/** Angles, in radians: which way round is shorter, and turning a body to one without a wobble. */
import type { Body } from 'planck';

/** The same direction, in −π..π. */
export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Turns a body towards an angle, as a damped spring would: it gets there without swinging past. */
export function levelOut(body: Body, target: number, gain: number): void {
  const accel = gain * (target - wrapAngle(body.getAngle())) - 2 * Math.sqrt(gain) * body.getAngularVelocity();
  body.applyTorque(body.getInertia() * accel, true);
}
