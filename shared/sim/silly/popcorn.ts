/** Popcorn Popper: a wide spray of hot popcorn. Close up it all lands; further off, most of it misses. */
import { advance, along, hitOn, shotFrom, touched } from './flight.ts';
import type { SillyWeapon } from './types.ts';

export const POPCORN = {
  kernels: 7,
  /** From the top of the spray to the bottom, radians. */
  spread: 0.6,
  speed: 17,
  gravity: 6,
  lifeSeconds: 0.7,
  radius: 0.15,
  /** Each kernel. */
  shells: 0.42,
};

export const popcorn: SillyWeapon = {
  reload: 1.1,
  quick: 1.1,
  rangeM: 10,
  launch: (muzzle) =>
    Array.from({ length: POPCORN.kernels }, (_, n) => {
      const across = n / (POPCORN.kernels - 1) - 0.5;
      return shotFrom('popcorn', { ...muzzle, angle: muzzle.angle + across * POPCORN.spread }, POPCORN.speed * (n % 2 ? 0.88 : 1), { n });
    }),
  fly(shot, ctx) {
    const move = advance(shot, ctx, POPCORN.gravity);
    const [first] = touched(move, ctx.targets, POPCORN.radius);
    if (first) return { hits: [hitOn(first.target, POPCORN.shells, shot, along(move, first.share))], ended: along(move, first.share) };
    if (move.wall <= 1) return { hits: [], ended: along(move, move.wall) };
    return { hits: [], ended: shot.age >= POPCORN.lifeSeconds ? move.to : null };
  },
};
