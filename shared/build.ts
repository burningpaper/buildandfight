/**
 * What a vehicle is made of: which part sits on each mount, plus a spring
 * slot on each axle. The fitting rules live in shared/rules/build.ts.
 */
import type { AxleMountId, MountId, PartId } from './parts.ts';

export interface Build {
  parts: Partial<Record<MountId, PartId>>;
  springs: Partial<Record<AxleMountId, boolean>>;
}

export function emptyBuild(): Build {
  return { parts: {}, springs: {} };
}

/** The car Milestone 1 drives, matching the explore reference picture. */
export function demoBuild(): Build {
  return {
    parts: {
      middle: 'cabin',
      cabinRoof: 'cannon',
      rearDeck: 'engine',
      back: 'booster',
      nose: 'armour',
      rearAxle: 'wheel',
      frontAxle: 'wheel',
    },
    springs: {},
  };
}

export function countPart(build: Build, part: PartId): number {
  let count = Object.values(build.parts).filter((p) => p === part).length;
  if (part === 'spring') count += Object.values(build.springs).filter(Boolean).length;
  return count;
}

export function cloneBuild(build: Build): Build {
  return { parts: { ...build.parts }, springs: { ...build.springs } };
}
