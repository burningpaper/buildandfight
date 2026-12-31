/** Slime Squirter: a stream of goo from the nose. Whoever it covers does everything slowly for a while. */
import { straightAt } from '../turrets.ts';
import { advance, along, hitOn, lobAngle, shotFrom, touched } from './flight.ts';
import { nearest } from './near.ts';
import type { SillyWeapon } from './types.ts';

export const SLIME = {
  blobs: 4,
  speed: 17,
  slowerEach: 1.3,
  gravity: 9,
  lifeSeconds: 1.1,
  bendsM: 3.5,
  radius: 0.22,
  /** Each blob. */
  shells: 0.52,
};

export const slime: SillyWeapon = {
  reload: 1.3,
  slowerEach: 0.6,
  quick: 1.1,
  rangeM: 12,
  frontOnly: true,
  angleTo: (from, target, gravityShare) => lobAngle(from, target, SLIME.speed - SLIME.slowerEach, SLIME.gravity * gravityShare),
  launch(muzzle, targets) {
    // The hose bends further than the nozzle turns, for somebody right overhead or right on top of us.
    const close = nearest(muzzle, targets, SLIME.bendsM);
    const angle = close ? straightAt(muzzle, close) : muzzle.angle;
    return Array.from({ length: SLIME.blobs }, (_, n) => shotFrom('slime', { ...muzzle, angle }, SLIME.speed - n * SLIME.slowerEach, { n }));
  },
  fly(shot, ctx) {
    const move = advance(shot, ctx, SLIME.gravity);
    const [first] = touched(move, ctx.targets, SLIME.radius);
    if (first) return { hits: [hitOn(first.target, SLIME.shells, shot, along(move, first.share))], ended: along(move, first.share) };
    if (move.wall <= 1) return { hits: [], ended: along(move, move.wall) };
    return { hits: [], ended: shot.age >= SLIME.lifeSeconds ? move.to : null };
  },
};
