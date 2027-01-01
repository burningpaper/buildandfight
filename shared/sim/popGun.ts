/**
 * The pop-gun (Stage 148). When every gun on a vehicle is empty it comes up
 * out of the top, firing corks that never run out, so nobody is ever stuck at
 * a fence. It's a cannon at half strength: enough to get on, and a good
 * reason to go and reload.
 */
import { Vec2 } from 'planck';
import { isHelicopter, isWalker, type Build } from '../build.ts';
import { isGun } from '../parts.ts';
import { HELICOPTER_ART } from '../mounts.ts';
import { partPlacements } from '../placements.ts';
import type { Down } from './down.ts';
import { FLYER_SCALE, artToLocal } from './vehicleBody.ts';
import type { Mount } from './turrets.ts';

/** What a cork does, next to a cannon's shell. */
export const CORK_POWER = 0.5;

/** How long its barrel is, metres, and how far it stands over what it comes out of, in chassis art units. */
const BARREL_M = 0.8;
const STANDS_ART = 26;
/** The middle of the hull's top on a vehicle with nothing there. */
const HULL_TOP_ART = { car: 172, walker: 77 };
/** On a helicopter it's always on the front of the hull, clear of the blades: here in flyer.svg. */
const ON_FLYER = { x: 352, y: 116 };

/** Where it comes up, in chassis art units: over the first gun, or the cabin, or the middle of the hull. */
export function popGunAt(build: Build): { x: number; y: number } {
  if (isHelicopter(build)) {
    const { body } = HELICOPTER_ART;
    return { x: body.x + ON_FLYER.x * FLYER_SCALE, y: body.y + ON_FLYER.y * FLYER_SCALE - STANDS_ART };
  }
  const placements = partPlacements(build);
  const under = placements.find((p) => isGun(p.part)) ?? placements.find((p) => p.part === 'cabin');
  if (under) return { x: under.rect.x + under.rect.w / 2, y: under.rect.y - STANDS_ART };
  return { x: 320, y: HULL_TOP_ART[isWalker(build) ? 'walker' : 'car'] - STANDS_ART };
}

export function popGunMount(build: Build, down?: Down): Mount {
  const { x, y } = popGunAt(build);
  return { pivot: new Vec2(artToLocal(x, y)), barrel: BARREL_M, ...(down && { down }) };
}
