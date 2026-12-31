/** Banana Boomerang: flies out through everything in line, turns round, and hits it all again on the way home. */
import { advance, along, hitOn, shotFrom, touched } from './flight.ts';
import type { SillyShot, SillyWeapon } from './types.ts';

export const BANANA = {
  speed: 18,
  /** It turns round after this long. */
  outSeconds: 0.75,
  lifeSeconds: 2.6,
  /** Each way: the first it reaches, and everybody behind them. */
  shells: 1.35,
  shellsBeyond: 0.6,
  radius: 0.45,
  /** Caught again this near home, metres. */
  caughtM: 1.3,
};

function turnRound(shot: SillyShot): void {
  shot.turned = true;
  shot.hit = [];
}

export const banana: SillyWeapon = {
  reload: 1.4,
  quick: 1,
  rangeM: 13,
  launch: (muzzle) => [shotFrom('banana', muzzle, BANANA.speed)],
  fly(shot, ctx) {
    const home = ctx.home ?? { x: shot.fromX, y: shot.fromY };
    if (shot.turned) {
      const way = Math.atan2(home.y - shot.y, home.x - shot.x);
      // Faster than anything drives, so it always catches up.
      Object.assign(shot, { vx: Math.cos(way) * BANANA.speed * 1.2, vy: Math.sin(way) * BANANA.speed * 1.2 });
    }
    const move = advance(shot, ctx);
    const struck = (shot.hit ??= []);
    const hits = touched(move, ctx.targets, BANANA.radius)
      .filter(({ target }) => !struck.includes(target.id))
      .map(({ target, share }, i) => hitOn(target, i + struck.length ? BANANA.shellsBeyond : BANANA.shells, shot, along(move, share)));
    struck.push(...hits.map(({ target }) => target.id));
    if (move.wall <= 1) {
      if (shot.turned) return { hits, ended: along(move, move.wall) };
      // Off a wall it comes straight back.
      Object.assign(shot, along(move, Math.max(0, move.wall - 0.2)));
      turnRound(shot);
    } else if (!shot.turned && shot.age >= BANANA.outSeconds) turnRound(shot);
    const caught = shot.turned && Math.hypot(home.x - shot.x, home.y - shot.y) < BANANA.caughtM;
    return { hits, ended: caught || shot.age >= BANANA.lifeSeconds ? { x: shot.x, y: shot.y } : null };
  },
};
