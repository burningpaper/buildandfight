/** Pie Thrower: a custard pie, lobbed. It splats over whatever it lands on, and over the top of a shield too. */
import { advance, along, blast, hitOn, lobAngle, shotFrom, touched } from './flight.ts';
import type { SillyWeapon } from './types.ts';

export const PIE = { speed: 17, gravity: 14, lifeSeconds: 3, radius: 0.3, shells: 2, splatM: 1.1, splatShells: 0.5 };

/** Cream comes down from above, wherever the pie came from: no shield is up there. */
const FROM_ABOVE = { vx: 0, vy: -1 };

export const pie: SillyWeapon = {
  reload: 1.5,
  quick: 1.1,
  rangeM: 17,
  angleTo: (from, target, gravityShare) => lobAngle(from, target, PIE.speed, PIE.gravity * gravityShare),
  launch: (muzzle) => [shotFrom('pie', muzzle, PIE.speed)],
  fly(shot, ctx) {
    const move = advance(shot, ctx, PIE.gravity);
    const [first] = touched(move, ctx.targets, PIE.radius);
    if (!first && move.wall > 1) return { hits: [], ended: shot.age >= PIE.lifeSeconds ? move.to : null };
    // A little short of the wall, so the ground isn't in the way of its own splat.
    const at = along(move, first ? first.share : Math.max(0, move.wall - 0.2));
    const splat = blast(at, PIE.splatM, PIE.splatShells, shot, ctx, first?.target);
    const hits = first ? [hitOn(first.target, PIE.shells, shot, at), ...splat] : splat;
    return { hits: hits.map((hit) => ({ ...hit, ...FROM_ABOVE })), ended: at };
  },
};
