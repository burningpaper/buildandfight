/**
 * Big Punch: a boxing glove on a spring, on the nose. It reaches a few metres,
 * bends to whoever is nearest, overhead too, and knocks them flying.
 */
import { straightAt } from '../turrets.ts';
import { advance, along, hitOn, shotFrom, touched } from './flight.ts';
import { nearest } from './near.ts';
import type { SillyWeapon } from './types.ts';

export const PUNCH = {
  speed: 24,
  /** How far the spring stretches, metres. */
  reachM: 4.6,
  radius: 0.5,
  shells: 3.2,
};

export const punch: SillyWeapon = {
  reload: 1.4,
  slowerEach: 0.6,
  quick: 1.1,
  rangeM: 6.5,
  frontOnly: true,
  launch(muzzle, targets, velocity) {
    const target = nearest(muzzle, targets, PUNCH.reachM + 1);
    const shot = shotFrom('punch', target ? { ...muzzle, angle: straightAt(muzzle, target) } : muzzle, PUNCH.speed, { target: target?.id ?? null });
    // It's still fixed to the car.
    return [{ ...shot, vx: shot.vx + velocity.x, vy: shot.vy + velocity.y }];
  },
  fly(shot, ctx) {
    const move = advance(shot, ctx);
    const struck = (shot.hit ??= []);
    const hits = touched(move, ctx.targets, PUNCH.radius)
      .filter(({ target }) => !struck.includes(target.id))
      .map(({ target, share }) => hitOn(target, PUNCH.shells, shot, along(move, share)));
    struck.push(...hits.map(({ target }) => target.id));
    const done = move.wall <= 1 || shot.age * PUNCH.speed >= PUNCH.reachM;
    return { hits, ended: done ? along(move, Math.min(1, move.wall)) : null };
  },
};
