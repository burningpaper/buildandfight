/** Where each fitted part's art sits on the chassis. Physics, renderer and garage all use this. */
import { bodyOf, isHelicopter, isWalker, type Build } from './build.ts';
import { BELLY_MOUNT, HELICOPTER_BACK_MOUNT, HELICOPTER_ROTOR_MOUNT, MOUNTS, WALKER_MOUNTS, cabinRoofPoint, placePart, type FixedMount, type Rect } from './mounts.ts';
import type { MountId, PartId } from './parts.ts';
import { cabinMount } from './rules/build.ts';

export interface Placement {
  mount: MountId;
  part: PartId;
  rect: Rect;
}

/** The point a mount sits at, or null when it isn't there: the roof without a cabin, the mast on a car. */
export function mountPoint(build: Build, mount: MountId): FixedMount | null {
  if (mount === 'rotor') return isHelicopter(build) ? HELICOPTER_ROTOR_MOUNT : null;
  if (mount === 'belly') return bodyOf(build) === 'car' ? BELLY_MOUNT : null;
  if (mount === 'cabinRoof') {
    const cabin = cabinMount(build);
    const under = cabin && cabin !== 'cabinRoof' ? mountPoint(build, cabin) : null;
    return under && cabinRoofPoint(under);
  }
  if (isWalker(build)) return mount === 'rearAxle' || mount === 'frontAxle' ? null : WALKER_MOUNTS[mount];
  if (mount === 'back' && isHelicopter(build)) return HELICOPTER_BACK_MOUNT;
  return MOUNTS.mounts[mount];
}

/**
 * Every bolted-on part and its box. A turbo rotor isn't here: it replaces the
 * helicopter's own blades, so it is drawn and weighed as part of the body.
 */
export function partPlacements(build: Build): Placement[] {
  const placements: Placement[] = [];
  for (const [mount, part] of Object.entries(build.parts) as [MountId, PartId][]) {
    if (mount === 'rotor') continue;
    const point = mountPoint(build, mount);
    if (point) placements.push({ mount, part, rect: placePart(part, point) });
  }
  return placements;
}
