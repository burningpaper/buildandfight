/** Where each fitted part's art sits on the chassis. Physics, renderer and garage all use this. */
import { isHelicopter, type Build } from './build.ts';
import { HELICOPTER_BACK_MOUNT, MOUNTS, cabinRoofPoint, placePart, type FixedMount, type Rect } from './mounts.ts';
import type { MountId, PartId } from './parts.ts';
import { cabinMount } from './rules/build.ts';

export interface Placement {
  mount: MountId;
  part: PartId;
  rect: Rect;
}

/** The point a mount sits at, or null for the roof when there is no cabin. */
export function mountPoint(build: Build, mount: MountId): FixedMount | null {
  if (mount === 'back' && isHelicopter(build)) return HELICOPTER_BACK_MOUNT;
  if (mount !== 'cabinRoof') return MOUNTS.mounts[mount];
  const cabin = cabinMount(build);
  return cabin && cabin !== 'cabinRoof' ? cabinRoofPoint(cabin) : null;
}

export function partPlacements(build: Build): Placement[] {
  const placements: Placement[] = [];
  for (const [mount, part] of Object.entries(build.parts) as [MountId, PartId][]) {
    const point = mountPoint(build, mount);
    if (point) placements.push({ mount, part, rect: placePart(part, point) });
  }
  return placements;
}
