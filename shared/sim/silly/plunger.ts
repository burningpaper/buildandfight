/** Plunger Launcher: fast and straight. It sticks to anything, a shield too, and drags it over here (robots/tricks.ts). */
import { advance, along, hitOn, shotFrom, touched } from './flight.ts';
import type { SillyWeapon } from './types.ts';

export const PLUNGER = {
  speed: 24,
  /** The end of its rope. */
  lifeSeconds: 0.65,
  radius: 0.2,
  shells: 2.2,
};

export const plunger: SillyWeapon = {
  reload: 1.5,
  quick: 1.1,
  rangeM: 15,
  launch: (muzzle) => [shotFrom('plunger', muzzle, PLUNGER.speed)],
  fly(shot, ctx) {
    const move = advance(shot, ctx);
    const [first] = touched(move, ctx.targets, PLUNGER.radius);
    if (first) return { hits: [hitOn(first.target, PLUNGER.shells, shot, along(move, first.share))], ended: along(move, first.share) };
    if (move.wall <= 1) return { hits: [], ended: along(move, move.wall) };
    return { hits: [], ended: shot.age >= PLUNGER.lifeSeconds ? move.to : null };
  },
};
