/**
 * What devices tell each other about the shared robots (Stage 18), as types
 * and the checks on arrival.
 *
 * One device in a level, the "runner", simulates the robots. It sends:
 * - `robots`: how the robots are, about 10 times a second, only those that
 *   changed. The server adds them up, so it can hand a full copy to someone
 *   who joins, comes back, or takes over as runner.
 * - `robotEvents`: things that happen once: shots fired, explosions, and
 *   what the robots did to the other player's car.
 * The other device sends `hitRobot` for its own hits, and nothing else.
 *
 * Bullets and rockets are sent once, when fired; each device flies them
 * itself and decides whether its own car is hit.
 */
import { isLevelId, type LevelId } from './level/levels.ts';
import { isProfileId, type ProfileId } from './profile.ts';
import type { Attack, Bullet, Pickup, Robot, RobotEvent, RobotState, Rocket } from './sim/robots/index.ts';

/** A robot as sent: everything but what the level already says about it. */
export type RobotCopy = Omit<Robot, 'kind' | 'homeX' | 'homeY'>;

export interface RobotsUpdate {
  level: LevelId;
  /** The robots that changed; from the server, every robot that ever changed. */
  robots: RobotCopy[];
  /** Every health pickup lying about. */
  pickups: Pickup[];
  /** Sender's clock, ms, for smoothing. */
  sentAt: number;
}

/** Something the robots did to the other player's car. Their own device carries it out. */
export type Blow =
  | { kind: 'hurt'; attack: Attack }
  | { kind: 'heal'; amount: number }
  | { kind: 'shove'; vx: number; vy: number };

export interface RobotNews {
  level: LevelId;
  events: RobotEvent[];
  bullets: Bullet[];
  rockets: Rocket[];
  blows: { to: ProfileId; blow: Blow }[];
}

export interface RobotHit {
  level: LevelId;
  /** A robot, or a rocket in flight. */
  id: string;
  damage: number;
  /** A shell's flight, or null for the drill: a Blockhead's shield stops shells from the front. */
  shell: { vx: number; vy: number; x: number; y: number } | null;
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
  robotBlocked: true,
  robotStunned: true,
  robotLetGo: true,
  robotDestroyed: true,
  pickupTaken: true,
  rocketExploded: true,
};

const COPY_NUMBERS = [
  'x', 'y', 'lift', 'health', 'maxHealth', 'timer', 'cooldown', 'recoil', 'open', 'touchRearm',
  'fromX', 'toX', 'shots', 'leapHeight', 'wiggles', 'heldDamage',
] as const satisfies readonly (keyof RobotCopy)[];
const COPY_BOOLEANS = ['leapHit', 'hopping', 'holding'] as const satisfies readonly (keyof RobotCopy)[];

function isRobotCopy(v: unknown): boolean {
  if (!isObject(v) || !isId(v.id) || !numbers(v, COPY_NUMBERS) || !booleans(v, COPY_BOOLEANS)) return false;
  if (typeof v.state !== 'string' || !Object.hasOwn(STATES, v.state)) return false;
  if (v.target !== null && !isId(v.target)) return false;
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
  if (v.type === 'robotHurt' && !numbers(v, ['health'])) return false;
  if (v.type === 'robotDestroyed' && !isId(v.kind)) return false;
  if (v.type === 'robotAttacked' && !isId(v.attack)) return false;
  return v.player === undefined || isId(v.player);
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
  return isObject(v) && isLevelId(v.level) && listOf(v.robots, isRobotCopy) && listOf(v.pickups, isPickup) && numbers(v, ['sentAt']);
}

export function isRobotNews(v: unknown): v is RobotNews {
  return (
    isObject(v) &&
    isLevelId(v.level) &&
    listOf(v.events, isRobotEvent) &&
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
    (v.shell === null || (isObject(v.shell) && numbers(v.shell, ['vx', 'vy', 'x', 'y'])))
  );
}
