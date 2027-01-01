/**
 * One player's drive through a level: my car, the ground, the rocks, which
 * checkpoint I last passed, and the wreck-and-come-back rule (spec §7).
 *
 * No DOM here, so the headless tests drive exactly the code the iPad runs.
 * The screen reads the events each step returns and turns them into sound,
 * effects and messages for the other players.
 */
import { Vec2, type World } from 'planck';
import type { Difficulty } from '../difficulty.ts';
import type { Build } from '../build.ts';
import type { GunId } from '../parts.ts';
import { VINE, Vines, type VineEvent } from './vines.ts';
import { sameStorey } from '../level/tower.ts';
import type { LevelData } from '../level/types.ts';
import { damageAfterParts } from '../rules/damage.ts';
import type { ToldShot } from '../protocol.ts';
import type { Tuning } from '../tuning.ts';
import { SHELL_GRAVITY, moveShell, segmentHitsCircle, type Shell } from './cannon.ts';
import { Guns } from './guns.ts';
import type { Tanks } from './tanks.ts';
import { shine, type Beam } from './laser.ts';
import { flyMissile, type Burst, type Missile } from './launcher.ts';
import { SILLY, type SillyHit, type SillyShot } from './silly/index.ts';
import { TRICKS } from './robots/tricks.ts';
import { ifQuick, type Muzzle, type Target } from './turrets.ts';
import { Bridges, type Load } from './bridges.ts';
import { Fences, type FenceEvent } from './fences.ts';
import { DEFAULT_FLIGHT_CEILING_M } from './flight.ts';
import { GRAB, Grabber, type GrabEvent } from './grabber.ts';
import { Gusts } from './gusts.ts';
import { Boss, CORE_ID, SHIELD_ID, type BossEvent } from './boss/index.ts';
import { Hazards, type HazardEvent } from './hazards.ts';
import { Ledges } from './ledges.ts';
import { LAVA, Lava, type LavaEvent } from './lava.ts';
import { Marbles, type MarbleEvent } from './marbles.ts';
import { Pillars, type PillarEvent } from './pillars.ts';
import { TRAIN_GRIP, gripTrain } from './trainGrip.ts';
import { Movers, type Ride } from './movers.ts';
import { gadgetsOn, shownBy, type Gadget, type GadgetContext, type GadgetEvent, type GadgetsShown } from './gadgets/index.ts';
import { twistOf, type Twist, type TwistContext, type TwistEvent } from './twists/index.ts';
import { Sea, type SeaEvent } from './sea.ts';
import { Signals, type SignalEvent } from './signals.ts';
import { WreckingBalls, type WreckingBallEvent } from './wreckingBalls.ts';
import type { Blow } from '../robotMessages.ts';
import { Health, MAX_HEALTH } from './health.ts';
import { addLevel, type LevelBodies } from './levelWorld.ts';
import { ANTI_AIR, FLYING_ABOVE_M, RobotSquad, isRushing, type Attack, type Box, type HitBy, type Prey, type RobotEvent } from './robots/index.ts';
import { createPhysicsWorld, footingBelow, groundBelow, stepWorld } from './physicsWorld.ts';
import { thinned } from '../level/thinned.ts';
import { NO_CONTROLS, Vehicle, type Controls } from './vehicle.ts';

/** How firmly a robot's claws hold the car in place (1/s). */
const HOLD_STIFFNESS = 8;
/** How long a wrecked car is gone before it comes back (spec §7). */
export const WRECK_SECONDS = 3;
/** How many wrecks a player has in a level before it starts again. Falling in water or lava doesn't cost one. */
export const LIVES = 5;
/** Holding a drive button this long without getting anywhere counts as stuck. */
export const STUCK_SECONDS = 5;
/** "Getting anywhere" means moving at least this far, in metres. */
export const STUCK_DISTANCE = 0.75;
/**
 * A checkpoint counts when you cross its flag's x within a short stretch,
 * no more than 2 m below the flag (any height above is fine: you might be
 * flying). The lower road runs 5 m under the over-the-gap flag, so a car down
 * there doesn't count, even when it bounces on the hills further on.
 */
const CHECKPOINT_BELOW_Y = 2;
const CHECKPOINT_STRETCH = 6;
/** A wheel hanging this long below the wagons, or this far into the station's edge, has fallen between trains. */
const HANG_SECONDS = 1;
const HANG_PAST_M = 0.5;
/** A wheel hangs a little above where a whole car counts as fallen: one that rolls is far higher still. */
const HANG_ABOVE_M = 0.2;
/** Sitting in a sinking pit this long swallows the car: back to the last checkpoint, no harm done. */
export const SINK_SECONDS = 4;
/** Out of the pit, the sand lets go this many times faster than it took hold. */
const UNSINK_RATE = 2;
/** How far down to look for the ground under a flying car. */
const LOOK_DOWN_M = 25;
/** A vehicle lifted out from under the arena is put down from this far above it, as at a flag, metres. */
const LIFT_M = 1.2;
/** About what a car with a few parts on it weighs. */
const ORDINARY_CAR_KG = 220;
/** Cars spawn this far above the ground at a checkpoint. */
const SPAWN_HEIGHT = 1.2;
/**
 * A car touches a chest when its centre is within this distance sideways
 * (half a car plus half a chest)...
 */
export const CHEST_REACH_X = 2.4;
/** The level is finished when the car's middle is this close to the gate. */
export const GATE_REACH_X = 2;
/**
 * ...and between level with the chest's base and this far above it. Level
 * matters: a car on the cave floor sits 0.4 m *below* the shelf chest, so it
 * has to hop up the step to get it, as the spec intends.
 */
export const CHEST_REACH_ABOVE = 2.5;

/** A chest in the sky opens when the car's middle is this close to its middle, up or down. */
const SKY_CHEST_REACH_Y = 2.2;
const CHEST_MIDDLE = 0.65;

/** The car's controls plus the Fire button, which belongs to the run, not the car. */
export type RunControls = Controls & { fire?: boolean; /** Fire was pressed since the last step, however briefly. */ fireTapped?: boolean; grab?: boolean; /** The gravity flipper's button. */ flip?: boolean };

export type { Attack };

/** One thing a beam or a blast did damage to, and where it is. */
export interface GunHit {
  targetId: string;
  damage: number;
  x: number;
  y: number;
}

export type ExploreEvent =
  | { type: 'checkpoint'; index: number }
  | { type: 'fired'; x: number; y: number; power?: number }
  | { type: 'shellHit'; targetId: string; damage: number; x: number; y: number }
  | { type: 'shellLanded'; x: number; y: number }
  /** A laser's beam, from its barrel to where it stopped, and all it went through. `friend`: another player's, only to be seen and heard. */
  | ({ type: 'beamFired'; hits: GunHit[]; friend?: true } & Beam)
  /** `vx`, `vy` and `target` are all another device needs to fly it too (MoveState.rockets). */
  | { type: 'rocketLaunched'; x: number; y: number; vx: number; vy: number; target: string | null; power?: number; friend?: true }
  /** Not `armed`: it hit something too close, with a thump instead of a blast. */
  | { type: 'rocketBurst'; x: number; y: number; armed: boolean; power?: number; hits: GunHit[]; friend?: true }
  /** A silly weapon's shot: all another device needs to fly it too (MoveState.sillies). */
  | { type: 'sillyFired'; shot: ToldShot; friend?: true }
  | ({ type: 'sillyHit'; kind: SillyShot['kind']; power?: number } & GunHit)
  /** Its last moment: a splat, a pop, a bang. */
  | { type: 'sillyEnded'; kind: SillyShot['kind']; x: number; y: number; power?: number; friend?: true }
  /** That was the last shot in this weapon. */
  | { type: 'ranOut'; weapon: GunId }
  | { type: 'hurt'; amount: number; health: number }
  | RobotEvent
  | GrabEvent
  | HazardEvent
  | MarbleEvent
  | VineEvent
  | FenceEvent
  | PillarEvent
  | LavaEvent
  | BossEvent
  | { type: 'rockSmashed'; id: string }
  | { type: 'chestTouched'; id: string }
  | { type: 'cacheTouched'; id: string }
  | { type: 'levelFinished' }
  | { type: 'wrecked' }
  /** The last wreck is over and there's no coming back at the flag: the level has to start again. */
  | { type: 'livesGone' }
  | { type: 'sunk' }
  | { type: 'fell' }
  | { type: 'splashed'; x: number; y: number }
  | { type: 'dropped'; x: number; y: number }
  | SignalEvent
  | SeaEvent
  | WreckingBallEvent
  | TwistEvent
  | GadgetEvent
  | { type: 'respawned' };

/** What a blue cache mends, for a player with no weapon to find ammunition for. */
export const BLUE_CACHE_MENDS = 25;

export class ExploreRun {
  readonly world: World;
  /** The driving numbers here: the usual ones, but for what the level changes. */
  readonly tuning: Tuning;
  readonly car: Vehicle;
  readonly level: LevelBodies;
  private checkpointIndex = 0;
  private done = false;
  private wreckTimeLeft = 0;
  /** Wrecks left before the level starts again. No limit unless the game sets one. */
  lives = Infinity;
  private sinkTime = 0;
  private hangingTime = 0;
  private stuckSince = { x: 0, time: 0 };
  private time = 0;
  /** Chests already open for this player, or touched and waiting on the server. Caches too. */
  private readonly openedChests: Set<string>;
  private readonly openedCaches: Set<string>;
  private readonly ledges: Ledges;
  readonly health = new Health();
  readonly guns: Guns;
  /** The claw on the nose, if there is one. */
  readonly grabber: Grabber | null;
  /** Shells in flight, for drawing. */
  readonly shells: Shell[] = [];
  /** Rockets from this vehicle's launchers. */
  private readonly missiles: Missile[] = [];
  private readonly sillies: SillyShot[] = [];
  /** The level's robots. */
  readonly robots: RobotSquad;
  /** The energy fences across the road, one for each fight. */
  readonly fences: Fences;
  /** The arena's boss, if this is the arena. */
  readonly boss: Boss | null;
  /** The level's other dangers: snowballs and icicles. */
  readonly hazards: Hazards;
  /** The marble runs, and the marbles coming down them. */
  readonly marbles: Marbles;
  /** The stones across the lava valleys, and the lava. */
  readonly pillars: Pillars;
  readonly lava: Lava;
  /** The rope bridges. */
  readonly bridges: Bridges;
  readonly vines: Vines;
  /** Trains, lifts, cranes: what moves under you, and the clock they keep. */
  readonly movers: Movers;
  readonly signals: Signals;
  readonly sea: Sea;
  readonly wreckingBalls: WreckingBalls;
  /** The level's wind. */
  readonly gusts: Gusts;
  /** What's special about driving here, in World 2. */
  readonly twist: Twist | null;
  /** The fitted parts that do something of their own. */
  readonly gadgets: readonly Gadget[];
  private controls: RunControls = NO_CONTROLS;
  /**
   * The other players in the level, as the robots see them (Stage 18). Empty
   * when playing alone, or when another device runs the robots.
   */
  partners: readonly Prey[] = [];
  /** The other players' shells, flown here only to be seen: their own devices decide what they hit. */
  private readonly partnerShells: Shell[] = [];
  private readonly partnerMissiles: Missile[] = [];
  private readonly partnerSillies: SillyShot[] = [];
  /** Other players' beams and launches, to be told in the next step's events. */
  private partnerFire: ExploreEvent[] = [];
  private readonly shellGravity: number;
  private readonly gravityShare: number;
  private steer: -1 | 0 | 1 = 0;
  /** A magnet has hold of the wagon it's riding. */
  private gripsTrain = false;
  private respawns = 0;
  /** The level, with only the robots that turn up on this difficulty. */
  readonly data: LevelData;
  /** Extra things to shoot at, for tests. */
  practiceTargets: Target[] = [];

  constructor(
    build: Build,
    level: LevelData,
    usual: Tuning,
    readonly owner: string,
    startCheckpoint = 0,
    openedChests: readonly string[] = [],
    openedCaches: readonly string[] = [],
    /** The share of the boss's health an earlier go at it left. */
    bossLeft = 1,
    /** How strong the robots and the boss are, and how many robots there are. */
    readonly difficulty: Difficulty = 'hard',
    /** What's left in the weapons aboard. Without it, nothing runs out. */
    tanks?: Tanks,
  ) {
    const data = thinned(level, difficulty);
    this.data = data;
    this.openedChests = new Set(openedChests);
    this.openedCaches = new Set(openedCaches);
    const tuning = tuningFor(usual, data);
    this.tuning = tuning;
    // On the moon, everything falls as slowly as the car does.
    const gravityShare = tuning.gravity / usual.gravity;
    this.gravityShare = gravityShare;
    this.shellGravity = SHELL_GRAVITY * gravityShare;
    this.world = createPhysicsWorld(tuning);
    this.level = addLevel(this.world, data);
    this.pillars = new Pillars(this.world, data.pillars);
    this.bridges = new Bridges(this.world, data.bridges);
    this.vines = new Vines(data.vines);
    this.movers = new Movers(this.world, data.movers);
    this.signals = new Signals(data.signals, data.tunnels);
    this.sea = new Sea(data.sea);
    this.wreckingBalls = new WreckingBalls(data.wreckingBalls);
    this.checkpointIndex = clampIndex(data, startCheckpoint);
    // Before the robots: some of them stand on what it makes.
    this.twist = twistOf(data.id)?.(this.world, data, tuning) ?? null;
    this.robots = new RobotSquad(this.world, data.robots, gravityShare, data.fights, data.tower, data.lava, difficulty, data.mine ? data.drops : []);
    this.fences = new Fences(this.world, this.robots.robots, data.fights, data.tower);
    this.boss = data.boss ? new Boss(this.world, data.boss, () => this.robots.callIn(), bossLeft, difficulty) : null;
    this.hazards = new Hazards(this.world, data.hazards);
    this.marbles = new Marbles(this.world, data.marbleRuns);
    this.gusts = new Gusts(data.gusts);
    this.car = new Vehicle(this.world, build, this.spawnPoint(), tuning, owner, -1, data.tower !== undefined);
    this.lava = new Lava(data.lava, this.car.legs ? LAVA.walkerPace : 1);
    if (this.car.rotor) this.car.rotor.ceilingM = data.flightCeilingM ?? DEFAULT_FLIGHT_CEILING_M;
    this.guns = new Guns(build, this.car.rotor !== null, this.shellGravity, gravityShare, this.car.ground, tanks);
    this.grabber = this.car.clawAt() ? new Grabber() : null;
    this.ledges = new Ledges(this.world, data.ledges);
    this.gadgets = gadgetsOn(build);
    this.resetStuck();
  }

  /** True once the car has reached the gate, or the boss is beaten: the level is done. */
  get finished(): boolean {
    return this.done;
  }

  get lastCheckpoint(): number {
    return this.checkpointIndex;
  }

  get wrecked(): boolean {
    return this.wreckTimeLeft > 0;
  }

  /** How far the car has sunk into a pit, 0 to 1. At 1 it's swallowed. */
  get sinkDepth(): number {
    return Math.min(1, this.sinkTime / SINK_SECONDS);
  }

  /** Seconds until a wrecked car comes back; 0 when it isn't wrecked. */
  get wreckSecondsLeft(): number {
    return this.wreckTimeLeft;
  }

  /** True when the player has been pushing for a while and getting nowhere. */
  get stuck(): boolean {
    return !this.wrecked && this.time - this.stuckSince.time >= STUCK_SECONDS;
  }

  spawnPoint(): { x: number; y: number } {
    const checkpoint = this.data.checkpoints[this.checkpointIndex]!;
    return { x: checkpoint.x, y: checkpoint.y + SPAWN_HEIGHT };
  }

  step(controls: RunControls, dt: number): ExploreEvent[] {
    this.time += dt;
    this.controls = controls;
    this.steer = controls.right && !controls.left ? 1 : controls.left && !controls.right ? -1 : 0;
    this.world.setGravity({ x: 0, y: -this.tuning.gravity });
    const events: ExploreEvent[] = [];
    if (this.wrecked) {
      this.wreckTimeLeft -= dt;
      if (this.wreckTimeLeft <= 0) events.push(this.lives > 0 || this.done ? this.respawn() : this.askToStartAgain());
    }
    // Held in a robot's claws, the car can't drive (it can still fire).
    const steered = this.sea.carrying ? { ...controls, left: false, right: false } : controls;
    this.car.setControls(this.wrecked || this.robots.holding(this.owner) ? NO_CONTROLS : steered);
    this.car.update(dt);
    if (!this.wrecked) this.blow(dt);
    this.bridges.step(dt, this.weights());
    this.movers.step(dt);
    this.gripsTrain = !this.wrecked && gripTrain(this.car, this.movers, this.steer !== 0, dt);
    if (!this.wrecked) this.ledges.step(this.car, this.steer);
    const putBack = { wanted: false };
    const twisting = this.twist && this.twistContext(dt, events, putBack);
    if (twisting) this.twist?.before?.(twisting);
    if (!this.wrecked) for (const gadget of this.gadgets) gadget.before?.(this.gadgetContext(gadget, dt, events));
    stepWorld(this.world, this.tuning);
    this.moveShells(dt, events);
    this.movePartnerShells(dt, events);
    this.moveMissiles(dt, events);
    this.moveSillies(dt, events);
    this.showPartnerFire(dt, events);
    if (this.wrecked) {
      // The robots fight on if someone else is still in the level.
      if (this.partners.length > 0) this.fight(dt, events);
      // A last shell in the air can still win it.
      this.checkBoss(events);
      return events;
    }

    this.fire(dt, controls, events);
    this.grab(dt, controls.grab === true, events);
    this.drill(dt, events);
    this.saw(events);
    this.fight(dt, events);
    this.checkBoss(events);
    events.push(...this.hazards.step(dt, this.prey(events)));
    this.meetDangers(dt, events);
    if (twisting) this.twist?.after?.(twisting);
    for (const gadget of this.gadgets) if (!this.wrecked) gadget.after?.(this.gadgetContext(gadget, dt, events));
    this.rollMarbles(dt, events);
    this.crumble(dt, events);
    this.touchChests(events);
    this.touchCaches(events);
    this.passCheckpoints(events);
    this.reachGate(events);
    this.watchForStuck(controls);
    // Blown up this very step, it's gone already: falling too would bring it straight back, or cost a second life.
    if (this.wrecked) return events;
    if (putBack.wanted) events.push(this.respawn());
    this.sink(dt, events);
    this.fallIntoClouds(events);
    this.fallIntoWater(events);
    this.dropOff(events);
    this.hangOffATrain(dt, events);
    this.riseLava(dt, events);
    this.liftOntoArena();
    if (this.car.at().y < this.data.bounds.bottom) events.push(this.wreck());
    return events;
  }

  /** The robots and the boss take their turn, against everyone in the level. */
  private fight(dt: number, events: ExploreEvent[]): void {
    const preys = [this.prey(events), ...this.partners];
    events.push(...(this.boss?.step(dt, preys) ?? []), ...this.robots.step(dt, preys), ...this.fences.step());
  }

  /** Beating the boss, whoever landed the last hit, finishes the arena. Happens once per run. */
  private checkBoss(events: ExploreEvent[]): void {
    if (this.done || !this.boss?.defeated) return;
    this.done = true;
    events.push(...this.robots.powerDown(), { type: 'levelFinished' });
  }

  /**
   * Something hit the car. Parts soften it (armour, shield); an empty health
   * bar wrecks the car. Returns the events, for the screen.
   */
  hurt(attack: Attack): ExploreEvent[] {
    if (this.wrecked) return [];
    const { x, y, angle } = this.car.pose();
    const fromFront = (attack.from.x - x) * Math.cos(angle) + (attack.from.y - y) * Math.sin(angle) > 0;
    const arrives = damageAfterParts(this.car.build, { amount: attack.amount, shieldBlocks: attack.shieldBlocks, fromFront });
    const felt = this.twist?.soften?.(arrives) ?? arrives;
    const amount = this.gadgets.reduce((left, gadget) => gadget.soften?.(attack, left) ?? left, felt);
    if (amount <= 0 && arrives > 0) return [];
    const emptied = this.health.hurt(amount);
    const events: ExploreEvent[] = [{ type: 'hurt', amount, health: this.health.value }];
    if (emptied) events.push(...this.saveOrWreck());
    return events;
  }

  /** A gadget may have one more chance in it. */
  private saveOrWreck(): ExploreEvent[] {
    const events: ExploreEvent[] = [];
    const saved = this.gadgets.some((gadget) => gadget.saves?.(this.gadgetContext(gadget, 0, events)));
    if (saved) this.health.reset();
    else events.push(this.wreck());
    return events;
  }

  private twistContext(dt: number, events: ExploreEvent[], putBack: { wanted: boolean }): TwistContext {
    return {
      world: this.world, level: this.data, tuning: this.tuning, car: this.car, dt, time: this.movers.time, movers: this.movers.movers, controls: this.controls,
      me: this.prey(events), others: this.partners, robots: this.robots.robots,
      leads: this.robots.leads,
      crush: (id, damage, x, y) => events.push(...this.robots.hit(id, damage, { vx: 0, vy: -1, x, y })),
      tell: (what, x, y, id) => events.push({ type: 'twist', what, x, y, ...(id === undefined ? {} : { id }) }),
      putBack: () => { putBack.wanted = true; },
      recharge: (seconds) => this.guns.recharge(seconds),
    };
  }

  private gadgetContext(gadget: Gadget, dt: number, events: ExploreEvent[]): GadgetContext {
    return {
      world: this.world, car: this.car, level: this.data, dt, controls: this.controls, gravity: this.tuning.gravity,
      targets: () => this.inTheOpen(),
      strike: (id, damage, from) => {
        events.push({ type: 'shellHit', targetId: id, damage, x: from.x, y: from.y });
        events.push(...this.takeHit(id, damage, from));
      },
      dazzle: (id) => {
        const dazzled = this.robots.dazzle(id);
        events.push(...(dazzled ?? []));
        return dazzled !== null;
      },
      tell: (what, x, y) => events.push({ type: 'gadget', gadget: gadget.id, what, x, y }),
      breakFree: () => events.push(...this.robots.breakFree(this.owner)),
    };
  }

  /** What the gadgets show right now, for drawing. */
  gadgetsShown(): GadgetsShown {
    return shownBy(this.gadgets);
  }

  /** Out of lives, the car stays gone. Asked again every few seconds, in case nobody heard. */
  private askToStartAgain(): ExploreEvent {
    this.wreckTimeLeft = WRECK_SECONDS;
    return { type: 'livesGone' };
  }

  /** Pops the car apart; it comes back at the last checkpoint after 3 seconds, if it has a life left. */
  wreck(): ExploreEvent {
    this.wreckTimeLeft = WRECK_SECONDS;
    // Once the level is won, nothing can take it away.
    if (!this.done) this.lives--;
    for (const body of this.car.bodies()) body.setActive(false);
    return { type: 'wrecked' };
  }

  /** Straight back to the last checkpoint: the "stuck" button. */
  backToCheckpoint(): ExploreEvent {
    this.wreckTimeLeft = 0;
    return this.respawn();
  }

  /** True once a chest is open for this player (or touched and on its way). */
  isChestOpen(id: string): boolean {
    return this.openedChests.has(id);
  }

  /** The server says this chest is open for me (say, opened on another screen). */
  markChestOpen(id: string): void {
    this.openedChests.add(id);
  }

  /**
   * A cache with nothing to give this player mends the vehicle instead. A blue
   * one only mends some of it: there are six in a level, and every fight would
   * start afresh. A wreck comes back mended anyway.
   */
  repair(cacheId: string): void {
    const blue = this.data.caches.some(({ id, ammo }) => id === cacheId && ammo);
    if (!this.wrecked) this.health.heal(blue ? BLUE_CACHE_MENDS : MAX_HEALTH);
  }

  isCacheOpen(id: string): boolean {
    return this.openedCaches.has(id);
  }

  markCacheOpen(id: string): void {
    this.openedCaches.add(id);
  }

  /** Another player smashed a rock: it goes for me too (spec §9). */
  removeRock(id: string): boolean {
    return this.level.smashRock(id);
  }

  private respawn(): ExploreEvent {
    this.wreckTimeLeft = 0;
    this.respawns++;
    this.sinkTime = 0;
    this.hangingTime = 0;
    this.health.reset();
    this.guns.reset();
    this.grabber?.reset();
    this.robots.sendHome(this.spawnPoint(), this.partners);
    this.boss?.playerReturns(this.partners.some((p) => p.alive()));
    this.hazards.reset();
    this.marbles.reset();
    this.pillars.reset();
    this.lava.reset();
    this.bridges.reset();
    this.vines.reset();
    this.gusts.letGo();
    this.sea.letGo();
    this.ledges.reset();
    this.twist?.reset?.();
    for (const gadget of this.gadgets) gadget.reset?.();
    for (const body of this.car.bodies()) body.setActive(true);
    this.car.placeAt(this.spawnPoint());
    this.car.freshBooster();
    this.resetStuck();
    return { type: 'respawned' };
  }

  /** Everything the cannon can aim at right now. */
  targets(): Target[] {
    const car = this.car.at();
    const robots = this.robots.targets(car);
    return [...this.practiceTargets, ...robots, ...(this.boss?.targets() ?? []), ...this.hazards.targets(), ...this.marbles.targets(car, robots), ...this.signals.targets(), ...(this.twist?.targets?.() ?? [])];
  }

  /** The same, but for what's on another floor of a tower: aiming at that only shoots the ceiling. */
  private inTheOpen(): Target[] {
    const { tower } = this.data;
    const { y } = this.car.at();
    return tower ? this.targets().filter((target) => sameStorey(tower, y, target.y)) : this.targets();
  }

  /** The car as the robots see it. Its hurts land in `events`. */
  private prey(events: ExploreEvent[]): Prey {
    const { x, y } = this.car.at();
    const chassis = this.car.chassis;
    return {
      id: this.owner,
      x,
      y,
      vx: chassis.getLinearVelocity().x,
      steer: this.steer,
      ...(this.car.down === -1 ? { down: -1 as const } : {}),
      flying: this.height() > FLYING_ABOVE_M,
      rushing: isRushing(this.car.isBoosting(), this.height() > FLYING_ABOVE_M, chassis.getLinearVelocity().x),
      flyingHigh: this.height() > ANTI_AIR.highM,
      alive: () => !this.wrecked,
      drillBox: this.car.drillBox(),
      saw: this.car.hasSaw,
      magnet: this.car.hasMagnet,
      ...this.monsterWheels(),
      hurt: (attack) => events.push(...this.hurt(attack)),
      heal: (amount) => this.health.heal(amount),
      shove: (vx, vy) => this.shove(vx, vy),
      hold: (toX, toY) => this.holdCar(toX, toY),
    };
  }

  private monsterWheels(): { monsterFront: boolean; monsterBack: boolean } {
    return { monsterFront: this.car.hasMonsterWheel('frontAxle'), monsterBack: this.car.hasMonsterWheel('rearAxle') };
  }

  private shove(vx: number, vy: number): void {
    const { chassis } = this.car;
    const steady = this.gadgets.reduce((share, gadget) => share * (gadget.shoveShare?.() ?? 1), this.car.shoveShare);
    const mass = chassis.getMass() * (this.gripsTrain ? TRAIN_GRIP.shoveShare : 1) * steady;
    chassis.applyLinearImpulse(new Vec2(vx * mass, vy * mass), chassis.getWorldCenter(), true);
  }

  /**
   * The arena's floor is a line, and there's nothing under it. Whatever pushed
   * a vehicle through it, nobody is left stuck down there.
   */
  private liftOntoArena(): void {
    if (!this.boss || this.wrecked) return;
    const { x, y } = this.car.at();
    if (groundBelow(this.world, x, y, LOOK_DOWN_M) !== null) return;
    const floor = groundBelow(this.world, x, y + LOOK_DOWN_M, LOOK_DOWN_M);
    if (floor !== null) this.car.placeAt({ x, y: floor + LIFT_M });
  }

  /** Metres off the ground, for a helicopter, a car swimming with a propeller, or anything up on a ceiling; 0 for any other. */
  private height(): number {
    if (this.car.down === -1) return this.overTheFloor();
    return this.car.rotor?.heightAboveGround() ?? this.car.propeller?.height() ?? 0;
  }

  /**
   * How far the vehicle is off the ground, for the camera, which looks down
   * when you're high up. Only the moon's jumps take a car that high.
   */
  heightOffGround(): number {
    if (this.car.rotor || !this.data.physics) return this.height();
    return this.overTheFloor();
  }

  private overTheFloor(): number {
    const { x, y } = this.car.at();
    const footing = footingBelow(this.world, x, y, LOOK_DOWN_M);
    return footing === null ? LOOK_DOWN_M : y - footing.y;
  }

  // ---------------------------------------------------------------- shared with another device

  /** What the other devices need to know about this car, besides its pose. */
  asSeen(): { wrecked: boolean; steer: -1 | 0 | 1; height: number; drillBox: Box | null; saw: boolean; magnet: boolean; monsterFront: boolean; monsterBack: boolean; carrying: boolean; gadgets?: GadgetsShown; twist?: number[]; ride?: Ride; respawns: number } {
    const ride = this.wrecked ? null : this.movers.rideAt(this.car.at().x, this.car.at().y);
    return { wrecked: this.wrecked, steer: this.steer, height: this.height(), drillBox: this.car.drillBox(), saw: this.car.hasSaw, magnet: this.car.hasMagnet, ...this.monsterWheels(), carrying: this.grabber?.holding != null, ...(this.gadgets.length ? { gadgets: this.gadgetsShown() } : {}), ...(this.twist?.says ? { twist: this.twist.says() } : {}), ...(ride ? { ride } : {}), respawns: this.respawns };
  }

  /** The robots, run on another device, did this to this car. */
  takeBlow(blow: Blow): ExploreEvent[] {
    if (this.wrecked) return [];
    if (blow.kind === 'hurt') return this.hurt(blow.attack);
    if (blow.kind === 'heal') this.health.heal(blow.amount);
    else this.shove(blow.vx, blow.vy);
    return [];
  }

  /** Player `who` has come back at a flag: robots waiting there go home, but not the ones fighting somebody else. */
  partnerCameBack(who: string, flag: { x: number; y: number }): void {
    const others = [this.prey([]), ...this.partners.filter((p) => p.id !== who)];
    this.robots.sendHome(flag, others);
    this.boss?.playerReturns(others.some((p) => p.alive()));
  }

  /** Another player fired these. */
  addPartnerShells(shots: readonly { x: number; y: number; vx: number; vy: number; rock?: boolean; power?: number }[]): void {
    this.partnerShells.push(...shots.map(({ x, y, vx, vy, rock, power }) => ({ x, y, vx, vy, age: 0, ...ifQuick(power), ...(rock ? { rock } : {}) })));
  }

  /** Another player fired these: they come back as events marked `friend`, and their own device decides what they hit. */
  addPartnerFire({ beams = [], rockets = [], sillies = [] }: { beams?: readonly Beam[]; rockets?: readonly Omit<Missile, 'age'>[]; sillies?: readonly ToldShot[] }): void {
    for (const shot of sillies) {
      this.partnerSillies.push({ ...shot, age: 0 });
      this.partnerFire.push({ type: 'sillyFired', shot, friend: true });
    }
    this.partnerFire.push(...beams.map(({ x, y, toX, toY, power }): ExploreEvent => ({ type: 'beamFired', x, y, toX, toY, ...ifQuick(power), hits: [], friend: true })));
    for (const { x, y, vx, vy, target, power } of rockets) {
      this.partnerMissiles.push({ x, y, vx, vy, target, age: 0, ...ifQuick(power) });
      this.partnerFire.push({ type: 'rocketLaunched', x, y, vx, vy, target, ...ifQuick(power), friend: true });
    }
  }

  /** Every launcher's rocket to draw: this vehicle's, and the other players'. */
  rocketsInSight(): readonly Missile[] {
    return this.partnerMissiles.length > 0 ? [...this.missiles, ...this.partnerMissiles] : this.missiles;
  }

  /** Every silly weapon's shot to draw: this vehicle's, and the other players'. */
  silliesInSight(): readonly SillyShot[] {
    return this.partnerSillies.length > 0 ? [...this.sillies, ...this.partnerSillies] : this.sillies;
  }

  /** As with their shells, a signal arm they knock up is up for all of us. */
  private showPartnerFire(dt: number, events: ExploreEvent[]): void {
    for (const event of this.partnerFire.splice(0)) {
      events.push(event);
      if (event.type !== 'beamFired') continue;
      const to = { x: event.toX, y: event.toY };
      for (const signal of this.signals.targets()) if (segmentHitsCircle(event, to, signal) !== null) events.push(...(this.signals.hit(signal.id) ?? []));
    }
    for (const { x, y, armed, power, hits } of this.fly(this.partnerMissiles, dt)) {
      events.push({ type: 'rocketBurst', x, y, armed, ...ifQuick(power), hits: [], friend: true });
      for (const { target } of hits) events.push(...(this.signals.hit(target.id) ?? []));
    }
    this.flySillies(this.partnerSillies, dt, null, (shot, hits, ended) => {
      for (const { target } of hits) events.push(...(this.signals.hit(target.id) ?? []));
      if (ended) events.push({ type: 'sillyEnded', kind: shot.kind, ...ended, ...ifQuick(shot.power), friend: true });
    });
  }

  /** Every shell to draw: this car's, and the other players'. */
  shellsInSight(): readonly Shell[] {
    return this.partnerShells.length > 0 ? [...this.shells, ...this.partnerShells] : this.shells;
  }

  private movePartnerShells(dt: number, events: ExploreEvent[]): void {
    for (let i = this.partnerShells.length - 1; i >= 0; i--) {
      const outcome = moveShell(this.partnerShells[i]!, dt, this.world, this.targets(), this.gravityOf(this.partnerShells[i]!));
      if (outcome.type === 'flying') continue;
      this.partnerShells.splice(i, 1);
      events.push({ type: 'shellLanded', x: outcome.x, y: outcome.y });
      // A signal arm it knocks up is up for all of us.
      if (outcome.type === 'hit') events.push(...(this.signals.hit(outcome.target.id) ?? []));
    }
  }

  /** Pulls the whole car towards (x, y), firmly, and stops it spinning. */
  private holdCar(toX: number, toY: number): void {
    const centre = this.car.chassis.getPosition();
    const pull = new Vec2((toX - centre.x) * HOLD_STIFFNESS, (toY - centre.y) * HOLD_STIFFNESS);
    for (const body of this.car.bodies()) body.setLinearVelocity(pull);
    this.car.chassis.setAngularVelocity(-this.car.chassis.getAngle() * HOLD_STIFFNESS);
  }

  private fire(dt: number, { fire = false, fireTapped = false }: RunControls, events: ExploreEvent[]): void {
    const { shells, beams, missiles, sillies, ranOut } = this.guns.update(dt, fire, this.car.chassis, this.inTheOpen(), fireTapped);
    for (const shell of shells) {
      this.shells.push(shell);
      events.push({ type: 'fired', x: shell.x, y: shell.y, ...ifQuick(shell.power) });
    }
    for (const muzzle of beams) this.fireBeam(muzzle, events);
    for (const missile of missiles) {
      this.missiles.push(missile);
      const { x, y, vx, vy, target, power } = missile;
      events.push({ type: 'rocketLaunched', x, y, vx, vy, target, ...ifQuick(power) });
    }
    for (const shot of sillies) {
      this.sillies.push(shot);
      const { kind, x, y, vx, vy, fromX, fromY, n, target, power } = shot;
      events.push({ type: 'sillyFired', shot: { kind, x, y, vx, vy, fromX, fromY, n, target, ...ifQuick(power) } });
    }
    for (const weapon of ranOut) events.push({ type: 'ranOut', weapon });
  }

  private moveSillies(dt: number, events: ExploreEvent[]): void {
    this.flySillies(this.sillies, dt, this.car.at(), (shot, hits, ended) => {
      const { kind, power } = shot;
      const by = { weapon: kind, trick: (power ?? 1) >= TRICKS.leastPower };
      for (const { target, shells, x, y, vx, vy } of hits) {
        const damage = target.shellDamage * shells;
        events.push({ type: 'sillyHit', kind, targetId: target.id, damage, x, y, ...ifQuick(power) });
        events.push(...this.takeHit(target.id, damage, { vx, vy, x, y }, by));
      }
      if (ended) events.push({ type: 'sillyEnded', kind, ...ended, ...ifQuick(power) });
    });
  }

  /** Moves silly shots one step, and drops the ones that have ended. */
  private flySillies(shots: SillyShot[], dt: number, home: { x: number; y: number } | null, told: (shot: SillyShot, hits: SillyHit[], ended: { x: number; y: number } | null) => void): void {
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]!;
      const { hits, ended } = SILLY[shot.kind].fly(shot, { world: this.world, targets: this.targets(), dt, gravityShare: this.gravityShare, home });
      if (ended) shots.splice(i, 1);
      told(shot, hits, ended);
    }
  }

  private fireBeam(muzzle: Muzzle, events: ExploreEvent[]): void {
    const way = { vx: Math.cos(muzzle.angle), vy: Math.sin(muzzle.angle) };
    const stops = ({ id }: Target) => id === SHIELD_ID || this.robots.shieldStops(id, way);
    const { beam, hits } = shine(muzzle, this.world, this.targets(), stops);
    const told = hits.map(({ target, shells, x, y }) => ({ targetId: target.id, damage: target.shellDamage * shells, x, y }));
    events.push({ type: 'beamFired', ...beam, ...ifQuick(muzzle.power), hits: told });
    for (const { targetId, damage, x, y } of told) events.push(...this.takeHit(targetId, damage, { ...way, x, y }, { weapon: 'laser' }));
  }

  private moveMissiles(dt: number, events: ExploreEvent[]): void {
    for (const burst of this.fly(this.missiles, dt)) {
      const { x, y, armed, power, hits } = burst;
      const told = hits.map(({ target, shells }) => ({ targetId: target.id, damage: target.shellDamage * shells, x: target.x, y: target.y }));
      events.push({ type: 'rocketBurst', x, y, armed, ...ifQuick(power), hits: told });
      hits.forEach(({ vx, vy }, i) => events.push(...this.takeHit(told[i]!.targetId, told[i]!.damage, { vx, vy, x, y }, { weapon: 'launcher' })));
    }
  }

  /** Moves rockets one step, and takes out the ones that burst. */
  private fly(missiles: Missile[], dt: number): Burst[] {
    const bursts: Burst[] = [];
    for (let i = missiles.length - 1; i >= 0; i--) {
      const burst = flyMissile(missiles[i]!, dt, this.world, this.targets());
      if (!burst) continue;
      missiles.splice(i, 1);
      bursts.push(burst);
    }
    return bursts;
  }

  /** The claw picks up a small robot or a rock, or throws what it holds. A crumpled robot is a hit like any other, so it counts whoever runs the robots. */
  private grab(dt: number, down: boolean, events: ExploreEvent[]): void {
    const claw = this.car.clawAt();
    if (!this.grabber || !claw) return;
    const ground = groundBelow(this.world, claw.x, claw.y, GRAB.rockWithin);
    const standing = new Map(this.robots.robots.map((robot) => [robot.id, robot.kind]));
    const targets = this.inTheOpen();
    const small = targets.filter(({ id }) => GRAB.small.includes(standing.get(id)!));
    const { events: grabbed, crumpled, thrown } = this.grabber.step(dt, down, {
      claw, small, targets, groundBelow: ground === null ? null : claw.y - ground, gravityShare: this.shellGravity / SHELL_GRAVITY,
    });
    events.push(...grabbed);
    if (crumpled) events.push(...this.takeHit(crumpled, GRAB.crumple));
    if (thrown) this.shells.push(thrown);
  }

  private gravityOf(shell: Shell): number {
    return shell.rock ? (GRAB.gravity * this.shellGravity) / SHELL_GRAVITY : this.shellGravity;
  }

  private moveShells(dt: number, events: ExploreEvent[]): void {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const shell = this.shells[i]!;
      const outcome = moveShell(shell, dt, this.world, this.targets(), this.gravityOf(shell));
      if (outcome.type === 'flying') continue;
      this.shells.splice(i, 1);
      if (outcome.type === 'hit') {
        const { target, x, y } = outcome;
        const damage = target.shellDamage * (shell.rock ? GRAB.shells : (shell.power ?? 1));
        events.push({ type: 'shellHit', targetId: target.id, damage, x, y });
        // Which way it was going matters: Blockhead's shield only covers its front.
        events.push(...this.takeHit(target.id, damage, { vx: shell.vx, vy: shell.vy, x, y }));
      } else {
        events.push({ type: 'shellLanded', x: outcome.x, y: outcome.y });
      }
    }
  }

  /** A hit on a robot or the boss, from this car or another player's. A shell says which way it was going. */
  takeHit(id: string, damage: number, shell?: { vx: number; vy: number; x: number; y: number }, by?: HitBy): ExploreEvent[] {
    if (this.boss && (id === SHIELD_ID || id === CORE_ID)) return this.boss.hit(id, damage);
    return this.twist?.hit?.(id, damage) ?? this.hazards.hitLog(id) ?? this.marbles.hit(id) ?? this.signals.hit(id) ?? this.robots.hit(id, damage, shell, by);
  }

  /** My own marbles. What they do to a robot goes the way of a shell's hit, so it counts whoever runs the robots. */
  private rollMarbles(dt: number, events: ExploreEvent[]): void {
    const shut = this.fences.fences.filter((fence) => !fence.open).map((fence) => fence.fight.x);
    const { events: rolled, hits } = this.marbles.step(dt, this.prey(events), this.robots.robots, shut);
    events.push(...rolled);
    // As if from straight above: a Blockhead's shield only covers its front.
    for (const { robotId, damage, x, y } of hits) events.push(...this.robots.hit(robotId, damage, { vx: 0, vy: -1, x, y }));
  }

  private drill(dt: number, events: ExploreEvent[]): void {
    const rockIds = new Set(this.car.drillTouching().filter((tag) => tag.kind === 'prop' && tag.id).map((tag) => tag.id!));
    for (const id of rockIds) {
      if (this.level.drillRock(id, dt)) events.push({ type: 'rockSmashed', id });
    }
  }

  /** The saw blade goes through logs and vines like butter. The robots feel it in their own step. */
  private saw(events: ExploreEvent[]): void {
    const blade = this.car.hasSaw ? this.car.drillBox() : null;
    if (!blade) return;
    const cut = this.vines.saw(blade);
    if (cut.length) this.health.heal(VINE.heals * cut.length);
    events.push(...this.hazards.saw(blade), ...cut);
  }

  /** Chest rule 2: touching a chest you haven't opened opens it. Once only. */
  private touchChests(events: ExploreEvent[]): void {
    const { x, y } = this.car.at();
    for (const chest of this.data.chests) {
      if (this.openedChests.has(chest.id)) continue;
      const above = y - chest.y;
      const level = chest.sky ? Math.abs(above - CHEST_MIDDLE) < SKY_CHEST_REACH_Y : above >= 0 && above <= CHEST_REACH_ABOVE;
      if (Math.abs(x - chest.x) < CHEST_REACH_X && level) {
        this.openedChests.add(chest.id);
        events.push({ type: 'chestTouched', id: chest.id });
      }
    }
  }

  /**
   * A cache opens as a chest does. What's in it is for the server to say.
   *
   * A blue one opens for whoever goes by over it, however high. Ammunition
   * isn't a thing to hunt for, and at a chest's reach a helicopter flew over
   * every one, unless it was all but landed.
   */
  private touchCaches(events: ExploreEvent[]): void {
    const { x, y } = this.car.at();
    for (const { id, x: cacheX, y: cacheY, ammo } of this.data.caches) {
      if (this.openedCaches.has(id) || Math.abs(x - cacheX) >= CHEST_REACH_X || y < cacheY) continue;
      if (ammo ? !sameStorey(this.data.tower, y, cacheY) : y > cacheY + CHEST_REACH_ABOVE) continue;
      this.openedCaches.add(id);
      events.push({ type: 'cacheTouched', id });
    }
  }

  private passCheckpoints(events: ExploreEvent[]): void {
    const { x, y } = this.car.at();
    const checkpoints = this.data.checkpoints;
    for (let i = this.checkpointIndex + 1; i < checkpoints.length; i++) {
      const checkpoint = checkpoints[i]!;
      const crossing = x >= checkpoint.x && x < checkpoint.x + CHECKPOINT_STRETCH;
      if (crossing && y > checkpoint.y - CHECKPOINT_BELOW_Y && sameStorey(this.data.tower, y, checkpoint.y)) {
        this.checkpointIndex = i;
        // A new flag fills the health bar: with no healing over time, it's
        // what keeps one bad fight from spoiling the rest of a long level.
        this.health.heal(MAX_HEALTH);
        for (const gadget of this.gadgets) gadget.flag?.();
        events.push({ type: 'checkpoint', index: i });
      }
    }
  }

  /**
   * Reaching the gate finishes the level. Snapjaw stands across the road in
   * front of it, so getting here means it was beaten. Happens once per run.
   */
  private reachGate(events: ExploreEvent[]): void {
    const { gate } = this.data;
    if (this.done || !gate) return;
    const { x, y } = this.car.at();
    if (x >= gate.x - GATE_REACH_X && y > gate.y - CHECKPOINT_BELOW_Y) {
      this.done = true;
      events.push({ type: 'levelFinished' });
    }
  }

  /**
   * Sinking pits (LEVELS.md, Dusty Dunes) swallow a car that stays in them.
   * Keep driving and you're out long before. A swallowed car just comes back
   * at the last checkpoint, as after the "Stuck?" button: no wreck, no waiting.
   */
  private sink(dt: number, events: ExploreEvent[]): void {
    this.sinkTime = this.car.inSinkingSand() ? this.sinkTime + dt : Math.max(0, this.sinkTime - UNSINK_RATE * dt);
    if (this.sinkTime < SINK_SECONDS) return;
    events.push({ type: 'sunk' }, this.respawn());
  }

  /** The wind carries the car along, if it is in a gust; so does the water. */
  private blow(dt: number): void {
    const { x, y } = this.car.at();
    const wind = this.gusts.step(dt, x, y);
    if (wind) this.car.blow(wind);
    const water = this.sea.push(this.movers.time, x, y, this.steer !== 0);
    if (water) this.car.swim(water);
  }

  /**
   * Cloud Islands: missing an island drops you into the sea of cloud, and
   * puts you straight back at the last flag. No wreck, no waiting.
   */
  private fallIntoClouds(events: ExploreEvent[]): void {
    const { cloudSeaY } = this.data;
    if (cloudSeaY === undefined || this.car.at().y > cloudSeaY) return;
    events.push({ type: 'fell' }, this.respawn());
  }

  /** Whispering Woods' rivers do the same. */
  private fallIntoWater(events: ExploreEvent[]): void {
    const { x, y } = this.car.at();
    const pool = this.data.water?.find(({ from, to }) => x > from && x < to);
    if (!pool || y > pool.y || this.gadgets.some((gadget) => gadget.floats?.())) return;
    events.push({ type: 'splashed', x, y: pool.y }, this.respawn());
  }

  /** Between two trains, or off a tower: the same again. */
  private dropOff(events: ExploreEvent[]): void {
    const { x, y } = this.car.at();
    const drop = this.data.drops?.find((d) => x > d.from && x < d.to && y < d.y && y > (d.low ?? -Infinity));
    if (drop) events.push({ type: 'dropped', x, y }, this.respawn());
  }

  /**
   * A wheel hanging off the back of a train for a second is a fall too.
   * Lying on its belly a car can't drive, and it would jam at the next station.
   * The same between the Robot Factory's belts.
   */
  private hangOffATrain(dt: number, events: ExploreEvent[]): void {
    if (!this.data.railways && !this.data.factory) return;
    const { x, y, wheels } = this.car.pose();
    const hanging = wheels.some((wheel) => this.data.drops?.some((d) => wheel.x > d.from && wheel.x < d.to + HANG_PAST_M && wheel.y < d.y + HANG_ABOVE_M));
    this.hangingTime = hanging ? this.hangingTime + dt : 0;
    if (this.hangingTime >= HANG_SECONDS) events.push({ type: 'dropped', x, y }, this.respawn());
  }

  /** The dangers that keep to the shared clock. One of them may wreck the car, and then the rest leave it be. */
  private meetDangers(dt: number, events: ExploreEvent[]): void {
    const { time } = this.movers;
    for (const danger of [this.signals, this.sea, this.wreckingBalls]) {
      if (!this.wrecked) events.push(...danger.step(dt, time, this.prey(events)));
    }
  }

  /**
   * What the shared clock says, seconds: the trains and lifts keep to it, so
   * they're in the same place on every screen. After a long sleep they're
   * somewhere else altogether, and whoever was riding one is put back at the flag.
   */
  keepTime(sharedSeconds: number): ExploreEvent[] {
    const { x, y } = this.car.at();
    const riding = !this.wrecked && this.movers.under(x, y) !== null;
    return this.movers.follow(sharedSeconds) && riding ? [this.backToCheckpoint()] : [];
  }

  /** Everyone whose weight a bridge might feel. Another player's own weight isn't known, so an ordinary car's does. */
  private weights(): Load[] {
    const others = this.partners.filter((p) => p.alive()).map(({ x, y }) => ({ x, y, massKg: ORDINARY_CAR_KG }));
    if (this.wrecked) return others;
    const { x, y } = this.car.at();
    return [{ x, y, massKg: this.car.totalMass() }, ...others];
  }

  /** Pillars crack under any player's car. */
  private crumble(dt: number, events: ExploreEvent[]): void {
    events.push(...this.pillars.step(dt, [this.car.at(), ...this.partners.filter((p) => p.alive())]));
  }

  /** Touching the lava: straight back at the last flag, as with the clouds. */
  private riseLava(dt: number, events: ExploreEvent[]): void {
    const flows = this.lava.step(dt, this.car.at());
    events.push(...flows);
    if (flows.some((e) => e.type === 'lavaTouched')) events.push(this.respawn());
  }

  private watchForStuck(controls: Controls): void {
    const { x, y } = this.car.at();
    // Held up by a fence isn't stuck: there's a fight to finish.
    const atFence = controls.right && this.fences.holdingUp(x, y) !== null;
    const pushing = (controls.left || controls.right) && !atFence;
    if (!pushing || Math.abs(x - this.stuckSince.x) >= STUCK_DISTANCE) this.resetStuck();
  }

  private resetStuck(): void {
    this.stuckSince = { x: this.car.at().x, time: this.time };
  }
}

/** The level's own numbers over the usual ones. It looks the rest up live, so the debug sliders still work. */
function tuningFor(usual: Tuning, data: LevelData): Tuning {
  return data.physics ? Object.assign(Object.create(usual) as Tuning, data.physics) : usual;
}

function clampIndex(level: LevelData, index: number): number {
  return Math.max(0, Math.min(level.checkpoints.length - 1, Math.floor(index)));
}
