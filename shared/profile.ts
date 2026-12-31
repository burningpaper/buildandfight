/**
 * A player's saved profile: the real copy lives on the server (spec §9 "Saving").
 *
 * A player is a person with a name (Stage 115), and there can be up to twenty.
 * The id never changes when the name does. A game holds any three of them.
 */
import { NEW_PLAYERS_DIFFICULTY, OLD_SAVES_DIFFICULTY, isDifficulty, type Difficulty } from './difficulty.ts';
import { DEFAULT_PLAYER_NAMES, FAVOURITE_COLOURS, PLAYER_COLOURS } from './names.ts';
import { newGarage, sanitiseGarage, type Garage } from './rules/builds.ts';
import { emptyCollection, ownedParts, sanitiseCollection, type Collection } from './rules/collection.ts';

/** `p1` to `p3` for the first three, and `p` with random letters after that. */
export type ProfileId = string;

/** The players a new game starts with, and the three there were before players had names. */
export const FIRST_PLAYERS = ['p1', 'p2', 'p3'] as const;

/** How many can play in one game. */
export const MAX_SEATS = 3;

/** How many players the server will keep. */
export const MAX_PLAYERS = 20;

export const MAX_NAME_LENGTH = 16;

/** `build` is the vehicle in use, and `builds` every vehicle as it was left (rules/builds.ts). */
export interface Profile extends Collection, Garage {
  id: ProfileId;
  name: string;
  /** Their favourite. In a game with somebody who has it already, they get a spare one. */
  colour: string;
  /** How hard they like it. It can change at any time, and nothing found is lost. */
  difficulty: Difficulty;
  /** When this player last started the whole game again, ms; 0 if never. Anything a device says about an earlier game is ignored. */
  startedAt: number;
}

export function isProfileId(value: unknown): value is ProfileId {
  // It becomes a file's name, so nothing but small letters and digits gets through.
  return typeof value === 'string' && /^p[a-z0-9]{1,12}$/.test(value);
}

export function isFavourite(value: unknown): value is string {
  return FAVOURITE_COLOURS.some(({ hex }) => hex === value);
}

const isFirstPlayer = (id: ProfileId): id is (typeof FIRST_PLAYERS)[number] => (FIRST_PLAYERS as readonly string[]).includes(id);

const defaultName = (id: ProfileId): string => (isFirstPlayer(id) ? DEFAULT_PLAYER_NAMES[id] : 'Player');
const defaultColour = (id: ProfileId): string => (isFirstPlayer(id) ? PLAYER_COLOURS[id] : PLAYER_COLOURS.p1);

/** Two names a child would call the same: capitals and spaces don't count. */
export const sameName = (a: string, b: string): boolean => a.replace(/\s+/g, '').toLowerCase() === b.replace(/\s+/g, '').toLowerCase();

export function defaultProfile(id: ProfileId): Profile {
  return {
    id,
    name: defaultName(id),
    colour: defaultColour(id),
    difficulty: NEW_PLAYERS_DIFFICULTY,
    ...newGarage(),
    ...emptyCollection(),
    startedAt: 0,
  };
}

/** The whole game from the beginning. Only the name, favourite colour and difficulty stay. */
export function startedOver(profile: Profile, now: number): Profile {
  // Always later than the last time, even if the computer's clock went back.
  return { ...defaultProfile(profile.id), name: profile.name, colour: profile.colour, difficulty: profile.difficulty, startedAt: Math.max(now, profile.startedAt + 1) };
}

/** Trims a name to something short and printable; falls back to the default. */
export function cleanName(input: unknown, id: ProfileId): string {
  if (typeof input !== 'string') return defaultName(id);
  // Strip control characters and angle brackets on purpose: names are shown on screen.
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  return cleaned || defaultName(id);
}

/** Makes a profile read from disk safe and complete. */
export function sanitiseProfile(input: unknown, id: ProfileId): Profile {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const collection = sanitiseCollection(raw);
  return {
    id,
    name: cleanName(raw.name, id),
    colour: isFavourite(raw.colour) ? raw.colour : defaultColour(id),
    difficulty: isDifficulty(raw.difficulty) ? raw.difficulty : OLD_SAVES_DIFFICULTY,
    ...collection,
    ...sanitiseGarage(raw, ownedParts(collection)),
    startedAt: typeof raw.startedAt === 'number' && Number.isSafeInteger(raw.startedAt) && raw.startedAt > 0 ? raw.startedAt : 0,
  };
}
