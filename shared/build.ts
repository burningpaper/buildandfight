/**
 * What a vehicle is made of: its body, which part sits on each mount, plus a
 * spring slot on each axle. The fitting rules live in shared/rules/build.ts.
 *
 * The body is a car unless it says otherwise. It is left out for a car, so
 * every save made before helicopters existed is still a car, unchanged.
 */
import type { Paint } from './paint.ts';
import type { AxleMountId, MountId, PartId } from './parts.ts';

export const BODIES = ['car', 'helicopter', 'walker'] as const;
export type Body = (typeof BODIES)[number];

export interface Build {
  /** Absent means a car. */
  body?: Body;
  parts: Partial<Record<MountId, PartId>>;
  springs: Partial<Record<AxleMountId, boolean>>;
  /** Absent means unpainted: the player's own colour. */
  paint?: Paint;
}

export function bodyOf(build: Build): Body {
  return build.body ?? 'car';
}

/** A ghost engine is an engine too. */
export function engineCount(build: Build): number {
  return countPart(build, 'engine') + countPart(build, 'ghost');
}

export function isHelicopter(build: Build): boolean {
  return build.body === 'helicopter';
}

export function isWalker(build: Build): boolean {
  return build.body === 'walker';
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
  const copy: Build = { parts: { ...build.parts }, springs: { ...build.springs } };
  if (build.body && build.body !== 'car') copy.body = build.body;
  if (build.paint) copy.paint = { ...build.paint };
  return copy;
}
