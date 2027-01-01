/**
 * The garage rules (spec §5 "Mounts"), as pure functions over a Build.
 * The garage screen, the server and the tests all go through these, so there
 * is exactly one answer to "can this part go there?".
 */
import { cloneBuild, emptyBuild, engineCount, isHelicopter, isWalker, type Body, type Build } from '../build.ts';
import { sanitisePaint } from '../paint.ts';
import {
  MOUNT_ACCEPTS,
  MOUNT_IDS,
  isGun,
  isMountId,
  isPartId,
  isRolling,
  type AxleMountId,
  type GunId,
  type MountId,
  type PartId,
  type PrizeId,
} from '../parts.ts';

export const AXLES: readonly AxleMountId[] = ['rearAxle', 'frontAxle'];
const CABIN_MOUNTS: readonly MountId[] = ['rearDeck', 'middle', 'bonnet'];

/** How many kinds of weapon a vehicle carries. As many of each as there's room for. */
export const MOST_WEAPON_KINDS = 2;

export class BuildRuleError extends Error {}

export function isAxle(mount: MountId): mount is AxleMountId {
  return mount === 'rearAxle' || mount === 'frontAxle';
}

/** Where the cabin is, if fitted. */
export function cabinMount(build: Build): MountId | null {
  return (MOUNT_IDS.find((m) => build.parts[m] === 'cabin') ?? null) as MountId | null;
}

/** The kinds of weapon on a vehicle, in the order of the mounts. A drill, a saw or a grabber isn't one. */
export function weaponKinds(build: Build): GunId[] {
  return [...new Set(MOUNT_IDS.map((mount) => build.parts[mount]).filter(isGun))];
}

/** A weapon of a third kind: it can only go where it takes the place of one of the two that are on. */
export function isThirdKind(part: PartId, build: Build): boolean {
  const kinds = weaponKinds(build);
  return isGun(part) && !kinds.includes(part) && kinds.length >= MOST_WEAPON_KINDS;
}

/** Every mount the part could go on right now, and nowhere else (spec §M2). */
export function mountsFor(part: PartId, build: Build): MountId[] {
  return MOUNT_IDS.filter((mount) => canFit(part, mount, build));
}

export function canFit(part: PartId, mount: MountId, build: Build): boolean {
  if (!hasPlaceFor(part, mount, build)) return false;
  // What counts is what's on afterwards: covering the cabin takes its roof weapon off too.
  return !isThirdKind(part, build) || weaponKinds(place(build, part, mount)).length <= MOST_WEAPON_KINDS;
}

/** Whether the part goes on that mount of this vehicle, whatever weapons are on it. */
function hasPlaceFor(part: PartId, mount: MountId, build: Build): boolean {
  if (!MOUNT_ACCEPTS[mount].includes(part)) return false;
  // A helicopter has skids where the axles would be, and a walking robot has legs: nothing fits there.
  if (isAxle(mount) && (isHelicopter(build) || isWalker(build))) return false;
  // Only a helicopter has a mast.
  if (mount === 'rotor') return isHelicopter(build);
  // Only a car has wheels to hang a hull between.
  if (mount === 'belly') return !isHelicopter(build) && !isWalker(build);
  if (mount === 'cabinRoof' && (cabinMount(build) === null || part === 'cabin')) return false;
  // A helicopter has a rotor of its own to hold it up.
  if (part === 'propeller' && isHelicopter(build)) return false;
  if (part === 'cabin') return CABIN_MOUNTS.includes(mount);
  if (part === 'spring') return isAxle(mount) && isRolling(build.parts[mount]);
  if (isRolling(part)) return isAxle(mount);
  return true;
}

/** What is on a mount in the slot this part would use. */
export function occupant(build: Build, part: PartId, mount: MountId): PartId | null {
  if (part === 'spring' && isAxle(mount)) return build.springs[mount] ? 'spring' : null;
  return build.parts[mount] ?? null;
}

/**
 * Fits a part, replacing whatever was in that slot.
 * - A vehicle has one cabin, so fitting it somewhere new moves it (roof part and all).
 * - Covering the cabin with another part removes the cabin and its roof.
 */
export function fit(build: Build, part: PartId, mount: MountId): Build {
  if (!canFit(part, mount, build)) throw new BuildRuleError(`${part} cannot go on ${mount}`);
  return place(build, part, mount);
}

/** The fitting itself. Whoever calls this has checked that the part may go there. */
function place(build: Build, part: PartId, mount: MountId): Build {
  const next = cloneBuild(build);
  if (part === 'spring' && isAxle(mount)) {
    next.springs[mount] = true;
    return next;
  }
  if (part === 'cabin') {
    const from = cabinMount(next);
    if (from && from !== mount) delete next.parts[from];
  } else if (next.parts[mount] === 'cabin') {
    delete next.parts.cabinRoof;
  }
  next.parts[mount] = part;
  return next;
}

/**
 * Takes a part off. Removing the cabin removes its roof part; removing a wheel
 * removes the spring on that axle. `slot: 'spring'` removes only the spring.
 */
export function remove(build: Build, mount: MountId, slot: 'part' | 'spring' = 'part'): Build {
  const next = cloneBuild(build);
  if (slot === 'spring') {
    if (isAxle(mount)) delete next.springs[mount];
    return next;
  }
  const part = next.parts[mount];
  delete next.parts[mount];
  if (part === 'cabin') delete next.parts.cabinRoof;
  if (isRolling(part) && isAxle(mount)) delete next.springs[mount];
  return next;
}

/** One garage tap: the same part there comes off, anything else is fitted or swapped. */
export function tapMount(build: Build, part: PartId, mount: MountId): Build {
  if (occupant(build, part, mount) === part) return remove(build, mount, part === 'spring' ? 'spring' : 'part');
  return fit(build, part, mount);
}

/**
 * Swaps the body. Everything that fits the new body stays put. Only a car has
 * axles, so wheels and springs come off for the others, and only a helicopter
 * has a mast, so a turbo rotor does. A helicopter has no use for a propeller.
 */
export function switchBody(build: Build, body: Body): Build {
  const next = cloneBuild(build);
  if (body !== 'helicopter') delete next.parts.rotor;
  if (body === 'car') {
    delete next.body;
    return next;
  }
  next.body = body;
  delete next.parts.belly;
  for (const axle of AXLES) delete next.parts[axle];
  if (body === 'helicopter') for (const mount of MOUNT_IDS) if (next.parts[mount] === 'propeller') delete next.parts[mount];
  next.springs = {};
  return next;
}

/** "Start again": every part comes off. The body and its paint stay. */
export function stripParts(build: Build): Build {
  return { ...cloneBuild(build), parts: {}, springs: {} };
}

export type LeaveCheck =
  | { ok: true }
  | { ok: false; missing: { part: PartId; mounts: MountId[] }[]; message: string };

/**
 * To leave the garage a car needs a cabin and two wheels (spec §5); paddle and
 * spiked wheels count as wheels. A helicopter has its own cockpit (it is
 * drawn into the design's body), so it only needs an engine to turn its
 * rotor; a cabin is optional and still adds a roof mount and toughness. A
 * walking robot is the same: a glass dome for a cockpit, and an engine to
 * work its legs.
 */
export function canLeaveGarage(build: Build): LeaveCheck {
  if (isHelicopter(build)) return needsEngine(build, 'Add an engine to turn the rotor');
  if (isWalker(build)) return needsEngine(build, 'Add an engine to work the legs');
  const missing: { part: PartId; mounts: MountId[] }[] = [];
  if (!cabinMount(build)) missing.push({ part: 'cabin', mounts: [...CABIN_MOUNTS] });
  const bareAxles = AXLES.filter((axle) => !isRolling(build.parts[axle]));
  if (bareAxles.length) missing.push({ part: 'wheel', mounts: [...bareAxles] });
  if (!missing.length) return { ok: true };
  const needsCabin = missing.some((m) => m.part === 'cabin');
  const wheelWord = bareAxles.length === 2 ? 'wheels' : 'a wheel';
  const message = needsCabin
    ? bareAxles.length
      ? `Add a cabin and ${wheelWord}`
      : 'Add a cabin'
    : `Add ${wheelWord}`;
  return { ok: false, missing, message };
}

const TOP_MOUNTS: readonly MountId[] = ['rearDeck', 'middle', 'bonnet', 'cabinRoof'];

function needsEngine(build: Build, message: string): LeaveCheck {
  if (engineCount(build) > 0) return { ok: true };
  const mounts = TOP_MOUNTS.filter((m) => canFit('engine', m, build));
  return { ok: false, missing: [{ part: 'engine', mounts }], message };
}

/** Every weapon of this kind comes off. */
export function takeOffKind(build: Build, kind: GunId): Build {
  return MOUNT_IDS.filter((mount) => build.parts[mount] === kind).reduce((next, mount) => remove(next, mount), build);
}

/** Saved before there was a rule: the kinds on the first mounts stay, and the rest come off. */
function dropExtraWeapons(build: Build): Build {
  return weaponKinds(build).slice(MOST_WEAPON_KINDS).reduce(takeOffKind, build);
}

/**
 * Makes a build safe to use from untrusted input (a saved file, a message):
 * keeps only known parts on mounts that accept them, and only parts the
 * player owns, the walking robot's body included, and only paint from the palette.
 * Applies the fitting rules, so the result is always legal: with three kinds of
 * weapon, only two stay on (the player still owns them all).
 */
export function sanitiseBuild(input: unknown, owned: ReadonlySet<PrizeId>): Build {
  let build = emptyBuild();
  if (!input || typeof input !== 'object') return build;
  const raw = input as { body?: unknown; parts?: unknown; springs?: unknown; paint?: unknown };
  const paint = sanitisePaint(raw.paint);
  if (paint) build.paint = paint;
  if (raw.body === 'helicopter') build = switchBody(build, 'helicopter');
  if (raw.body === 'walker' && owned.has('walker')) build = switchBody(build, 'walker');
  const parts = raw.parts && typeof raw.parts === 'object' ? (raw.parts as Record<string, unknown>) : {};
  // Cabin first so the roof can be fitted; then everything else; springs last.
  const entries = Object.entries(parts).filter(
    (entry): entry is [MountId, PartId] => isMountId(entry[0]) && isPartId(entry[1]) && owned.has(entry[1]),
  );
  entries.sort(([, a], [, b]) => Number(b === 'cabin') - Number(a === 'cabin'));
  for (const [mount, part] of entries) {
    if (part !== 'spring' && hasPlaceFor(part, mount, build)) build = place(build, part, mount);
  }
  build = dropExtraWeapons(build);
  const springs = raw.springs && typeof raw.springs === 'object' ? (raw.springs as Record<string, unknown>) : {};
  for (const axle of AXLES) {
    if (springs[axle] === true && owned.has('spring') && canFit('spring', axle, build)) build = fit(build, 'spring', axle);
  }
  return build;
}
