/** A player's saved profile: the real copy lives on the server (spec §9 "Saving"). */
import { demoBuild, type Build } from './build.ts';
import { DEFAULT_PLAYER_NAMES, PLAYER_COLOURS } from './names.ts';
import { sanitiseBuild } from './rules/build.ts';
import { emptyCollection, ownedParts, sanitiseCollection, type Collection } from './rules/collection.ts';

export const PROFILE_IDS = ['p1', 'p2', 'p3'] as const;
export type ProfileId = (typeof PROFILE_IDS)[number];

export const MAX_NAME_LENGTH = 16;

export interface Profile extends Collection {
  id: ProfileId;
  name: string;
  colour: string;
  build: Build;
}

export function isProfileId(value: unknown): value is ProfileId {
  return (PROFILE_IDS as readonly unknown[]).includes(value);
}

export function defaultProfile(id: ProfileId): Profile {
  return {
    id,
    name: DEFAULT_PLAYER_NAMES[id],
    colour: PLAYER_COLOURS[id],
    build: demoBuild(),
    ...emptyCollection(),
  };
}

/** Trims a name to something short and printable; falls back to the default. */
export function cleanName(input: unknown, id: ProfileId): string {
  if (typeof input !== 'string') return DEFAULT_PLAYER_NAMES[id];
  // Strip control characters and angle brackets on purpose: names are shown on screen.
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  return cleaned || DEFAULT_PLAYER_NAMES[id];
}

/** Makes a profile read from disk safe and complete. */
export function sanitiseProfile(input: unknown, id: ProfileId): Profile {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const collection = sanitiseCollection(raw);
  return {
    id,
    name: cleanName(raw.name, id),
    colour: PLAYER_COLOURS[id],
    ...collection,
    build: raw.build === undefined ? demoBuild() : sanitiseBuild(raw.build, ownedParts(collection)),
  };
}
