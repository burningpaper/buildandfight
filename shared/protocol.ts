/**
 * Every message between devices and the server (spec §9), as types plus
 * validators. Anything arriving over the network goes through `parseClient`
 * or `parseServer` first; malformed messages are dropped and logged, never trusted.
 */
import type { Build } from './build.ts';
import { isLevelId, type LevelId } from './level/levels.ts';
import type { PartId } from './parts.ts';
import { isProfileId, type Profile, type ProfileId } from './profile.ts';
import type { Collection } from './rules/collection.ts';
import type { VehiclePose } from './sim/vehicle.ts';

/** Where in the game a player is, so others know whether to draw them. */
export type Place = 'garage' | 'map' | 'level' | 'arena';

export interface MoveState extends VehiclePose {
  place: Place;
  /** The level being driven; a car is only drawn for someone in the same one. */
  level: LevelId;
  firing: boolean;
  health: number;
  /** Sender's clock, ms, for smoothing. */
  sentAt: number;
}

export interface BossSnapshot {
  phase: string;
  attack: string | null;
  timer: number;
  shieldHealth: number;
  coreHealth: number;
  coreMax: number;
  attackTargetX: number | null;
  enraged: boolean;
  defeated: boolean;
}

export interface RoomMember {
  profile: ProfileId;
  name: string;
  colour: string;
  ready: boolean;
  connected: boolean;
  place: Place;
  /** The level they're in, when out driving. */
  level: LevelId | null;
  /** Levels they've finished: with mine, they decide which levels are open. */
  finishedLevels: LevelId[];
  build: Build;
}

/** A level someone picked on the map. `n` counts picks, so picking the same level again still counts. */
export interface LevelPick {
  level: LevelId;
  by: ProfileId;
  n: number;
}

export interface RoomState {
  code: string;
  host: ProfileId | null;
  members: RoomMember[];
  smashedRocks: string[];
  /** The latest level picked on the map; everyone on the map goes there. */
  pick: LevelPick | null;
}

export type ClientMessage =
  | { t: 'hello'; profile: ProfileId; device: string }
  | { t: 'listPlayers' }
  | { t: 'rename'; profile: ProfileId; name: string }
  | { t: 'build'; build: Build }
  | { t: 'openChest'; chestId: string }
  | { t: 'finishLevel'; level: LevelId }
  | { t: 'pickLevel'; level: LevelId }
  | { t: 'createRoom' }
  | { t: 'join'; code: string }
  | { t: 'leaveRoom' }
  | { t: 'ready'; ready: boolean; place: Place; level: LevelId | null }
  | { t: 'move'; state: MoveState }
  | { t: 'hitBoss'; target: 'shield' | 'core'; damage: number }
  | { t: 'boss'; state: BossSnapshot }
  | { t: 'rockSmashed'; rockId: string };

export type ServerMessage =
  | { t: 'profile'; profile: Profile }
  | { t: 'players'; players: { id: ProfileId; name: string; colour: string }[] }
  | { t: 'collection'; collection: Collection; found: PartId | null; chestId: string | null }
  | { t: 'room'; room: RoomState; you: ProfileId }
  | { t: 'roomGone'; reason: 'left' | 'notFound' | 'full' | 'sameProfile' }
  | { t: 'foundSomething'; by: ProfileId; name: string }
  | { t: 'move'; from: ProfileId; state: MoveState }
  | { t: 'build'; from: ProfileId; build: Build }
  | { t: 'hitBoss'; from: ProfileId; target: 'shield' | 'core'; damage: number }
  | { t: 'boss'; state: BossSnapshot }
  | { t: 'rockSmashed'; rockId: string }
  | { t: 'error'; message: string };

// ---------------------------------------------------------------- validation

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isShortString = (v: unknown, max = 64): v is string => typeof v === 'string' && v.length <= max;
const isPlace = (v: unknown): v is Place => v === 'garage' || v === 'map' || v === 'level' || v === 'arena';

function isMoveState(v: unknown): v is MoveState {
  if (!isObject(v)) return false;
  const numbers = ['x', 'y', 'angle', 'vx', 'vy', 'boostCharge', 'health', 'sentAt'];
  if (!numbers.every((k) => isFiniteNumber(v[k]))) return false;
  if (!isPlace(v.place) || !isLevelId(v.level) || typeof v.boosting !== 'boolean' || typeof v.grounded !== 'boolean') return false;
  if (typeof v.firing !== 'boolean' || !Array.isArray(v.wheels) || v.wheels.length > 2) return false;
  if (v.lifting !== undefined && typeof v.lifting !== 'boolean') return false;
  return v.wheels.every(
    (w) =>
      isObject(w) &&
      (w.mount === 'rearAxle' || w.mount === 'frontAxle') &&
      ['x', 'y', 'angle', 'compression'].every((k) => isFiniteNumber(w[k])),
  );
}

function isBossSnapshot(v: unknown): v is BossSnapshot {
  if (!isObject(v)) return false;
  return (
    isShortString(v.phase, 32) &&
    (v.attack === null || isShortString(v.attack, 32)) &&
    ['timer', 'shieldHealth', 'coreHealth', 'coreMax'].every((k) => isFiniteNumber(v[k])) &&
    (v.attackTargetX === null || isFiniteNumber(v.attackTargetX)) &&
    typeof v.enraged === 'boolean' &&
    typeof v.defeated === 'boolean'
  );
}

/** Builds are only checked for shape here; the server cleans them with sanitiseBuild. */
function isBuildShape(v: unknown): v is Build {
  return isObject(v) && isObject(v.parts) && (v.springs === undefined || isObject(v.springs));
}

/** Checks a message from a device. Returns null for anything malformed. */
export function parseClient(text: string): ClientMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(m) || typeof m.t !== 'string') return null;
  switch (m.t) {
    case 'hello':
      return isProfileId(m.profile) && isShortString(m.device, 64) ? { t: 'hello', profile: m.profile, device: m.device } : null;
    case 'listPlayers':
      return { t: 'listPlayers' };
    case 'rename':
      return isProfileId(m.profile) && isShortString(m.name, 64) ? { t: 'rename', profile: m.profile, name: m.name } : null;
    case 'build':
      return isBuildShape(m.build) ? { t: 'build', build: m.build } : null;
    case 'openChest':
      return isShortString(m.chestId, 32) ? { t: 'openChest', chestId: m.chestId } : null;
    case 'pickLevel':
      return isLevelId(m.level) ? { t: 'pickLevel', level: m.level } : null;
    case 'finishLevel':
      return isLevelId(m.level) ? { t: 'finishLevel', level: m.level } : null;
    case 'createRoom':
      return { t: 'createRoom' };
    case 'join':
      return isShortString(m.code, 8) ? { t: 'join', code: m.code } : null;
    case 'leaveRoom':
      return { t: 'leaveRoom' };
    case 'ready':
      return typeof m.ready === 'boolean' && isPlace(m.place) && (m.level === null || isLevelId(m.level))
        ? { t: 'ready', ready: m.ready, place: m.place, level: m.level }
        : null;
    case 'move':
      return isMoveState(m.state) ? { t: 'move', state: m.state } : null;
    case 'hitBoss':
      return (m.target === 'shield' || m.target === 'core') && isFiniteNumber(m.damage) && m.damage >= 0 && m.damage <= 100
        ? { t: 'hitBoss', target: m.target, damage: m.damage }
        : null;
    case 'boss':
      return isBossSnapshot(m.state) ? { t: 'boss', state: m.state } : null;
    case 'rockSmashed':
      return isShortString(m.rockId, 32) ? { t: 'rockSmashed', rockId: m.rockId } : null;
    default:
      return null;
  }
}

/**
 * Checks a message from the server. The server is ours, so this only checks
 * the envelope and the message type; it guards against a half-received frame.
 */
export function parseServer(text: string): ServerMessage | null {
  try {
    const m: unknown = JSON.parse(text);
    return isObject(m) && typeof m.t === 'string' ? (m as ServerMessage) : null;
  } catch {
    return null;
  }
}
