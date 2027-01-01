/**
 * Every message between devices and the server (spec §9), as types plus
 * validators. Anything arriving over the network goes through `parseClient`
 * or `parseServer` first; malformed messages are dropped and logged, never trusted.
 */
import { parseFightRecord, type FightRecord } from './fightRecord.ts';
import type { Build } from './build.ts';
import { isDifficulty, type Difficulty } from './difficulty.ts';
import { isLevelId, type LevelId } from './level/levels.ts';
import type { PrizeId } from './parts.ts';
import { WEAPON_IDS, isWeaponId, type PieceId, type WeaponId } from './pieces.ts';
import { MAX_PLAYERS, isFavourite, isProfileId, type Profile, type ProfileId } from './profile.ts';
import type { AmmoPartId } from './ammo.ts';
import { readAmmo, type AmmoLeft } from './rules/ammo.ts';
import type { Collection } from './rules/collection.ts';
import { isRobotHit, isRobotNews, isRobotsUpdate, type RobotHit, type RobotNews, type RobotsUpdate } from './robotMessages.ts';
import type { Box } from './sim/robots/index.ts';
import type { Beam } from './sim/laser.ts';
import type { Missile } from './sim/launcher.ts';
import type { Ride } from './sim/movers.ts';
import { isGadgetsShown, type GadgetsShown } from './sim/gadgets/index.ts';
import { isSilly, type SillyShot } from './sim/silly/index.ts';
import type { VehiclePose } from './sim/vehicle.ts';

/** Where in the game a player is, so others know whether to draw them. */
export type Place = 'garage' | 'map' | 'level';

/** A silly weapon's shot as it leaves the barrel. */
export type ToldShot = Omit<SillyShot, 'age' | 'hit' | 'turned'>;

export interface MoveState extends VehiclePose {
  place: Place;
  /** The level being driven; a car is only drawn for someone in the same one. */
  level: LevelId;
  firing: boolean;
  health: number;
  /** How many more wrecks they can have before everyone starts again. */
  lives?: number;
  /** For the device running the robots: what they need to know about this car. */
  wrecked: boolean;
  steer: -1 | 0 | 1;
  /** Metres off the ground, for a helicopter; 0 for a car. */
  height: number;
  drillBox: Box | null;
  /** The drill is a saw blade. */
  saw?: boolean;
  magnet?: boolean;
  /** Monster wheels, front and back: they squash what they roll over. */
  monsterFront?: boolean;
  monsterBack?: boolean;
  /** Its grabber's claw is full. */
  carrying?: boolean;
  /** What its gadgets show (Gadget.shows). */
  gadgets?: GadgetsShown;
  /** What the level's twist has to tell the other devices (Twist.says). */
  twist?: number[];
  /** The lift, wagon or cart it's on, and how far from the middle of it: other screens draw it on the same one, however late this arrives. */
  ride?: Ride;
  /** How many times this car has come back at a flag: robots waiting there go home. */
  respawns: number;
  /** Where each gun points (Guns.aims), and the shells fired since the last move: the other screen draws them. */
  aims: number[];
  shots: { x: number; y: number; vx: number; vy: number; /** Thrown by a grabber. */ rock?: boolean; /** A quick shot's share of a full one. */ power?: number }[];
  /** The same for a laser's beams and a launcher's rockets: what the `beamFired` and `rocketLaunched` events said. Left out when there are none. */
  beams?: Beam[];
  rockets?: Omit<Missile, 'age'>[];
  /** And what the silly weapons fired (`sillyFired`). */
  sillies?: ToldShot[];
  /** Sender's clock, ms, for smoothing. */
  sentAt: number;
}

export interface RoomMember {
  profile: ProfileId;
  name: string;
  /** Theirs in this game: their favourite, or a spare if somebody had it first. */
  colour: string;
  ready: boolean;
  connected: boolean;
  place: Place;
  /** The level they're in, when out driving. */
  level: LevelId | null;
  /** Their own. The room is played at the easiest among them. */
  difficulty: Difficulty;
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
  /** Whose device runs the robots, in each level someone is in. */
  runners: Partial<Record<LevelId, ProfileId>>;
  /** How hard each level someone is in is being played: settled when it starts, or starts again, and not in between. */
  difficulties: Partial<Record<LevelId, Difficulty>>;
  /** The latest level picked on the map; everyone on the map goes there. */
  pick: LevelPick | null;
}

/** Someone on the list at the start. */
export interface PlayerCard {
  id: ProfileId;
  name: string;
  colour: string;
  difficulty: Difficulty;
  build: Build;
  /** On another device, now. */
  playing: boolean;
}

/** Why a player couldn't be made, changed or deleted: the name is somebody else's, there's no room for more, or they're playing. */
export type PlayerRefusal = 'taken' | 'full' | 'busy' | 'gone';

export type ClientMessage =
  | { t: 'hello'; profile: ProfileId; device: string }
  /** This device's player has gone back to the start: somebody else may play them. */
  | { t: 'goodbye' }
  | { t: 'listPlayers'; device?: string }
  | { t: 'newPlayer'; name: string; colour: string; difficulty?: Difficulty }
  | { t: 'rename'; profile: ProfileId; name: string; colour?: string; difficulty?: Difficulty }
  /** For whoever is playing on this device. */
  | { t: 'setDifficulty'; difficulty: Difficulty }
  /** The weapon to work towards, for whoever is playing on this device. Null leaves it to the game. */
  | { t: 'setGoal'; goal: WeaponId | null; startedAt?: number }
  /** Their save is kept as a copy on the computer. */
  | { t: 'deletePlayer'; profile: ProfileId }
  /** Everything found goes, for these players. The names stay. */
  | { t: 'startOver'; players: ProfileId[] }
  /** `startedAt`: which game this belongs to (Profile.startedAt), so one that arrives late can't put anything back. */
  /** `n`: the page's own number for it, sent back in `buildSaved`. */
  | { t: 'build'; build: Build; startedAt?: number; n?: number }
  | { t: 'openChest'; chestId: string; startedAt?: number }
  | { t: 'openCache'; cacheId: string; startedAt?: number }
  | { t: 'buildWeapon'; weapon: WeaponId; startedAt?: number }
  /** Two ammunition parts into a charge. */
  | { t: 'makeCharge'; weapon: WeaponId; startedAt?: number }
  /** A charge into its weapon. `reloads`: how many it has had, so one tap can't load two. */
  | { t: 'reload'; weapon: WeaponId; reloads: number; startedAt?: number }
  /** What's left in the weapons that have been fired. It can be said twice, or late, and comes to the same. */
  | { t: 'ammoLeft'; weapons: AmmoLeft[]; startedAt?: number }
  | { t: 'finishLevel'; level: LevelId; startedAt?: number }
  | { t: 'fightRecord'; record: FightRecord }
  | { t: 'pickLevel'; level: LevelId }
  | { t: 'createRoom' }
  | { t: 'join'; code: string }
  | { t: 'leaveRoom' }
  | { t: 'ready'; ready: boolean; place: Place; level: LevelId | null }
  | { t: 'move'; state: MoveState }
  | { t: 'rockSmashed'; rockId: string }
  | { t: 'robots'; update: RobotsUpdate }
  | { t: 'robotEvents'; news: RobotNews }
  | { t: 'hitRobot'; hit: RobotHit }
  /** `livesGone`: not a choice, they ran out of lives. Then `bossLeft` is the share of the boss's health still to go. */
  | { t: 'restartLevel'; level: LevelId; livesGone?: boolean; bossLeft?: number };

export type ServerMessage =
  | { t: 'profile'; profile: Profile }
  /** The answer to `hello` when they can't be played: on another device already, or deleted. */
  | { t: 'cantPlay'; profile: ProfileId; name: string; reason: 'busy' | 'gone' }
  | { t: 'players'; players: PlayerCard[] }
  /** To the one who made or changed a player. */
  | { t: 'playerSaved'; profile: ProfileId }
  | { t: 'playerDeleted'; profile: ProfileId }
  | { t: 'playerRefused'; reason: PlayerRefusal }
  /** To the one who asked. If it failed, somebody still has their old game. */
  | { t: 'startOverDone'; ok: boolean }
  /** `found`: a chest's part, or a weapon just built. `foundPiece`: what was in the cache `cacheId`, or null if it was open already, or had nothing to give and `repaired` their vehicle instead. `foundAmmo`: it held ammunition. `ruined`: weapons that have just fired their last. `wonIn`: `found` is the prize for beating that level's boss. */
  | { t: 'collection'; collection: Collection; found: PrizeId | null; chestId: string | null; foundPiece?: PieceId | null; cacheId?: string; repaired?: true; foundAmmo?: AmmoPartId; ruined?: WeaponId[]; wonIn?: LevelId }
  /** That build is on disk. Until it hears this, the page keeps the build and sends it again. */
  | { t: 'buildSaved'; n: number }
  /** The page knows a chest or a cache this server doesn't: the server needs starting again. */
  | { t: 'unknownChest'; chestId: string }
  /** `now` is the server's clock, ms: what everyone's trains and lifts keep to. */
  | { t: 'room'; room: RoomState; you: ProfileId; now: number }
  | { t: 'roomGone'; reason: 'left' | 'notFound' | 'full' | 'sameProfile' }
  | { t: 'foundSomething'; by: ProfileId; name: string; built?: true }
  | { t: 'move'; from: ProfileId; state: MoveState }
  | { t: 'build'; from: ProfileId; build: Build }
  | { t: 'rockSmashed'; rockId: string }
  /** `full`: every robot that ever changed, from the server's own copy. */
  | { t: 'robots'; update: RobotsUpdate; full: boolean }
  | { t: 'robotEvents'; news: RobotNews }
  | { t: 'hitRobot'; from: ProfileId; hit: RobotHit }
  /** Everyone in the level starts it again. Sent to them all, the one who asked included. With `livesGone`, to anyone who has gone to the garage or map too. */
  | { t: 'restartLevel'; level: LevelId; by: ProfileId; name: string; livesGone?: boolean; bossLeft?: number }
  | { t: 'error'; message: string };

// ---------------------------------------------------------------- validation

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isShortString = (v: unknown, max = 64): v is string => typeof v === 'string' && v.length <= max;
const isPlace = (v: unknown): v is Place => v === 'garage' || v === 'map' || v === 'level';

const isBox = (v: unknown): v is Box => isObject(v) && ['minX', 'minY', 'maxX', 'maxY'].every((k) => isFiniteNumber(v[k]));

const isGame = (v: unknown): v is number | undefined => v === undefined || Number.isSafeInteger(v);

/** Which game a message belongs to, left out if it didn't say. */
const ofGame = (startedAt: number | undefined) => (startedAt === undefined ? {} : { startedAt });

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** One bad entry, and none of it is believed. */
function parseAmmoLeft(raw: unknown): AmmoLeft[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > WEAPON_IDS.length) return null;
  const weapons: AmmoLeft[] = [];
  for (const one of raw as unknown[]) {
    const ammo = readAmmo(one);
    if (!ammo || !isObject(one) || !isWeaponId(one.weapon)) return null;
    weapons.push({ weapon: one.weapon, ...ammo });
  }
  return weapons;
}

const isMaybeDifficulty = (v: unknown): v is Difficulty | undefined => v === undefined || isDifficulty(v);

const isMaybe = (v: unknown) => v === undefined || typeof v === 'boolean';

const isMaybePower = (v: unknown) => v === undefined || (isFiniteNumber(v) && v > 0 && v <= 1);

const isShot = (v: unknown) => isObject(v) && isMaybe(v.rock) && isMaybePower(v.power) && ['x', 'y', 'vx', 'vy'].every((k) => isFiniteNumber(v[k]));

const isBeam = (v: unknown) => isObject(v) && isMaybePower(v.power) && ['x', 'y', 'toX', 'toY'].every((k) => isFiniteNumber(v[k]));

const isRocket = (v: unknown) => isObject(v) && isMaybePower(v.power) && ['x', 'y', 'vx', 'vy'].every((k) => isFiniteNumber(v[k])) && (v.target === null || isShortString(v.target));

const isSillyShot = (v: unknown) =>
  isObject(v) && isShortString(v.kind) && isSilly(v.kind) && isMaybePower(v.power) && ['x', 'y', 'vx', 'vy', 'fromX', 'fromY', 'n'].every((k) => isFiniteNumber(v[k])) && (v.target === null || isShortString(v.target));

const isShortListOf = (v: unknown, check: (item: unknown) => boolean) => v === undefined || (Array.isArray(v) && v.length <= 16 && v.every(check));

const isFoot = (v: unknown) => isObject(v) && isFiniteNumber(v.x) && isFiniteNumber(v.y);

const isRide = (v: unknown): v is Ride => isObject(v) && typeof v.id === 'string' && v.id.length <= 64 && isFiniteNumber(v.x) && isFiniteNumber(v.y);

function isMoveState(v: unknown): v is MoveState {
  if (!isObject(v)) return false;
  const numbers = ['x', 'y', 'angle', 'vx', 'vy', 'boostCharge', 'health', 'height', 'respawns', 'sentAt'];
  if (!numbers.every((k) => isFiniteNumber(v[k]))) return false;
  if (!isPlace(v.place) || !isLevelId(v.level) || typeof v.boosting !== 'boolean' || typeof v.grounded !== 'boolean') return false;
  if (v.lives !== undefined && !isFiniteNumber(v.lives)) return false;
  if (v.roll !== undefined && !isFiniteNumber(v.roll)) return false;
  if (typeof v.wrecked !== 'boolean' || (v.steer !== -1 && v.steer !== 0 && v.steer !== 1)) return false;
  if (v.drillBox !== null && !isBox(v.drillBox)) return false;
  if (![v.saw, v.magnet, v.monsterFront, v.monsterBack, v.carrying, v.lifting, v.boostingLeft].every(isMaybe)) return false;
  if (v.gadgets !== undefined && !isGadgetsShown(v.gadgets)) return false;
  if (!isShortListOf(v.twist, isFiniteNumber)) return false;
  if (v.ride !== undefined && !isRide(v.ride)) return false;
  if (!Array.isArray(v.aims) || v.aims.length > 8 || !v.aims.every(isFiniteNumber)) return false;
  if (!Array.isArray(v.shots) || v.shots.length > 16 || !v.shots.every(isShot)) return false;
  if (!isShortListOf(v.beams, isBeam) || !isShortListOf(v.rockets, isRocket) || !isShortListOf(v.sillies, isSillyShot)) return false;
  if (typeof v.firing !== 'boolean' || !Array.isArray(v.wheels) || v.wheels.length > 2) return false;
  if (v.feet !== undefined && !(Array.isArray(v.feet) && v.feet.length <= 2 && v.feet.every(isFoot))) return false;
  return v.wheels.every(
    (w) =>
      isObject(w) &&
      (w.mount === 'rearAxle' || w.mount === 'frontAxle') &&
      ['x', 'y', 'angle', 'compression'].every((k) => isFiniteNumber(w[k])),
  );
}

/** Builds are only checked for shape here; the server cleans them with sanitiseBuild. */
function isBuildShape(v: unknown): v is Build {
  return isObject(v) && isObject(v.parts) && (v.springs === undefined || isObject(v.springs));
}

/** Checks a message from a device. Returns null for anything malformed. */
/** Only running out of lives leaves the boss hurt: starting again by choice makes it whole. */
function parseRestart({ level, livesGone, bossLeft }: Raw): ClientMessage | null {
  if (!isLevelId(level) || !isMaybe(livesGone)) return null;
  if (bossLeft !== undefined && !(isFiniteNumber(bossLeft) && bossLeft > 0 && bossLeft <= 1)) return null;
  if (!livesGone) return { t: 'restartLevel', level };
  return { t: 'restartLevel', level, livesGone: true, ...(bossLeft === undefined ? {} : { bossLeft }) };
}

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
    case 'goodbye':
      return { t: 'goodbye' };
    case 'listPlayers':
      return m.device === undefined ? { t: 'listPlayers' } : isShortString(m.device, 64) ? { t: 'listPlayers', device: m.device } : null;
    case 'newPlayer':
      if (!isShortString(m.name, 64) || m.name.trim() === '' || !isFavourite(m.colour) || !isMaybeDifficulty(m.difficulty)) return null;
      return { t: 'newPlayer', name: m.name, colour: m.colour, ...(m.difficulty && { difficulty: m.difficulty }) };
    case 'rename':
      if (!isProfileId(m.profile) || !isShortString(m.name, 64) || !isMaybeDifficulty(m.difficulty)) return null;
      if (m.colour !== undefined && !isFavourite(m.colour)) return null;
      return { t: 'rename', profile: m.profile, name: m.name, ...(m.colour && { colour: m.colour }), ...(m.difficulty && { difficulty: m.difficulty }) };
    case 'setDifficulty':
      return isDifficulty(m.difficulty) ? { t: 'setDifficulty', difficulty: m.difficulty } : null;
    case 'setGoal':
      return (m.goal === null || isWeaponId(m.goal)) && isGame(m.startedAt) ? { t: 'setGoal', goal: m.goal, ...ofGame(m.startedAt) } : null;
    case 'deletePlayer':
      return isProfileId(m.profile) ? { t: 'deletePlayer', profile: m.profile } : null;
    case 'startOver': {
      const players: unknown = m.players;
      return Array.isArray(players) && players.length > 0 && players.length <= MAX_PLAYERS && players.every(isProfileId) ? { t: 'startOver', players: [...new Set(players)] } : null;
    }
    case 'build':
      if (!isBuildShape(m.build) || !isGame(m.startedAt) || !(m.n === undefined || isFiniteNumber(m.n))) return null;
      return { t: 'build', build: m.build, ...ofGame(m.startedAt), ...(m.n === undefined ? {} : { n: m.n }) };
    case 'openChest':
      return isShortString(m.chestId, 32) && isGame(m.startedAt) ? { t: 'openChest', chestId: m.chestId, ...ofGame(m.startedAt) } : null;
    case 'openCache':
      return isShortString(m.cacheId, 32) && isGame(m.startedAt) ? { t: 'openCache', cacheId: m.cacheId, ...ofGame(m.startedAt) } : null;
    case 'buildWeapon':
      return isWeaponId(m.weapon) && isGame(m.startedAt) ? { t: 'buildWeapon', weapon: m.weapon, ...ofGame(m.startedAt) } : null;
    case 'makeCharge':
      return isWeaponId(m.weapon) && isGame(m.startedAt) ? { t: 'makeCharge', weapon: m.weapon, ...ofGame(m.startedAt) } : null;
    case 'reload':
      return isWeaponId(m.weapon) && isCount(m.reloads) && isGame(m.startedAt) ? { t: 'reload', weapon: m.weapon, reloads: m.reloads, ...ofGame(m.startedAt) } : null;
    case 'ammoLeft': {
      const weapons = parseAmmoLeft(m.weapons);
      return weapons && isGame(m.startedAt) ? { t: 'ammoLeft', weapons, ...ofGame(m.startedAt) } : null;
    }
    case 'pickLevel':
      return isLevelId(m.level) ? { t: 'pickLevel', level: m.level } : null;
    case 'finishLevel':
      return isLevelId(m.level) && isGame(m.startedAt) ? { t: 'finishLevel', level: m.level, ...ofGame(m.startedAt) } : null;
    case 'fightRecord': {
      const record = parseFightRecord(m.record);
      return record && { t: 'fightRecord', record };
    }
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
    case 'rockSmashed':
      return isShortString(m.rockId, 32) ? { t: 'rockSmashed', rockId: m.rockId } : null;
    case 'robots':
      return isRobotsUpdate(m.update) ? { t: 'robots', update: m.update } : null;
    case 'robotEvents':
      return isRobotNews(m.news) ? { t: 'robotEvents', news: m.news } : null;
    case 'hitRobot':
      return isRobotHit(m.hit) ? { t: 'hitRobot', hit: m.hit } : null;
    case 'restartLevel':
      return parseRestart(m);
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
