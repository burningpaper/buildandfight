/**
 * Keeps a friend on the lift, wagon or mine cart they're riding.
 *
 * A friend is drawn as they were a moment ago, but everything that moves by
 * the shared clock is drawn as it is now. From far away that moment is half a
 * second, and a cart does 6 metres in it: they'd float along behind it. So
 * somebody on a ride is drawn on my ride, in the same spot. Getting on or
 * off, they glide across.
 */
import type { MoveState } from '../../../shared/protocol.ts';
import type { Movers } from '../../../shared/sim/movers.ts';
import { movePose } from '../../../shared/sim/poseBlend.ts';

/** Further than this and the ride isn't the same one: it has gone round to its start again, metres. */
const MOST_M = 12;
const GLIDE_PER_S = 8;

export class RideAlong {
  private ride: string | null = null;
  /** How far they were moved when last drawn. */
  private moved = { x: 0, y: 0 };
  /** How much of a glide across is still to go. */
  private slip = { x: 0, y: 0 };

  place(state: MoveState, movers: Pick<Movers, 'placeOf'>, dt: number): MoveState {
    const at = state.ride ? movers.placeOf(state.ride) : null;
    const onIt = at !== null && Math.hypot(at.x - state.x, at.y - state.y) < MOST_M;
    const [x, y] = onIt ? [at.x - state.x, at.y - state.y] : [0, 0];
    const ride = onIt ? state.ride!.id : null;
    if (ride !== this.ride) this.slip = { x: this.moved.x - x, y: this.moved.y - y };
    this.ride = ride;
    const left = Math.exp(-dt * GLIDE_PER_S);
    this.slip = { x: this.slip.x * left, y: this.slip.y * left };
    this.moved = { x: x + this.slip.x, y: y + this.slip.y };
    return movePose(state, this.moved.x, this.moved.y);
  }

  reset(): void {
    this.ride = null;
    this.moved = this.slip = { x: 0, y: 0 };
  }
}
