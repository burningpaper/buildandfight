/**
 * The robots along a level, as one squad: who's awake, the bullets and
 * rockets in flight, and the health pickups left behind. Each kind's behaviour lives in its own
 * file. This is the part they share: waking and giving up, taking damage,
 * being destroyed, the drill, bullets, rockets and pickups.
 *
 * The squad never touches a car directly. It's handed a `Prey` for each player
 * in the level each step, up to three of them (Stages 18a and 98). Together, robots
 * have more health, and each goes for the nearest player (targeting.ts).
 *
 * Everything here is deterministic, drops included, so tests can rely on it.
 */
import { Box as PlanckBox, Vec2, type Body, type World } from 'planck';
import type { Difficulty } from '../../difficulty.ts';
import { strengthOf, type Strength } from '../strength.ts';
import type { Target } from '../turrets.ts';
import { CATEGORY, groundBelow, type FixtureTag } from '../physicsWorld.ts';
import { sameStorey, type LevelTower } from '../../level/tower.ts';
import type { LevelFight, LevelLava } from '../../level/types.ts';
import { FIGHTING } from './fighting.ts';
import { moveBullets, type Bullet } from './bullets.ts';
import { ROCKET, moveRockets, type Rocket } from './rockets.ts';
import { carBox, overlaps } from './boxes.ts';
import { CeilingStep, followOver, middleOf, turnedPrey, turnedWorld, wayOf } from './ceiling.ts';
import { groundNear } from './ground.ts';
import {
  BOINGO,
  DRILL_DPS_ON_ROBOTS,
  SAW_DPS_ON_ROBOTS,
  RAM,
  RAMMING_KINDS,
  PICKUP_HEAL,
  PICKUP_REACH,
  ROBOTS,
  SHELL_DAMAGE_ON_ROBOTS,
  SNAPJAW,
  CHECKPOINT_MARGIN,
  GIVE_UP_DISTANCE,
  timerOnWaking,
  type RobotKind,
} from './kinds.ts';
import { matchAgainst, timesAgainst, type Match } from '../../weaponStrengths.ts';
import { Hiding } from './hiding.ts';
import { Magnets } from './magnet.ts';
import { blockhead, boingo, boingoRecovers, rumbleball, shieldStops } from './medium.ts';
import { Packs, isLiving } from './packs.ts';
import { hasFallen, rideCart, type Chasm } from './stowaways.ts';
import { buzzbolt, zipbug } from './small.ts';
import { chatterbox } from './chatterbox.ts';
import { isUnderground, moltworm } from './moltworm.ts';
import { rivetron } from './rivetron.ts';
import { SAUCERER, dropCar, liftCar, saucerer } from './saucerer.ts';
import { letGo, shakeCar, snapjaw } from './snapjaw.ts';
import { STORMPUFF, stormpuff } from './stormpuff.ts';
import { TRICKS, blinded, canDazzle, dazzled, endTrick, isHelpless, playTrick, stepTrick } from './tricks.ts';
import { chooseTarget, lost, midAttack, notices } from './targeting.ts';
import {
  type Claim,
  type HitBy,
  CAR_RIDE_HEIGHT,
  type Box,
  type Brain,
  type BrainContext,
  type Pickup,
  type Prey,
  type Robot,
  type RobotEvent,
  type RobotPlacement,
} from './types.ts';

/** After its launch, a rocket climbs for about this long before it turns on the car. */
const ROCKET_CLIMB_SECONDS = 0.3;

const BRAINS: Record<RobotKind, Brain> = { zipbug, buzzbolt, boingo, rumbleball, blockhead, snapjaw, chatterbox, rivetron, stormpuff, saucerer, moltworm };

/** These take double damage while their red light shows. */
const WEAK_WHEN_OPEN: readonly RobotKind[] = ['chatterbox', 'rivetron', 'saucerer', 'moltworm'];

/** A robot's fields but for what the level says about it: what one device tells another. */
type RobotCopy = Omit<Robot, 'kind' | 'homeX' | 'homeY' | 'homeWay'>;

/** Following: how fast a robot closes on where it was last said to be, per second. */
const GLIDE_PER_S = 15;
/** Following: further off than this, it's put there at once (sent home, or news after a gap). */
const JUMP_M = 6;

/** Back where it started, asleep. Its health stays as it was. */
function atHome(robot: Robot): Partial<Robot> {
  return {
    x: robot.homeX,
    y: robot.homeY,
    ...(robot.way ? { way: robot.homeWay ?? 1 } : {}),
    lift: 0,
    state: 'asleep',
    facing: -1,
    timer: 0,
    cooldown: 0,
    recoil: 0,
    open: 0,
    holding: false,
    hopping: false,
    leaping: false,
    leapHit: false,
    shots: 0,
    wiggles: 0,
    heldDamage: 0,
    gripped: 0,
    trick: null,
    trickTime: 0,
    trickRest: 0,
    target: null,
  };
}

/** As far as a pickup falls from a ceiling, metres. */
const LONGEST_FALL_M = 20;

/** Rockets and bullets this close to a flag vanish when someone comes back there, metres. */
const FLAG_CLEAR_M = 20;

/** How high above the ground Snapjaw's snapping reaches: above any level's flight ceiling. */
const SNAP_REACH_M = 16;

export class RobotSquad {
  readonly robots: Robot[];
  readonly rockets: Rocket[] = [];
  private rocketCount = 0;
  readonly bullets: Bullet[] = [];
  readonly pickups: Pickup[] = [];
  private readonly blocks = new Map<string, Body>();
  private readonly magnets = new Magnets();
  private events: RobotEvent[] = [];
  /** Robots the boss has just called in, to be told of in the squad's next step. */
  private calledIn: RobotEvent[] = [];
  private readonly packs: Packs;
  private readonly hiding = new Hiding();
  /** Hunting: seconds until another robot may attack, or bite. */
  private readonly quietFor = { attack: 0, bite: 0 };
  /** For as many players as are in the level now. */
  private strength: Strength = strengthOf('hard', 1);
  /** Rockets' ids start with this: different on each device, so no two share an id. */
  rocketName = 'rocket';
  /** False when another device runs the robots, and this squad only shows what it says (Stage 18). */
  private leading = true;
  /** Following: hits by this device's car, waiting to be sent to the device that runs the robots. */
  readonly claims: Claim[] = [];
  /** Following: where each robot was last said to be. */
  private readonly goals = new Map<string, { x: number; y: number; lift: number }>();

  constructor(
    private readonly world: World,
    placements: readonly RobotPlacement[],
    /** Gravity here, as a share of the usual: robots leap moon-slow on the moon. */
    private readonly gravityShare = 1,
    /** The level's fences and packs. With any, the robots play by fighting.ts. */
    private readonly fights: readonly LevelFight[] = [],
    /** Floors one above another: a robot only fights on its own. */
    private readonly tower?: LevelTower,
    /** No robot chases anybody through this. */
    lava?: readonly LevelLava[],
    private readonly difficulty: Difficulty = 'hard',
    /** Where mine carts go over: a robot that leapt at one and missed climbs home. */
    private readonly chasms: readonly Chasm[] = [],
  ) {
    this.robots = placements.map((p) => this.place(p));
    this.packs = new Packs(fights, this.robots, world, tower, lava);
  }

  /**
   * Living robots, and rockets in flight, as things the cannon can aim at.
   * A rocket that's coming at the car (`car`) is urgent: the cannon shoots
   * it down before anything else. One still climbing off its launcher isn't
   * yet, so a Blockhead's open moment isn't all spent on its rockets.
   */
  targets(car?: { x: number; y: number }): Target[] {
    // Nobody can aim at what's under the ground.
    const robots = this.living().filter((r) => !isUnderground(r)).map((r) => ({
      id: r.id,
      x: r.x,
      y: middleOf(r),
      radius: ROBOTS[r.kind].radius,
      shellDamage: SHELL_DAMAGE_ON_ROBOTS,
    }));
    const rockets = this.rockets.map((rocket) => ({
      id: rocket.id,
      x: rocket.x,
      y: rocket.y,
      radius: ROCKET.radius,
      shellDamage: SHELL_DAMAGE_ON_ROBOTS,
      urgent: car !== undefined && comingAt(rocket, car),
    }));
    return [...rockets, ...robots];
  }

  /** True while a robot (Snapjaw, or a Saucerer's beam) is holding this player's car, so it can't drive. */
  holding(player: string): boolean {
    return this.robots.some((r) => r.holding && r.target === player);
  }

  /** A hit for whoever is holding this player's car, just big enough to make them let go. Whoever runs the robots hears of it as of any other. */
  breakFree(player: string): RobotEvent[] {
    const holders = this.robots.filter((r) => r.holding && r.target === player);
    return holders.flatMap((r) => this.hit(r.id, r.kind === 'snapjaw' ? SNAPJAW.releaseDamage : r.maxHealth * SAUCERER.breakShare));
  }

  /**
   * Damage from a shell (with its direction) or the drill (without). A robot
   * that's hit wakes up. Some robots shrug some hits off: see `damageFor`.
   * `by`: the weapon, for whether it's strong or weak here, and its trick.
   */
  hit(id: string, damage: number, shell?: { vx: number; vy: number; x: number; y: number }, by?: HitBy): RobotEvent[] {
    const rocket = this.rockets.findIndex((r) => r.id === id);
    if (!this.leading) this.claims.push({ id, damage, shell: shell ?? null, ...by });
    if (rocket >= 0) return this.shootDown(rocket);
    if (!this.leading) return [];
    const robot = this.robots.find((r) => r.id === id);
    if (!robot || robot.state === 'destroyed' || robot.state === 'away' || damage <= 0) return [];
    this.events = [];
    this.wake(robot);
    // A plunger sticks to a shield as well as to anything.
    if (shell && by?.weapon !== 'plunger' && this.blocksWay(robot, shell)) {
      this.events.push({ type: 'robotBlocked', id, x: shell.x, y: shell.y });
      return this.events;
    }
    const amount = this.damageFor(robot, damage) * (by ? timesAgainst(by.weapon, robot.kind) : 1);
    this.damage(robot, amount, by && matchAgainst(by.weapon, robot.kind));
    if (by?.trick && amount > 0 && isLiving(robot)) this.trick(robot, by, shell?.vx ?? 0);
    return this.events;
  }

  /** The Crystal lamp's flash: for a moment this robot can't aim. Null if it does nothing to it. */
  dazzle(id: string): RobotEvent[] | null {
    const robot = this.living().find((r) => r.id === id);
    // Snapjaw only blinks: there's no getting past the gate on a flash.
    if (!robot || robot.state === 'asleep' || ROBOTS[robot.kind].blocks || !canDazzle(robot)) return null;
    if (!this.leading) {
      this.claims.push({ id, damage: 0, shell: null, flash: true });
      return [];
    }
    playTrick(robot, 'lamp', 0);
    return [{ type: 'robotTricked', id, trick: 'dazzled' }];
  }

  private trick(robot: Robot, { weapon }: HitBy, vx: number): void {
    if (!playTrick(robot, weapon, vx)) return;
    if (robot.holding && isHelpless(robot)) this.loosen(robot, { ...NOBODY, id: robot.target ?? '' });
    this.events.push({ type: 'robotTricked', id: robot.id, trick: robot.trick! });
  }

  /** Whoever it's holding is free. */
  private loosen(robot: Robot, prey: Prey): void {
    const context = { prey: { ...prey, alive: () => false }, events: this.events };
    if (robot.kind === 'saucerer') dropCar(robot, context);
    else letGo(robot, context);
  }

  /** A helpless Blockhead can't hold its shield up. */
  private blocksWay(robot: Robot, way: { vx: number; vy: number }): boolean {
    return !isHelpless(robot) && shieldStops(robot, { vx: way.vx, vy: way.vy * wayOf(robot) });
  }

  /** Whether this robot's shield is up against something coming this way. */
  shieldStops(id: string, way: { vx: number; vy: number }): boolean {
    const robot = this.robots.find((r) => r.id === id);
    return robot !== undefined && this.blocksWay(robot, way);
  }

  /** Any hit brings a rocket down. It bursts harmlessly where it was. */
  private shootDown(index: number): RobotEvent[] {
    const [rocket] = this.rockets.splice(index, 1);
    return [{ type: 'rocketExploded', id: rocket!.id, x: rocket!.x, y: rocket!.y, shotDown: true }];
  }

  /** This device runs the robots: what it does to them counts for everybody. */
  get leads(): boolean {
    return this.leading;
  }

  /** Robots here hunt: they never give up, and hit harder. */
  private get hunting(): boolean {
    return this.fights.length > 0;
  }

  /** How far off a player has to get to be left alone, metres. */
  private get giveUpM(): number {
    return this.hunting ? Infinity : GIVE_UP_DISTANCE;
  }

  /** One step for everyone in the level: `cars` holds every player there, wrecked or not. */
  step(dt: number, cars: readonly Prey[]): RobotEvent[] {
    this.events = this.calledIn;
    this.calledIn = [];
    if (cars.length === 0) return this.events;
    this.strength = strengthOf(this.difficulty, cars.length);
    const times = this.strength.damage * (this.hunting ? FIGHTING.damageTimes : 1);
    const preys = times === 1 ? cars : cars.map((car) => hitHarder(car, times));
    if (!this.leading) return this.followStep(dt, preys);
    this.toughen();
    this.packs.wakeTogether(preys, (robot) => this.wake(robot));
    this.quietFor.attack -= dt;
    this.quietFor.bite -= dt;
    const shut = this.packs.shutFences();
    const context = this.contextFor(dt, preys);
    const ceiling = new CeilingStep(context);
    for (const robot of this.living()) {
      if (wayOf(robot) === 1) this.turnFor(robot, context, shut);
      else ceiling.take(robot, (turned) => this.turnFor(robot, turned, shut));
      const prey = cars.find((car) => car.id === robot.target);
      if (prey && isLiving(robot)) followOver(robot, prey, this.world);
    }
    for (const prey of preys) this.drill(dt, prey);
    this.rams(dt, preys);
    moveRockets(this.rockets, dt, this.world, preys, this.events);
    moveBullets(this.bullets, dt, this.world, preys);
    this.magnets.pull(this.pickups, preys, dt);
    this.collectPickups(preys);
    return this.events;
  }

  /** One robot's turn. `context` is the other way up for one on a ceiling. */
  private turnFor(robot: Robot, context: BrainContext, shut: readonly number[]): void {
    context.prey = this.watch(robot, context.preys);
    context.fences = this.packs.roomFor(robot, shut);
    stepTrick(robot, context);
    if (!isHelpless(robot) && !this.magnets.hold(robot, context.preys, context)) this.think(robot, tricked(robot, context));
    stayBetween(robot, context.fences);
    boingoRecovers(robot);
    rideCart(robot, context.world, context.dt);
    if (hasFallen(robot, this.chasms)) Object.assign(robot, atHome(robot));
  }

  /** A robot's own brain, unless it's in a pack and cut off from the player it's after: then it hides. */
  private think(robot: Robot, context: BrainContext): void {
    const road = robot.state === 'asleep' ? null : this.packs.roadFor(robot);
    const hiding = road !== null && this.hiding.hide(robot, road, context);
    if (hiding && robot.kind !== 'blockhead') return;
    const { x, y } = robot;
    BRAINS[robot.kind](robot, context);
    // A Blockhead fires from its hiding place, but doesn't walk out of it.
    if (hiding) Object.assign(robot, { x, y });
  }

  /** What the robots' brains are told this step. One is shared by them all: `prey` and `fences` are filled in for each robot in turn. */
  private contextFor(dt: number, preys: readonly Prey[]): BrainContext {
    return {
      prey: preys[0]!,
      fences: { left: -Infinity, right: Infinity },
      hunting: this.hunting,
      mayAttack: () => this.takeTurn('attack', FIGHTING.secondsBetweenAttacks * this.strength.pause),
      mayBite: () => this.mayBite(),
      isHeld: (player) => this.holding(player),
      world: this.world,
      preys,
      hangTime: 1 / Math.sqrt(this.gravityShare),
      dt,
      events: this.events,
      rockets: this.rockets,
      rocketId: () => `${this.rocketName}-${this.rocketCount++}`,
      bullets: this.bullets,
      damage: (robot, amount) => this.damage(robot, amount),
    };
  }

  // ---------------------------------------------------------------- waking

  /**
   * Wakes when a car comes close on its own level. Once awake it chases,
   * ahead or behind, and only dozes off when every car is wrecked or far away.
   * The cannon turns round to fight back. A robot mid-attack finishes it.
   * Returns the player it's after.
   */
  private watch(robot: Robot, preys: readonly Prey[]): Prey {
    const here = preys.filter((p) => this.sharesFloor(robot, p));
    const prey = chooseTarget(robot, this.withinReach(robot, here.length > 0 ? here : preys), this.giveUpM);
    // The player in its claws has left the level: open them.
    if (robot.holding && prey.id !== robot.target) {
      this.loosen(robot, prey);
    }
    robot.target = prey.id;
    if (robot.state === 'asleep') {
      if (notices(robot, prey) && this.sharesFloor(robot, prey)) this.wake(robot);
      return prey;
    }
    if ((lost(robot, prey, this.giveUpM) || !this.sharesFloor(robot, prey)) && !midAttack(robot)) {
      robot.state = 'asleep';
      robot.leaping = false;
      robot.timer = 0;
      return prey;
    }
    const dx = prey.x - robot.x;
    // A Rumbleball keeps its line while it charges.
    if (robot.state !== 'busy' && dx !== 0) robot.facing = dx > 0 ? 1 : -1;
    return prey;
  }

  /** The players a pack's robot can get at, if there are any: it doesn't sulk over one it can't while another drives past. */
  private withinReach(robot: Robot, preys: readonly Prey[]): readonly Prey[] {
    if (preys.length < 2 || robot.state === 'asleep' || midAttack(robot)) return preys;
    const road = this.packs.roadFor(robot);
    const reachable = road ? preys.filter((p) => p.alive() && this.hiding.canReach(robot, p, road)) : [];
    return reachable.length > 0 ? reachable : preys;
  }

  /** In a tower, whoever has gone up or down a floor has got away. */
  private sharesFloor(robot: Robot, prey: Prey): boolean {
    return sameStorey(this.tower, robot.homeY, prey.y);
  }

  /** Hunting robots attack one after another. */
  private takeTurn(kind: 'attack' | 'bite', seconds: number): boolean {
    if (!this.hunting) return true;
    if (this.quietFor[kind] > 0) return false;
    this.quietFor[kind] = seconds;
    return true;
  }

  private mayBite(): boolean {
    return this.takeTurn('bite', FIGHTING.secondsBetweenBites * this.strength.pause);
  }

  private usualHealth(kind: RobotKind): number {
    return ROBOTS[kind].health * (kind === 'blockhead' && this.hunting ? FIGHTING.blockheadHealthTimes : 1);
  }

  /** Robots are tougher the more players are in the level. Joining or leaving keeps each one's share of health. */
  private toughen(): void {
    for (const robot of this.living()) {
      const full = this.usualHealth(robot.kind) * this.strength.health;
      if (Math.abs(robot.maxHealth - full) < 0.01) continue;
      const share = robot.health / robot.maxHealth;
      robot.maxHealth = full;
      robot.health = robot.maxHealth * share;
    }
  }

  /** The boss roars, in its own turn: every robot waiting for that comes in, wide awake. */
  callIn(): void {
    if (!this.leading) return;
    this.events = this.calledIn;
    for (const robot of this.robots) {
      if (robot.state !== 'away') continue;
      robot.state = 'asleep';
      this.wake(robot);
    }
  }

  private wake(robot: Robot): void {
    if (robot.state !== 'asleep') return;
    robot.state = 'awake';
    robot.timer = timerOnWaking(robot.kind);
    this.events.push({ type: 'robotWoke', id: robot.id });
  }

  /**
   * A player is coming back at `flag`. Every robot still standing goes back
   * to where it started and falls asleep, and anything in flight vanishes:
   * nobody respawns into a pack that chased them there. Damage stays, except
   * on a pack that holds a fence: whoever is left of it is whole again.
   *
   * If someone else is still driving (`others`), the robots after them carry
   * on fighting, unless they're too close to the flag.
   */
  sendHome(flag: { x: number; y: number }, others: readonly Prey[] = []): void {
    const fighting = others.some((p) => p.alive());
    const byFlag = (thing: { x: number; y: number }, reach: number) => Math.hypot(thing.x - flag.x, thing.y - flag.y) < reach;
    const stays = (thing: { x: number; y: number }) => fighting && !byFlag(thing, FLAG_CLEAR_M);
    this.rockets.splice(0, this.rockets.length, ...this.rockets.filter(stays));
    this.bullets.splice(0, this.bullets.length, ...this.bullets.filter(stays));
    // Someone else's device runs the robots, and sends them home there.
    if (!this.leading) return;
    // Which packs were in it, before they're all sent to sleep.
    const fought = this.packs.fought();
    for (const robot of this.living()) {
      const clear = !byFlag(robot, ROBOTS[robot.kind].wakeRange + CHECKPOINT_MARGIN);
      if (clear && others.some((p) => !lost(robot, p))) continue;
      Object.assign(robot, atHome(robot));
      this.hiding.forget(robot);
    }
    if (!fighting) for (const pack of fought) this.packs.lose(pack);
  }

  /** The boss is beaten: every robot still about goes with it, and nothing is left flying. */
  powerDown(): RobotEvent[] {
    this.rockets.length = 0;
    this.bullets.length = 0;
    if (!this.leading) return [];
    return this.living().map((robot) => {
      robot.health = 0;
      return this.destroy(robot);
    });
  }

  // ---------------------------------------------------------------- shared with another device

  /** This device runs the robots from now on, from wherever they are. */
  lead(): void {
    if (this.leading) return;
    this.leading = true;
    this.claims.length = 0;
    for (const [id, goal] of this.goals) Object.assign(this.robots.find((r) => r.id === id)!, goal);
    this.goals.clear();
  }

  /** Another device runs the robots from now on. `copies` is all it has said so far. */
  follow(copies: readonly RobotCopy[]): void {
    this.leading = false;
    this.goals.clear();
    this.hear(copies, [...this.pickups]);
  }

  /** News of the robots from the device that runs them (or from the server, before taking over). */
  hear(copies: readonly RobotCopy[], pickups: readonly Pickup[]): void {
    for (const copy of copies) {
      const robot = this.robots.find((r) => r.id === copy.id);
      if (!robot) continue;
      if (robot.state === 'destroyed') {
        // What I destroyed stays that way if I run them. Following, the runner knows better.
        if (this.leading || copy.state === 'destroyed') continue;
        if (ROBOTS[robot.kind].blocks) this.blocks.set(robot.id, this.addBlock(robot));
      }
      const { x, y, lift, ...rest } = copy;
      const far = Math.hypot(x - robot.x, y - robot.y) > JUMP_M || wayOf(copy) !== wayOf(robot);
      Object.assign(robot, rest);
      if (this.leading || far) Object.assign(robot, { x, y, lift });
      if (!this.leading) this.goals.set(robot.id, { x, y, lift });
      if (robot.state === 'destroyed') this.removeBlock(robot.id);
    }
    this.pickups.splice(0, this.pickups.length, ...pickups);
  }

  /** Takes a rocket out of the air without a burst. False if it had already gone. */
  dropRocket(id: string): boolean {
    const index = this.rockets.findIndex((r) => r.id === id);
    if (index < 0) return false;
    this.rockets.splice(index, 1);
    return true;
  }

  /**
   * A step on the device that only follows: robots glide to where they were
   * last said to be, and shots fly here, because each device decides whether
   * its own car is hit.
   */
  private followStep(dt: number, preys: readonly Prey[]): RobotEvent[] {
    const blend = 1 - Math.exp(-dt * GLIDE_PER_S);
    for (const robot of this.living()) {
      if (robot.state !== 'asleep') robot.timer += dt;
      const goal = this.goals.get(robot.id);
      if (goal) {
        robot.x += (goal.x - robot.x) * blend;
        robot.y += (goal.y - robot.y) * blend;
        robot.lift += (goal.lift - robot.lift) * blend;
      }
      const held = robot.holding ? preys.find((p) => p.id === robot.target && !p.remote && p.alive()) : undefined;
      if (held && robot.kind === 'saucerer') this.liftAlong(robot, held);
      else if (held) shakeCar(robot, held);
    }
    moveRockets(this.rockets, dt, this.world, preys, this.events);
    moveBullets(this.bullets, dt, this.world, preys);
    return this.events;
  }

  /** A Saucerer run by another device lifts this device's own car. On a ceiling its beam pulls the other way. */
  private liftAlong(robot: Robot, prey: Prey): void {
    if (wayOf(robot) === 1) return liftCar(robot, prey, this.world);
    const world = turnedWorld(this.world);
    liftCar(robot, turnedPrey(prey, world), world);
  }

  // ---------------------------------------------------------------- damage

  /** How much of a hit counts, given what the robot is doing. */
  private damageFor(robot: Robot, damage: number): number {
    if (robot.kind === 'boingo' && robot.lift > 0.05 && !isHelpless(robot)) return 0;
    if (robot.kind === 'rumbleball' && robot.state === 'busy' && !robot.leaping) return 0;
    if (robot.kind === 'rumbleball' && robot.state === 'stunned') return damage * 2;
    if (isUnderground(robot)) return 0;
    if (robot.kind === 'stormpuff') return damage * (robot.open > 0 ? STORMPUFF.bareTimes : STORMPUFF.cloudShare);
    if (WEAK_WHEN_OPEN.includes(robot.kind) && robot.open > 0) return damage * 2;
    return damage;
  }

  private damage(robot: Robot, amount: number, match?: Match): void {
    if (robot.state === 'destroyed' || amount <= 0) return;
    robot.health = Math.max(0, robot.health - amount);
    if (robot.holding) robot.heldDamage += amount;
    this.events.push({ type: 'robotHurt', id: robot.id, health: robot.health, ...(match ? { match } : {}) });
    if (robot.health === 0) this.events.push(this.destroy(robot));
  }

  // ---------------------------------------------------------------- drill and pickups

  /**
   * The drill (or the saw) grinds anything it overlaps, straight through a Blockhead's
   * shield. It's steady, not a smash: you have to stay on a robot, and
   * touching one hurts (see `rams`).
   */
  private drill(dt: number, prey: Prey): void {
    const box = prey.alive() ? prey.drillBox : null;
    if (!box) return;
    for (const robot of this.living()) {
      if (!overlaps(box, this.shape(robot))) continue;
      this.wake(robot);
      this.damage(robot, this.damageFor(robot, (prey.saw ? SAW_DPS_ON_ROBOTS : DRILL_DPS_ON_ROBOTS) * dt));
    }
  }

  /** Touching an awake robot's body hurts the car and shoves it back (RAM). */
  private rams(dt: number, preys: readonly Prey[]): void {
    for (const robot of this.living()) {
      if (!RAMMING_KINDS.includes(robot.kind)) continue;
      robot.touchRearm = Math.max(0, robot.touchRearm - dt);
      // A Boingo in the air isn't rammed: its landing is the attack.
      if (robot.state === 'asleep' || robot.touchRearm > 0 || robot.lift > 0.05) continue;
      // Hunters would lean on a car held up at a fence, so a dizzy one is harmless, and they take turns.
      if (this.hunting && robot.state === 'stunned') continue;
      const prey = preys.find((p) => p.alive() && overlaps(carBox(p), this.shape(robot)));
      if (!prey || !this.mayBite()) continue;
      robot.touchRearm = RAM.rearm;
      const from = { x: robot.x, y: middleOf(robot) };
      prey.hurt({ amount: RAM.damage, from, shieldBlocks: false });
      prey.shove((prey.x >= robot.x ? 1 : -1) * RAM.shove, 1.5 * wayOf(robot));
      this.events.push({ type: 'robotAttacked', id: robot.id, attack: 'bump', ...from });
    }
  }

  /** A robot's body as a box, for the drill. */
  private shape(robot: Robot): Box {
    if (robot.kind === 'snapjaw') {
      const pad = 0.05;
      return { minX: robot.x - SNAPJAW.halfWidth - pad, maxX: robot.x + SNAPJAW.halfWidth + pad, minY: robot.y, maxY: robot.y + SNAPJAW.height };
    }
    const { radius } = ROBOTS[robot.kind];
    const cy = middleOf(robot);
    return { minX: robot.x - radius, maxX: robot.x + radius, minY: cy - radius, maxY: cy + radius };
  }

  /** Whoever drives over a pickup, it heals everyone still driving. */
  private collectPickups(preys: readonly Prey[]): void {
    const driving = preys.filter((p) => p.alive());
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i]!;
      const over = (p: Prey) => Math.abs(p.x - pickup.x) <= PICKUP_REACH && Math.abs(p.y - CAR_RIDE_HEIGHT - pickup.y) <= 1.5;
      if (!driving.some(over)) continue;
      this.pickups.splice(i, 1);
      for (const prey of driving) prey.heal(PICKUP_HEAL);
      this.events.push({ type: 'pickupTaken', id: pickup.id, x: pickup.x, y: pickup.y });
    }
  }

  // ---------------------------------------------------------------- setting up and tearing down

  private place(placement: RobotPlacement): Robot {
    const [world, up] = placement.ceiling ? [turnedWorld(this.world), -1] : [this.world, 1];
    const robot: Robot = {
      id: placement.id,
      kind: placement.kind,
      x: placement.x,
      y: up * groundNear(world, placement.x, up * placement.y),
      ...(placement.ceiling ? { way: -1, homeWay: -1 } : {}),
      lift: 0,
      health: ROBOTS[placement.kind].health,
      maxHealth: ROBOTS[placement.kind].health,
      target: null,
      state: placement.called ? 'away' : 'asleep',
      facing: -1,
      homeX: placement.x,
      homeY: 0,
      timer: 0,
      cooldown: 0,
      recoil: 0,
      open: 0,
      touchRearm: 0,
      fromX: placement.x,
      toX: placement.x,
      shots: 0,
      hopping: false,
      leaping: false,
      leapHeight: BOINGO.height,
      leapHit: false,
      holding: false,
      wiggles: 0,
      lastSteer: 0,
      heldDamage: 0,
      gripped: 0,
      trick: null,
      trickTime: 0,
      trickWay: 1,
      trickRest: 0,
    };
    robot.homeY = robot.y;
    if (ROBOTS[placement.kind].blocks) this.blocks.set(robot.id, this.addBlock(robot));
    return robot;
  }

  /**
   * Snapjaw is a solid block: no car gets past until it's destroyed. Above
   * it, up to SNAP_REACH_M, it snaps at anything flying over, so a
   * helicopter can't skip it either: that part is a wall only vehicles feel.
   */
  private addBlock(robot: Robot): Body {
    const body = this.world.createBody({ type: 'static', position: new Vec2(robot.x, robot.y + SNAPJAW.height / 2) });
    const tag = { kind: 'boss', id: robot.id } satisfies FixtureTag;
    body.createFixture(new PlanckBox(SNAPJAW.halfWidth, SNAPJAW.height / 2), {
      friction: 0.4,
      filterCategoryBits: CATEGORY.boss,
      userData: tag,
    });
    const airHalf = (SNAP_REACH_M - SNAPJAW.height) / 2;
    body.createFixture(new PlanckBox(SNAPJAW.halfWidth, airHalf, new Vec2(0, SNAPJAW.height / 2 + airHalf)), {
      friction: 0.4,
      filterCategoryBits: CATEGORY.boss,
      filterMaskBits: CATEGORY.car,
      userData: tag,
    });
    return body;
  }

  /** Snapjaw is gone: the road is open. */
  private removeBlock(id: string): void {
    const block = this.blocks.get(id);
    if (!block) return;
    this.world.destroyBody(block);
    this.blocks.delete(id);
  }

  private destroy(robot: Robot): RobotEvent {
    robot.state = 'destroyed';
    robot.holding = false;
    endTrick(robot);
    this.removeBlock(robot.id);
    const drop = chanceRoll(robot.id) < ROBOTS[robot.kind].dropChance;
    const y = middleOf(robot);
    // From a ceiling it falls to the floor.
    const landsAt = wayOf(robot) === 1 ? robot.y : (groundBelow(this.world, robot.x, y, LONGEST_FALL_M) ?? robot.y);
    if (drop) this.pickups.push({ id: `${robot.id}-pickup`, x: robot.x, y: landsAt });
    return { type: 'robotDestroyed', id: robot.id, kind: robot.kind, x: robot.x, y, drop };
  }

  private living(): Robot[] {
    return this.robots.filter(isLiving);
  }
}

/** Stands in for a player who isn't there to be told. */
const NOBODY: Prey = { id: '', x: 0, y: 0, vx: 0, steer: 0, alive: () => false, drillBox: null, hurt() {}, heal() {}, shove() {}, hold() {} };

/** What the step looks like to a robot with something the matter with it. */
function tricked(robot: Robot, context: BrainContext): BrainContext {
  if (robot.trick === 'creamed') return { ...context, prey: blinded(robot, context.prey) };
  if (robot.trick === 'dazzled') return { ...context, prey: dazzled(robot, context.prey) };
  if (robot.trick === 'slimed' || robot.trick === 'bubbly') return { ...context, dt: context.dt * TRICKS.slowTimes };
  return context;
}

/** The same car, but everything the robots do to it hurts more. */
function hitHarder(prey: Prey, times: number): Prey {
  return { ...prey, hurt: (attack) => prey.hurt({ ...attack, amount: attack.amount * times }) };
}

/** Keeps a robot from chasing, or leaping, through a shut fence. */
function stayBetween(robot: Robot, { left, right }: { left: number; right: number }): void {
  const { radius } = ROBOTS[robot.kind];
  const inside = (x: number) => Math.max(left + radius, Math.min(right - radius, x));
  robot.x = inside(robot.x);
  robot.toX = inside(robot.toX);
}

/** A rocket past its launch, heading towards the car. */
function comingAt(rocket: Rocket, car: { x: number; y: number }): boolean {
  const towards = (car.x - rocket.x) * rocket.vx + (car.y - rocket.y) * rocket.vy > 0;
  return rocket.age > ROCKET.launchSeconds + ROCKET_CLIMB_SECONDS && towards;
}

/**
 * A steady "random" number in 0..1 from a robot's id, so whether it drops a
 * pickup is the same every time (tests, and on every player's screen).
 */
export function chanceRoll(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}
