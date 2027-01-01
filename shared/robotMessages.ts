/**
 * What devices tell each other about the shared robots (Stage 18), as types
 * and the checks on arrival.
 *
 * One device in a level, the "runner", simulates the robots. It sends:
 * - `robots`: how the robots are, about 10 times a second, only those that
 *   changed. The server adds them up, so it can hand a full copy to someone
 *   who joins, comes back, or takes over as runner.
 * - `robotEvents`: things that happen once: shots fired, explosions, and
 *   what the robots did to the other players' cars.
 * The other devices send `hitRobot` for their own hits, and nothing else.
 *
 * In the arena, the boss (Stage 20b) travels the same way: its state in
 * `robots`, what it does in `robotEvents`, hits on it in `hitRobot`.
 *
 * Bullets and rockets are sent once, when fired; each device flies them
 * itself and decides whether its own car is hit.
 */
import { isLevelId, type LevelId } from './level/levels.ts';
import { GUNS, type GunId } from './parts.ts';
import { TRICK_IDS } from './sim/robots/tricks.ts';
import { isProfileId, type ProfileId } from './profile.ts';
import type { BossAttack, BossEvent, BossPhase, BossState } from './sim/boss/index.ts';
import type { Attack, Bullet, Pickup, Robot, RobotEvent, RobotState, Rocket } from './sim/robots/index.ts';

/** A robot as sent: everything but what the level already says about it. */
export type RobotCopy = Omit<Robot, 'kind' | 'homeX' | 'homeY' | 'homeWay'>;

export interface RobotsUpdate {
  level: LevelId;
  /** The robots that changed; from the server, every robot that ever changed. */
  robots: RobotCopy[];
  /** Every health pickup lying about. */
  pickups: Pickup[];
  /** The arena's boss, when it has changed. */
  boss?: BossState;
  /** Sender's clock, ms, for smoothing. */
  sentAt: number;
}

/** Something the robots did to another player's car. Their own device carries it out. */
export type Blow =
  | { kind: 'hurt'; attack: Attack }
  | { kind: 'heal'; amount: number }
  | { kind: 'shove'; vx: number; vy: number };

export interface RobotNews {
  level: LevelId;
  events: (RobotEvent | BossEvent)[];
  bullets: Bullet[];
  rockets: Rocket[];
  blows: { to: ProfileId; blow: Blow }[];
}

export interface RobotHit {
  level: LevelId;
  /** A robot, a rocket in flight, or the boss's shield or core. */
  id: string;
  damage: number;
  /** A shell's flight, or null for the drill: a Blockhead's shield stops shells from the front. */
  shell: { vx: number; vy: number; x: number; y: number } | null;
  /** The weapon it came from, if that matters, and whether it was strong enough for its trick. */
  weapon?: GunId;
  trick?: boolean;
  /** Not a hit, but the Crystal lamp's flash: it dazzles. */
  flash?: true;
}

/** No level has more robots than this, and no update more shots or events. */
const MOST = 120;
/** More than any one shell or a batch of drilling does. */
const MOST_DAMAGE = 100;

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;
const numbers = (v: Raw, keys: readonly string[]) => keys.every((k) => typeof v[k] === 'number' && Number.isFinite(v[k]));
const booleans = (v: Raw, keys: readonly string[]) => keys.every((k) => typeof v[k] === 'boolean');
const listOf = (v: unknown, check: (item: unknown) => boolean) => Array.isArray(v) && v.length <= MOST && v.every(check);

const STATES: Record<RobotState, true> = { away: true, asleep: true, awake: true, warning: true, busy: true, stunned: true, destroyed: true };
const EVENTS: Record<RobotEvent['type'], true> = {
  robotWoke: true,
  robotWarning: true,
  robotAttacked: true,
  robotHurt: true,
  robotTricked: true,
  robotBlocked: true,
  robotStunned: true,
  robotLetGo: true,
  robotDestroyed: true,
  pickupTaken: true,
  rocketExploded: true,
};

const COPY_NUMBERS = [
  'x', 'y', 'lift', 'health', 'maxHealth', 'timer', 'cooldown', 'recoil', 'open', 'touchRearm',
  'fromX', 'toX', 'shots', 'leapHeight', 'wiggles', 'heldDamage', 'gripped', 'trickTime', 'trickRest',
] as const satisfies readonly (keyof RobotCopy)[];
const COPY_BOOLEANS = ['leapHit', 'hopping', 'leaping', 'holding'] as const satisfies readonly (keyof RobotCopy)[];

const isTrick = (v: unknown) => (TRICK_IDS as readonly unknown[]).includes(v);

function isRobotCopy(v: unknown): boolean {
  if (!isObject(v) || !isId(v.id) || !numbers(v, COPY_NUMBERS) || !booleans(v, COPY_BOOLEANS)) return false;
  if (typeof v.state !== 'string' || !Object.hasOwn(STATES, v.state)) return false;
  if (v.target !== null && !isId(v.target)) return false;
  if (v.trick !== null && !isTrick(v.trick)) return false;
  if (v.trickWay !== 1 && v.trickWay !== -1) return false;
  if (v.way !== undefined && v.way !== 1 && v.way !== -1) return false;
  return (v.facing === 1 || v.facing === -1) && (v.lastSteer === -1 || v.lastSteer === 0 || v.lastSteer === 1);
}

const isPickup = (v: unknown) => isObject(v) && isId(v.id) && numbers(v, ['x', 'y']);
const FLIGHT = ['x', 'y', 'vx', 'vy', 'age'] as const;
const isBullet = (v: unknown) => isObject(v) && isId(v.from) && numbers(v, [...FLIGHT, 'damage']) && isDamage(v.damage);
const isRocket = (v: unknown) => isObject(v) && isId(v.id) && isId(v.from) && isId(v.target) && numbers(v, FLIGHT);
const isDamage = (v: unknown) => typeof v === 'number' && v >= 0 && v <= MOST_DAMAGE;

/** Enough to be safe to draw: a known type, an id, and real numbers wherever numbers belong. */
function isRobotEvent(v: unknown): boolean {
  if (!isObject(v) || typeof v.type !== 'string' || !Object.hasOwn(EVENTS, v.type) || !isId(v.id)) return false;
  const needsPlace = ['robotAttacked', 'robotBlocked', 'robotDestroyed', 'pickupTaken', 'rocketExploded'].includes(v.type);
  if (needsPlace && !numbers(v, ['x', 'y'])) return false;
  if (v.type === 'robotHurt' && (!numbers(v, ['health']) || ![undefined, 'strong', 'weak'].includes(v.match as undefined))) return false;
  if (v.type === 'robotTricked' && !isTrick(v.trick)) return false;
  if (v.type === 'robotDestroyed' && !isId(v.kind)) return false;
  if (v.type === 'robotAttacked' && !isId(v.attack)) return false;
  return v.player === undefined || isId(v.player);
}

const PHASES: Record<BossPhase, true> = { resting: true, warning: true, attacking: true, stunned: true, defeated: true };
const ATTACKS: Record<BossAttack, true> = { stomp: true, spit: true, sweep: true, charge: true, roar: true, pounce: true, snap: true, flame: true };
const BOSS_NUMBERS = ['timer', 'x', 'y', 'speed', 'health', 'maxHealth', 'shield', 'openFor', 'lostThisOpening', 'mendTo', 'covered', 'attacks'] as const satisfies readonly (keyof BossState)[];

const isOneOf = (v: unknown, all: object) => typeof v === 'string' && Object.hasOwn(all, v);

function isBossState(v: unknown): boolean {
  if (!isObject(v) || !isOneOf(v.phase, PHASES) || !numbers(v, BOSS_NUMBERS) || typeof v.roared !== 'boolean') return false;
  // It can't be warning of nothing, or doing it.
  const needsAttack = v.phase === 'warning' || v.phase === 'attacking';
  if (needsAttack ? !isOneOf(v.attack, ATTACKS) : v.attack !== null) return false;
  if (v.facing !== 1 && v.facing !== -1) return false;
  if (v.aim !== null && !(isObject(v.aim) && numbers(v.aim, ['x', 'y']))) return false;
  // Taking over in the middle of a spit or a leap, a device needs to know where it's going.
  if ((v.attack === 'spit' || v.attack === 'pounce') && v.aim === null) return false;
  return v.wave === null || (isObject(v.wave) && numbers(v.wave, ['x', 'from']) && (v.wave.direction === 1 || v.wave.direction === -1));
}

/** What each of the boss's events must carry. Lumps land on each device by themselves, so that's never sent. */
const BOSS_EVENTS: Record<Exclude<BossEvent['type'], 'lumpLanded'>, (v: Raw) => boolean> = {
  bossWarning: (v) => isOneOf(v.attack, ATTACKS),
  bossStomped: (v) => numbers(v, ['x']),
  bossSpat: (v) => listOf(v.lumps, (lump) => isObject(lump) && numbers(lump, FLIGHT)),
  bossLanded: (v) => numbers(v, ['x']),
  bossSwept: (v) => numbers(v, ['x']),
  bossSnapped: (v) => numbers(v, ['x']),
  bossFlamed: (v) => numbers(v, ['x']),
  bossCrashed: (v) => numbers(v, ['x']),
  bossRoared: () => true,
  bossHurt: (v) => (v.part === 'shield' || v.part === 'core') && numbers(v, ['x', 'y']),
  shieldBroke: (v) => numbers(v, ['x', 'y']),
  shieldClosed: () => true,
  bossDefeated: (v) => numbers(v, ['x']),
};

function isBossEvent(v: unknown): boolean {
  return isObject(v) && isOneOf(v.type, BOSS_EVENTS) && BOSS_EVENTS[v.type as keyof typeof BOSS_EVENTS](v);
}

function isBlow(v: unknown): boolean {
  if (!isObject(v)) return false;
  switch (v.kind) {
    case 'hurt':
      return (
        isObject(v.attack) &&
        isDamage(v.attack.amount) &&
        isObject(v.attack.from) &&
        numbers(v.attack.from, ['x', 'y']) &&
        typeof v.attack.shieldBlocks === 'boolean'
      );
    case 'heal':
      return isDamage(v.amount);
    case 'shove':
      return numbers(v, ['vx', 'vy']);
    default:
      return false;
  }
}

export function isRobotsUpdate(v: unknown): v is RobotsUpdate {
  return (
    isObject(v) &&
    isLevelId(v.level) &&
    listOf(v.robots, isRobotCopy) &&
    listOf(v.pickups, isPickup) &&
    (v.boss === undefined || isBossState(v.boss)) &&
    numbers(v, ['sentAt'])
  );
}

export function isRobotNews(v: unknown): v is RobotNews {
  return (
    isObject(v) &&
    isLevelId(v.level) &&
    listOf(v.events, (e) => isRobotEvent(e) || isBossEvent(e)) &&
    listOf(v.bullets, isBullet) &&
    listOf(v.rockets, isRocket) &&
    listOf(v.blows, (b) => isObject(b) && isProfileId(b.to) && isBlow(b.blow))
  );
}

export function isRobotHit(v: unknown): v is RobotHit {
  return (
    isObject(v) &&
    isLevelId(v.level) &&
    isId(v.id) &&
    isDamage(v.damage) &&
    (v.shell === null || (isObject(v.shell) && numbers(v.shell, ['vx', 'vy', 'x', 'y']))) &&
    (v.weapon === undefined || (GUNS as readonly unknown[]).includes(v.weapon)) &&
    (v.trick === undefined || typeof v.trick === 'boolean') &&
    (v.flash === undefined || v.flash === true)
  );
}
