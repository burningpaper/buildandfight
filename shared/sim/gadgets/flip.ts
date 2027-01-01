/**
 * The Gravity flipper (The Mothership's prize): press its button, and for two
 * seconds everything about your vehicle is light. On the level it floats up
 * off the ground a little way. Drive off a ramp with it on and you sail.
 * Then it rests, and its button fills up again.
 *
 * It takes weight away and never pulls you up, so you come down by yourself,
 * and it stops helping once you're well above where you began: that's lower
 * than every robot can leap or fly, and nowhere near the top of a fence. A
 * helicopter is held up by its rotor as it is, so being light makes it shoot
 * up instead, no higher than it may fly anywhere.
 */
import type { Gadget, GadgetContext, MakeGadget } from './gadget.ts';

export const FLIP = {
  /** How long it's light, seconds. */
  seconds: 2,
  /** From then until it works again. */
  rest: 7,
  /** What's left of its weight. */
  weight: 0.3,
  /** On the ground, it lifts off at this speed, m/s. */
  liftOff: 3.2,
  /** Further above where it began than this, it's as heavy as ever, metres. */
  highestM: 6,
  /** A helicopter going up gets this much more push, m/s², until it's this near as high as it may fly, metres. */
  flyerPush: 9,
  flyerEaseM: 2.2,
} as const;

class GravityFlipper implements Gadget {
  readonly id = 'flip';
  private left = 0;
  private resting = 0;
  private wasDown = false;
  /** How high it was when it went light, in its own heights. */
  private from = 0;

  before(ctx: GadgetContext): void {
    const { car, controls, dt } = ctx;
    const pressed = controls.flip === true && !this.wasDown;
    this.wasDown = controls.flip === true;
    if (this.left > 0) this.left = Math.max(0, this.left - dt);
    else this.resting = Math.max(0, this.resting - dt);
    if (pressed && this.left === 0 && this.resting === 0 && !(car.floating || car.held)) this.begin(ctx);
    if (this.left > 0 && !(car.floating || car.held)) this.lighten(ctx);
  }

  reset(): void {
    this.left = this.resting = 0;
  }

  /** How much of being light is left, and how rested it is: both 0 to 1. */
  shows(): number[] {
    return [this.left / FLIP.seconds, 1 - this.resting / FLIP.rest];
  }

  private begin({ car, tell }: GadgetContext): void {
    const { x, y } = car.at();
    this.left = FLIP.seconds;
    this.resting = FLIP.rest;
    this.from = y * car.down;
    if (!car.rotor && car.isGrounded()) car.throwUp(FLIP.liftOff);
    tell('light', x, y);
  }

  private lighten({ car, gravity }: GadgetContext): void {
    if (car.rotor) {
      const room = car.rotor.highestM() - car.rotor.heightAboveGround();
      if (car.rotor.isLifting() && room > FLIP.flyerEaseM) car.pushEverything(0, FLIP.flyerPush);
      return;
    }
    const risen = car.at().y * car.down - this.from;
    if (risen < FLIP.highestM) car.pushEverything(0, gravity * (1 - FLIP.weight));
  }
}

export const flip: MakeGadget | null = () => new GravityFlipper();
