/**
 * Typed access to art/mounts.json: where each mount sits on the chassis, how
 * big each part's art is, and how a part lines up with its mount.
 * All numbers are chassis art units; 160 units = 1 metre.
 */
import mountsJson from '../art/mounts.json';
import type { MountId, PartId } from './parts.ts';

export type MountKind = 'top' | 'nose' | 'rear' | 'axle';

export interface FixedMount {
  x: number;
  y: number;
  kind: MountKind;
}

export interface MountsData {
  unitsPerMetre: number;
  chassis: { w: number; h: number };
  /** The car's mounts, from the design. The helicopter's own are below. */
  mounts: Record<Exclude<MountId, 'cabinRoof' | 'rotor' | 'belly'>, FixedMount> & {
    cabinRoof: { kind: 'top'; parent: 'cabin'; offsetX: number; offsetY: number };
  };
  parts: Record<string, { w: number; h: number; anchorX?: number }>;
  drawOrder: string[];
}

export const MOUNTS = mountsJson as MountsData;
export const UNITS_PER_METRE = MOUNTS.unitsPerMetre;

/** How far down the chassis art its middle is: the point every vehicle turns about and is placed by. */
export const ORIGIN_ART_Y = 220;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function partSize(part: PartId): { w: number; h: number; anchorX?: number } {
  const size = MOUNTS.parts[part];
  if (!size) throw new Error(`mounts.json has no size for ${part}`);
  return size;
}

/**
 * The helicopter's pictures, in chassis art units. The design's flyer body
 * (flyer.svg, 460×250) is drawn 1.3× bigger so the car's mounts land in the
 * same places on it: the deck and middle on its back, the bonnet over the
 * cockpit, the nose at the front, the booster at the tail. The rotor
 * (propeller.svg at 1.8×) sits on a mast high enough to clear a cannon on a
 * cabin roof.
 */
export const HELICOPTER_ART = {
  body: { x: 54, y: 45, w: 598, h: 325 },
  mast: { x: 305, y: 82, w: 14, h: 104 },
  rotor: { x: 78, y: -62, w: 468, h: 151 },
} as const;

/**
 * The helicopter's booster spot. The car's sits behind its boot, but the
 * helicopter's tail sweeps up there, so a booster would float in the air;
 * this one tucks it under the tail boom, its back end behind the body.
 */
export const HELICOPTER_BACK_MOUNT: FixedMount = { x: 215, y: 240, kind: 'rear' };

/** Under the car, between its wheels, where a boat hull goes. The middle of the part sits here. */
export const BELLY_MOUNT: FixedMount = { x: 316, y: 276, kind: 'axle' };

/**
 * The top of the mast, where a turbo rotor goes. It takes the place of the
 * ordinary blades (`HELICOPTER_ART.rotor`) rather than sitting on top of them.
 */
export const HELICOPTER_ROTOR_MOUNT: FixedMount = { x: 312, y: -20, kind: 'top' };

/**
 * The walking robot's pictures, in chassis art units: walker.svg from the
 * design, cut into the pieces that move. Its legs are shorter than the design
 * draws them, so its middle rides exactly as high as a car's: everything that
 * reaches, aims at or lands on a car then treats it the same.
 */
export const WALKER_ART = {
  hull: { x: 132, y: 77, w: 360, h: 158 },
  /** The glass dome on top. A part on the middle mount goes in its place. */
  dome: { x: 238, y: 10, w: 154, h: 72 },
  /** Where each leg joins the hull. */
  hips: { back: { x: 194, y: 202 }, front: { x: 430, y: 202 } },
  /** Units of the leg pictures to chassis units. */
  legScale: 1.9,
  /** Hip to knee, knee to ankle, and ankle to the sole, in chassis units. */
  thigh: 108,
  shin: 114,
  ankleHeight: 27,
  /** The ground it stands on. */
  groundY: 360,
  /** How far the middle of each foot is from the middle of the robot, standing still. */
  stance: 128,
} as const;

/** The walking robot's own mounts: along the top of its hull, on its front, and on its back. */
export const WALKER_MOUNTS: Record<TopMount | 'nose' | 'back', FixedMount> = {
  rearDeck: { x: 172, y: 100, kind: 'top' },
  middle: { x: 312, y: 84, kind: 'top' },
  bonnet: { x: 452, y: 100, kind: 'top' },
  nose: { x: 474, y: 185, kind: 'nose' },
  back: { x: 150, y: 180, kind: 'rear' },
};

type TopMount = 'rearDeck' | 'middle' | 'bonnet';

/** The cabin's art rectangle when it sits on this mount. */
export function cabinRect(mount: FixedMount): Rect {
  return placePart('cabin', mount);
}

/** The cabin roof mount point, which moves with the cabin. */
export function cabinRoofPoint(cabinMount: FixedMount): FixedMount {
  const cabin = cabinRect(cabinMount);
  const roof = MOUNTS.mounts.cabinRoof;
  return { x: cabin.x + roof.offsetX, y: cabin.y + roof.offsetY, kind: 'top' };
}

/** Where a part's art goes, given its mount point (rules from the design). */
export function placePart(part: PartId, mount: FixedMount): Rect {
  const { w, h, anchorX } = partSize(part);
  switch (mount.kind) {
    case 'top':
      return { x: mount.x - (anchorX ?? w / 2), y: mount.y - h, w, h };
    case 'nose':
      return { x: mount.x, y: mount.y - h / 2, w, h };
    case 'rear':
      return { x: mount.x - w, y: mount.y - h / 2, w, h };
    case 'axle':
      return { x: mount.x - w / 2, y: mount.y - h / 2, w, h };
  }
}
