/** Boom Box: a ring of music that spreads out from the vehicle. Everybody it reaches has to dance. Walls keep it out; shields don't. */
import { firstWall } from '../physicsWorld.ts';
import { shotFrom } from './flight.ts';
import type { SillyWeapon } from './types.ts';

export const BOOMBOX = {
  /** How far the ring gets, and how long it takes, metres and seconds. */
  reachM: 6.8,
  seconds: 0.5,
  shells: 2.5,
};

/** How far a ring this old has spread. */
export const ringRadius = (age: number) => BOOMBOX.reachM * Math.min(1, age / BOOMBOX.seconds);

export const boombox: SillyWeapon = {
  reload: 1.8,
  quick: 1.1,
  rangeM: BOOMBOX.reachM,
  launch: (muzzle) => [shotFrom('boombox', muzzle, 0)],
  fly(shot, { targets, world, dt, home }) {
    shot.age += dt;
    // The music goes where the box goes.
    if (home) Object.assign(shot, home);
    const at = { x: shot.x, y: shot.y };
    const struck = (shot.hit ??= []);
    const hits = targets
      .filter((t) => !struck.includes(t.id) && Math.hypot(t.x - at.x, t.y - at.y) - t.radius <= ringRadius(shot.age) && firstWall(world, at, t) >= 1)
      .map((target) => ({ target, shells: BOOMBOX.shells * (shot.power ?? 1), x: target.x, y: target.y, vx: 0, vy: -1 }));
    struck.push(...hits.map(({ target }) => target.id));
    return { hits, ended: shot.age >= BOOMBOX.seconds ? at : null };
  },
};
