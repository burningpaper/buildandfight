/** Turning a solid thing by the clock, so that what stands on it is carried along: ships' decks, drawbridges. */
import { Vec2, type Body } from 'planck';
import type { GroundPoint } from '../../level/features.ts';

/** More than this in one step isn't turning: the clock has jumped, radians. */
const JUMP = 0.03;

/** Sets a body moving so that it gets there in one step. True if it was too far, and was put there instead. */
export function turnTo(body: Body, { at, angle }: { at: GroundPoint; angle: number }, dt: number): boolean {
  const to = new Vec2(at[0], at[1]);
  const turn = angle - body.getAngle();
  if (Math.abs(turn) > JUMP) {
    body.setTransform(to, angle);
    body.setLinearVelocity(new Vec2(0, 0));
    body.setAngularVelocity(0);
    return true;
  }
  body.setLinearVelocity(Vec2.sub(to, body.getPosition()).mul(1 / dt));
  body.setAngularVelocity(turn / dt);
  return false;
}
