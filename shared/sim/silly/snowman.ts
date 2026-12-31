/** Snowman Maker: a flurry of snowballs. Whoever they hit is a snowman until it melts. */
import { advance, along, hitOn, lobAngle, shotFrom, touched } from './flight.ts';
import type { SillyWeapon } from './types.ts';

export const SNOW = {
  balls: 3,
  speed: 18,
  /** Each ball a little slower than the one before, so they come in a line. */
  slowerEach: 1.6,
  gravity: 5,
  lifeSeconds: 1.1,
  radius: 0.2,
  /** Each ball. */
  shells: 0.85,
};

export const snowman: SillyWeapon = {
  reload: 1.6,
  quick: 1.1,
  rangeM: 17,
  angleTo: (from, target, gravityShare) => lobAngle(from, target, SNOW.speed - SNOW.slowerEach, SNOW.gravity * gravityShare),
  launch: (muzzle) => Array.from({ length: SNOW.balls }, (_, n) => shotFrom('snowman', muzzle, SNOW.speed - n * SNOW.slowerEach, { n })),
  fly(shot, ctx) {
    const move = advance(shot, ctx, SNOW.gravity);
    const [first] = touched(move, ctx.targets, SNOW.radius);
    if (first) return { hits: [hitOn(first.target, SNOW.shells, shot, along(move, first.share))], ended: along(move, first.share) };
    if (move.wall <= 1) return { hits: [], ended: along(move, move.wall) };
    return { hits: [], ended: shot.age >= SNOW.lifeSeconds ? move.to : null };
  },
};
