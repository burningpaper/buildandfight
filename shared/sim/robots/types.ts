/**
 * The shapes shared by the robot squad and the robots' behaviours.
 */
import type { World } from 'planck';
import type { Bullet } from './bullets.ts';
import type { RobotKind } from './kinds.ts';
import type { GunId } from '../../parts.ts';
import type { Match } from '../../weaponStrengths.ts';
import type { Rocket } from './rockets.ts';
import type { TrickId } from './tricks.ts';

/** Half the buggy's length, centre to bumper. */
export const CAR_HALF_LENGTH = 1.55;
/** How high the car's centre rides above the ground when driving. */
export const CAR_RIDE_HEIGHT = 0.66;

export interface RobotPlacement {
  id: string;
  kind: RobotKind;
  x: number;
  /** A height just above the surface it stands on (picks the layer). */
  y: number;
  /** Not there until the boss calls it. */
  called?: boolean;
  /** It stands on a ceiling, upside down (ceiling.ts). `y` is then just below it. */
  ceiling?: true;
}

export interface Attack {
  amount: number;
  from: { x: number; y: number };
  shieldBlocks: boolean;
}

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The car, as the robots see it. */
export interface Prey {
  /** Whose car it is. */
  id: string;
  /** Another device's car: that device decides whether bullets and rockets hit it. */
  remote?: boolean;
  x: number;
  y: number;
  /** Speed along x, m/s. */
  vx: number;
  /** Which way the player is steering: -1 left, 1 right, 0 neither. */
  steer: -1 | 0 | 1;
  /** -1 for a vehicle driving on a ceiling, or for one on the floor as robots on a ceiling see it. */
  down?: -1;
  /** A helicopter off the ground, or anybody up on a ceiling: anti-air (ANTI_AIR) is for it. */
  flying?: boolean;
  /** Flying higher than ANTI_AIR.highM. */
  flyingHigh?: boolean;
  /** Boosting, or flying flat out: the wind of it blows a Stormpuff's cloud away. */
  rushing?: boolean;
  alive(): boolean;
  /** What the level's twist says on that player's device (Twist.says). */
  twist?: readonly number[];
  /** Where its drill or saw blade bites. */
  drillBox: Box | null;
  /** It's a saw blade: it bites robots harder than a drill. */
  saw?: boolean;
  /** It has a magnet, which pulls at metal things in front of it. */
  magnet?: boolean;
  /** A monster wheel on the front axle (the right-hand end), or on the back one: see `rollsOver`. */
  monsterFront?: boolean;
  monsterBack?: boolean;
  hurt(attack: Attack): void;
  heal(amount: number): void;
  shove(vx: number, vy: number): void;
  /** Holds the car at (x, y) this step: it can't drive away. */
  hold(x: number, y: number): void;
}

/** A helicopter going this fast makes as much wind as a boosting car, m/s. */
const RUSHING_FLYER_MPS = 10;

export function isRushing(boosting: boolean, flying: boolean, vx: number): boolean {
  return boosting || (flying && Math.abs(vx) > RUSHING_FLYER_MPS);
}

/** Whether whatever is at `x` meets a monster wheel, and goes under it, rather than the front or back of the car. */
export function rollsOver(prey: Prey, x: number): boolean {
  return (x > prey.x ? prey.monsterFront : prey.monsterBack) === true;
}

/** `away`: not in the level yet, waiting for the boss to call it. */
export type RobotState = 'away' | 'asleep' | 'awake' | 'warning' | 'busy' | 'stunned' | 'destroyed';

export interface Robot {
  id: string;
  kind: RobotKind;
  x: number;
  /** The ground under it, or the ceiling it stands on. */
  y: number;
  /** -1 upside down on a ceiling, or hanging under somebody who is (ceiling.ts). Left out for one that never has been. */
  way?: 1 | -1;
  /** How far its body is lifted off the ground: a Boingo mid-leap, or a Buzzbolt climbing after a helicopter. */
  lift: number;
  health: number;
  /** Health when whole: more the more players are in the level. */
  maxHealth: number;
  /** The player it is after, by id. */
  target: string | null;
  state: RobotState;
  facing: 1 | -1;
  /** Where it was placed, and goes back to when a car is wrecked. */
  homeX: number;
  homeY: number;
  homeWay?: -1;
  /** Counts up through the current state. */
  timer: number;
  /** Seconds until it can attack again. */
  cooldown: number;
  /** Seconds left of backing off after a bite. */
  recoil: number;
  /** Seconds its weak spot is open and glowing red. */
  open: number;
  /** Seconds until touching it hurts the car again (ram damage). */
  touchRearm: number;
  /** A leap or charge in progress: where it started and where it's going. */
  fromX: number;
  toX: number;
  /** Buzzbolt: shots fired so far in this burst. Blockhead: rockets in this salvo. */
  shots: number;
  /** How high this leap goes, and whether it has already hit something on the way. */
  leapHeight: number;
  leapHit: boolean;
  /** Zipbug and Rumbleball: this attack is a leap at someone overhead (leap.ts). */
  leaping: boolean;
  /** Boingo: this leap is a hop to catch up, not an attack. */
  hopping: boolean;
  /** Snapjaw and Saucerer: holding a car, and how hard it's being fought. */
  holding: boolean;
  wiggles: number;
  lastSteer: -1 | 0 | 1;
  heldDamage: number;
  /** Seconds a magnet still has hold of it (magnet.ts): it does nothing by itself. */
  gripped: number;
  /** What a silly weapon has done to it (tricks.ts), for how many more seconds, and which way it's being moved. */
  trick: TrickId | null;
  trickTime: number;
  trickWay: 1 | -1;
  /** Seconds until another trick works on it. */
  trickRest: number;
}

export interface Pickup {
  id: string;
  x: number;
  y: number;
}

export type RobotAttack = 'bite' | 'burst' | 'squash' | 'ram' | 'salvo' | 'grab' | 'bump' | 'clatter' | 'rivets' | 'zap' | 'beam' | 'slam' | 'erupt';

export type RobotEvent =
  | { type: 'robotWoke'; id: string }
  | { type: 'robotWarning'; id: string; attack: RobotAttack }
  | { type: 'robotAttacked'; id: string; attack: RobotAttack; x: number; y: number; /** Who was grabbed. */ player?: string }
  | { type: 'robotHurt'; id: string; health: number; /** The weapon was strong or weak against it. */ match?: Exclude<Match, null> }
  /** A silly weapon's trick took. */
  | { type: 'robotTricked'; id: string; trick: TrickId }
  | { type: 'robotBlocked'; id: string; x: number; y: number }
  | { type: 'robotStunned'; id: string }
  | { type: 'robotLetGo'; id: string }
  | { type: 'robotDestroyed'; id: string; kind: RobotKind; x: number; y: number; drop: boolean }
  | { type: 'pickupTaken'; id: string; x: number; y: number }
  /** A rocket burst: on the car, on the ground, burnt out, or shot down. */
  | { type: 'rocketExploded'; id: string; x: number; y: number; shotDown: boolean };

/** What a robot's behaviour gets to work with each step. */
export interface BrainContext {
  world: World;
  /** The player this robot is after. */
  prey: Prey;
  /** Everyone in the level: an attack hits whoever it touches. */
  preys: readonly Prey[];
  dt: number;
  /** How much longer a leap of the same height takes here: 1, or more where gravity is low. */
  hangTime: number;
  events: RobotEvent[];
  rockets: Rocket[];
  /** A fresh id for a rocket. */
  rocketId(): string;
  bullets: Bullet[];
  /** In a level with fights, robots hunt: they can't be outrun (fighting.ts). */
  hunting: boolean;
  /** Asks for a turn to attack; true if it's given one. Always, outside a level with fights. */
  mayAttack(): boolean;
  /** The same for a Zipbug's bite, or a Rumbleball's spikes. */
  mayBite(): boolean;
  /** Whether some robot already has hold of this player: two would pull them back and forth. */
  isHeld(player: string): boolean;
  /** Closed fences: this robot can't get past either of these. */
  fences: { left: number; right: number };
  /** Hurts a robot (a Rumbleball crashing into a wall), with the usual events. */
  damage(robot: Robot, amount: number): void;
}

export type Brain = (robot: Robot, ctx: BrainContext) => void;

/** Which weapon a hit came from, and whether it was strong enough to play its trick. */
export interface HitBy {
  weapon: GunId;
  trick?: boolean;
}

/** A hit this device's car made, for the device that runs the robots. */
export interface Claim extends Partial<HitBy> {
  id: string;
  damage: number;
  shell: { vx: number; vy: number; x: number; y: number } | null;
  /** Not a hit at all, but the Crystal lamp's flash. */
  flash?: true;
}
