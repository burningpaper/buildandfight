/**
 * What makes a bouncy wheel (Giant's Playroom's prize) more than a wheel: it
 * throws the car back up after a fall, higher the further it fell.
 *
 * Letting the physics do it (a bouncy material) would kick each wheel on its
 * own and tip the car over. So the bounce is worked out here for the whole
 * car, and vehicle.ts moves every piece of it up together, as with a hop.
 *
 *   landing ──▶ squash for a moment ──▶ throw the car up
 *
 * Only the speed of the *fall* counts, never the speed along the road, so
 * driving into a ramp or a wall is no different from an ordinary wheel, and
 * bumps are too small to set it off.
 */
import type { Tuning } from '../tuning.ts';

interface Velocity {
  x: number;
  y: number;
}

/** A bounce on its way: how high, how long until it starts, and whether Hop was tapped meanwhile. */
interface Squash {
  height: number;
  timeLeft: number;
  hop: boolean;
}

/** One physics step, as the bounce sees it. */
export interface Footing {
  velocity: Velocity;
  /** Any wheel at all is on the ground. */
  touching: boolean;
  /** Which way the ground under a wheel faces: (0, 1) on the flat. Null in the air. */
  normal: Velocity | null;
  /** A bouncy wheel is on the ground. */
  ballTouching: boolean;
  hopHeld: boolean;
  hopPressed: boolean;
}

/** A bouncy wheel that comes down later than this after the car's other wheel does nothing, seconds. */
const LATE_BALL_SECONDS = 0.25;

export class Bounce {
  /** How the car was moving when it was last in the air. Null once that landing has been dealt with. */
  private falling: Velocity | null = null;
  private squash: Squash | null = null;
  /** The height of a bounce that has started while the wheels are still leaving the ground. */
  private leaving: number | null = null;
  private thrown = false;

  /** `share` is how much of the car rides on bouncy wheels: 1 for both, 0.5 for one. */
  constructor(
    private readonly share: number,
    private readonly tuning: Tuning,
  ) {}

  /** True from landing until the car is off the ground again. Hop belongs to the bounce for as long. */
  get busy(): boolean {
    return this.squash !== null || this.leaving !== null;
  }

  /** True from the throw until the car lands again. */
  get flying(): boolean {
    return this.thrown;
  }

  /** Call once per step. Returns the speed to throw the car up at, or null for nothing this step. */
  step(dt: number, footing: Footing): number | null {
    if (this.squash) return this.squeeze(this.squash, dt, footing);
    if (!footing.touching) {
      this.falling = { x: footing.velocity.x, y: footing.velocity.y };
      this.leaving = null;
      return null;
    }
    // A tap just too late still counts, but can't add a whole hop on top of the bounce.
    if (this.leaving !== null) return footing.hopPressed ? this.launchSpeed(this.leaving, true) : null;
    if (this.falling && footing.normal) this.land(this.falling, footing.normal);
    this.falling = null;
    this.thrown = false;
    return null;
  }

  private land(falling: Velocity, normal: Velocity): void {
    const height = this.heightAfter(landingSpeed(falling, normal));
    if (height >= this.tuning.bounceMinM) this.squash = { height, timeLeft: this.tuning.bounceSquashSeconds, hop: false };
  }

  private squeeze(squash: Squash, dt: number, { ballTouching, hopPressed, hopHeld }: Footing): number | null {
    squash.timeLeft -= dt;
    squash.hop ||= hopPressed;
    if (squash.timeLeft > 0) return null;
    if (!ballTouching) {
      if (squash.timeLeft < -LATE_BALL_SECONDS) this.squash = null;
      return null;
    }
    this.squash = null;
    this.leaving = squash.height;
    this.thrown = true;
    return this.launchSpeed(squash.height, squash.hop || hopHeld);
  }

  /** How high the car goes after landing at this speed, metres. */
  private heightAfter(speed: number): number {
    const { gravity, bounceFromSpeed, bounceKeeps, bounceMaxM } = this.tuning;
    const fallen = (speed * speed - bounceFromSpeed * bounceFromSpeed) / (2 * gravity);
    return Math.min(bounceMaxM, bounceKeeps * fallen) * this.share;
  }

  /** A hop adds its own height to the bounce's, up to a limit, and is never worse than a plain hop. */
  private launchSpeed(height: number, hop: boolean): number {
    const { gravity, hopSpeed, bounceHopMaxM } = this.tuning;
    const speedFor = (metres: number) => Math.sqrt(2 * gravity * metres);
    if (!hop) return speedFor(height);
    const hopHeight = (hopSpeed * hopSpeed) / (2 * gravity);
    return Math.max(hopSpeed, speedFor(Math.min(bounceHopMaxM, height + hopHeight)));
  }

  /** Forgets the fall: the car was put somewhere else. */
  reset(): void {
    this.falling = null;
    this.squash = null;
    this.leaving = null;
    this.thrown = false;
  }
}

/**
 * How hard the car came down. Along the ground's own slope, so landing on a
 * downhill is soft; but never more than it was falling, so driving fast into
 * an uphill isn't a landing.
 */
function landingSpeed({ x, y }: Velocity, normal: Velocity): number {
  return Math.max(0, Math.min(-y, -(x * normal.x + y * normal.y)));
}
