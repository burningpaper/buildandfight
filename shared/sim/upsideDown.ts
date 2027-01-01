/**
 * Upside-down gravity (The Mothership). Drive onto a gravity pad and, for
 * your vehicle alone, down is up: you float across, turn over, and land on
 * your wheels on the ceiling. Another pad up there brings you back.
 *
 * Some pads come on and go off, by the clock every device shares: cross one
 * while it's lit to go over, or while it's dark to stay where you are.
 *
 * What it does to a vehicle is all in the vehicle (`turnOver`, down.ts). This
 * decides when. It only works inside a zone: past the end of one, or off the
 * edge of its ceiling, down goes back to being down a moment later, and you
 * float to the floor.
 */
import type { LevelGravityPad, LevelUpsideDown } from '../level/types.ts';
import type { TwistContext } from './twists/twist.ts';
import type { Vehicle } from './vehicle.ts';

export const UPSIDE_DOWN = {
  /** With no ceiling over it for this long, a vehicle comes back down, seconds. Long enough to jump a gap. */
  lostSeconds: 0.4,
  /** A ceiling further off than this doesn't count, metres. */
  reachM: 10,
  /** A vehicle's middle this close to a pad is on it, metres. A helicopter only has to fly through its light, which goes all the way across. */
  padHeight: 1.6,
  padHeightFlying: 10,
} as const;

export type GravityEvent = 'gravityUp' | 'gravityDown' | 'gravityLost';

export class UpsideDown {
  private lostFor = 0;
  /** It has landed and is clear of every pad since the last one worked, so it isn't sent straight back. */
  private ready = true;

  constructor(private readonly zones: readonly LevelUpsideDown[] = []) {}

  /** Call once per step, before world.step(). */
  before(ctx: TwistContext): void {
    const { car, dt, time, tell } = ctx;
    if (!ctx.me.alive()) return;
    const { x } = car.at();
    const zone = this.zones.find(({ from, to }) => x > from && x < to);
    if (car.down === -1 && this.lost(car, zone !== undefined, dt)) return this.turn(car, 1, 'gravityLost', tell);
    const pad = zone?.pads.find((one) => padLit(one, time) && isOn(one, car));
    if (!pad) this.ready ||= !car.floating && (car.rotor !== null || car.isGrounded());
    else if (this.ready) this.turn(car, pad.on === 'floor' ? -1 : 1, pad.on === 'floor' ? 'gravityUp' : 'gravityDown', tell, pad.id);
  }

  /** The vehicle is back at a flag, the right way up. */
  reset(): void {
    this.lostFor = 0;
    this.ready = true;
  }

  private lost(car: Vehicle, inZone: boolean, dt: number): boolean {
    this.lostFor = inZone && car.hasGroundWithin(UPSIDE_DOWN.reachM) ? 0 : this.lostFor + dt;
    return !inZone || this.lostFor >= UPSIDE_DOWN.lostSeconds;
  }

  private turn(car: Vehicle, way: 1 | -1, what: GravityEvent, tell: TwistContext['tell'], id?: string): void {
    const { x, y } = car.at();
    car.turnOver(way);
    this.lostFor = 0;
    this.ready = false;
    tell(what, x, y, id);
  }
}

/** How far through its beat a pad is: seconds since it came on. */
const beatTime = ({ lit, dark, start }: NonNullable<LevelGravityPad['beat']>, time: number): number => {
  const whole = lit + dark;
  return (((time + start) % whole) + whole) % whole;
};

/** Whether a pad works just now. */
export const padLit = ({ beat }: LevelGravityPad, time: number): boolean => !beat || beatTime(beat, time) < beat.lit;

/** How much of its light a pad has left, or how much of it has come back while it's dark: 1 to 0, and up to 1 again. */
export function padCharge({ beat }: LevelGravityPad, time: number): number {
  if (!beat) return 1;
  const t = beatTime(beat, time);
  return t < beat.lit ? 1 - t / beat.lit : (t - beat.lit) / beat.dark;
}

function isOn(pad: LevelGravityPad, car: Vehicle): boolean {
  const { x, y } = car.at();
  const down = pad.on === 'floor' ? 1 : -1;
  const height = (y - pad.y) * down;
  const highest = car.rotor ? UPSIDE_DOWN.padHeightFlying : UPSIDE_DOWN.padHeight;
  return car.down === down && !car.floating && Math.abs(x - pad.x) < pad.width / 2 && height > 0 && height < highest;
}
