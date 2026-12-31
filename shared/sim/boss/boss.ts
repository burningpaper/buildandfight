/**
 * A boss (spec §8), as a state machine with no screen code. Which boss is on
 * its data sheet (spec.ts); what follows is Clankosaurus, the first.
 *
 * To beat it: break the shield over its chest, with shells or, much faster, a
 * drill at its front leg. The core is open for 8 seconds, and shells on it
 * hurt. Then the shield closes, and it starts again.
 *
 * It does one attack at a time. Each begins with a warning of a second or
 * more, and a rest follows. Close by it stomps, or turns its back and swings
 * its tail; further off it spits scrap, leaps at them, or charges the whole
 * arena. A charge ends in the wall: it's stunned, and its shield is knocked
 * open. Between attacks it paces. At half health it roars, once, for robots.
 *
 * Whenever its shield is up again it mends some of what it just lost, so
 * hits count for most when they keep coming.
 *
 * Which attack comes next depends only on what it has done so far and how far
 * off the player is, so every fight can be replayed in a test.
 *
 * With more than one player, one device runs it, the one that runs the robots. On the
 * others it only follows: it does as it's told, and its hits are sent off as
 * claims. Whoever runs it, each device decides whether its own car is hit, so
 * what you dodged on your screen stays dodged.
 */
import { Box as PlanckBox, Vec2, type Body, type World } from 'planck';
import type { LevelBoss } from '../../level/types.ts';
import type { Difficulty } from '../../difficulty.ts';
import { forPlayers } from '../howMany.ts';
import { BOSS_STRENGTH, strengthOf } from '../strength.ts';
import type { Target } from '../turrets.ts';
import { CATEGORY, type FixtureTag } from '../physicsWorld.ts';
import { carBox, overlaps } from '../robots/boxes.ts';
import type { Box, Claim, Prey } from '../robots/types.ts';
import { flightSeconds, moveLumps, throwLumps, type Lump, type LumpLanding } from './lumps.ts';
import { BOSS, type BossAttack } from './numbers.ts';
import { BOSS_SPECS, CLANKOSAURUS, type BossSpec } from './spec.ts';

export type BossPhase = 'resting' | 'warning' | 'attacking' | 'stunned' | 'defeated';

/** Everything that changes about it: what one device tells another, and what the screen draws. */
export interface BossState {
  phase: BossPhase;
  /** The attack it is warning of or doing. */
  attack: BossAttack | null;
  /** Seconds in this phase; while resting, seconds until the next attack. */
  timer: number;
  x: number;
  /** How far its feet are off the floor: only in a leap. */
  y: number;
  facing: 1 | -1;
  /** Charging or pacing, m/s. */
  speed: number;
  health: number;
  maxHealth: number;
  shield: number;
  /** Seconds the core stays open; 0 while the shield is up. */
  openFor: number;
  /** Where its scrap, or its leap, will come down. */
  aim: { x: number; y: number } | null;
  /** Where the stomp's shockwave has got to, and which way it runs. */
  wave: { x: number; from: number; direction: 1 | -1 } | null;
  /** Health the core has lost since it opened: enough, and the shield slams shut. */
  lostThisOpening: number;
  /** The health it can mend back to, and how long its shield has been up since the core was last open. */
  mendTo: number;
  covered: number;
  /** How many attacks it has begun: picks the next one. */
  attacks: number;
  roared: boolean;
}

export type BossEvent =
  | { type: 'bossWarning'; attack: BossAttack }
  | { type: 'bossStomped'; x: number }
  | { type: 'bossSpat'; lumps: Lump[] }
  | { type: 'bossLanded'; x: number }
  | { type: 'bossSwept'; x: number }
  | { type: 'bossSnapped'; x: number }
  | { type: 'bossFlamed'; x: number }
  | { type: 'bossCrashed'; x: number }
  | { type: 'bossRoared' }
  | { type: 'bossHurt'; part: 'shield' | 'core'; x: number; y: number }
  | { type: 'shieldBroke'; x: number; y: number }
  | { type: 'shieldClosed' }
  | { type: 'bossDefeated'; x: number }
  | LumpLanding;

/** The same boss, with less of it and longer rests, for Easy and Medium. */
export function specFor(spec: BossSpec, difficulty: Difficulty): BossSpec {
  const { health, rest } = BOSS_STRENGTH[difficulty];
  return { ...spec, health: spec.health * health, shieldHealth: spec.shieldHealth * health, rest: spec.rest * rest, angryRest: spec.angryRest * rest };
}

/** The shield at its strongest: tougher against more players, like its health, which says how many it was last fighting. */
export const fullShield = (state: BossState, spec: BossSpec = CLANKOSAURUS): number => {
  const players = spec.togetherHealth.filter((times) => state.maxHealth > spec.health * times - 0.01).length;
  return spec.shieldHealth * forPlayers(spec.togetherShield, players);
};

/**
 * How many lumps its next throw is: more once it's angry, but not at
 * something up high, where they'd all pass through the same spot. The arena's
 * floor is at 0.
 */
export const lumpsInSpit = (state: BossState, spec: BossSpec = CLANKOSAURUS): number => {
  const angry = state.health <= state.maxHealth / 2;
  return angry && (state.aim?.y ?? 0) <= spec.body.height ? spec.spit.moreLumps : spec.spit.lumps;
};

/** Winning health back right now. */
export const isMending = (state: BossState): boolean =>
  state.phase !== 'defeated' && state.openFor <= 0 && state.covered >= BOSS.mendAfter && state.health < state.mendTo;

export const SHIELD_ID = 'boss-shield';
export const CORE_ID = 'boss-core';

/** Following: how fast it glides to where it was last said to be (1/s), and the most it will glide before it just jumps, metres. */
const GLIDE_PER_S = 14;
const JUMP_M = 4;
/** A car whose middle is this close to its body, or closer, isn't beside the boss but inside it, metres. */
const INSIDE_M = 0.6;

export class Boss {
  /** Which boss it is. */
  readonly spec: BossSpec;
  readonly state: BossState;
  readonly lumps: Lump[] = [];
  /** Following: hits by this device's car, waiting to be sent to the device that runs the boss. */
  readonly claims: Claim[] = [];
  /** False when another device runs the boss, and this one only shows what it says. */
  private leading = true;
  /** Following: where it was last said to be, moving on as it would. */
  private goalX: number;
  private goalY = 0;
  /** Where it's pacing to, once it has picked somewhere. */
  private paceTo: number | null = null;
  /** How many spots it has paced to: picks the next. */
  private paces = 0;
  private leapFrom = 0;
  private volleysLeft = 0;
  private readonly solid: Body;
  /** Players this attack has already hit: once each is enough. */
  private readonly struck = new Set<string>();
  private events: BossEvent[] = [];

  constructor(
    private readonly world: World,
    private readonly place: LevelBoss,
    /** Called once, when it roars for help. */
    private readonly callRobots: () => void,
    /** The share of its health it starts with: what an earlier go at it left. */
    healthLeft = 1,
    private readonly difficulty: Difficulty = 'hard',
  ) {
    this.spec = specFor(BOSS_SPECS[place.kind], difficulty);
    const health = this.spec.health * healthLeft;
    this.state = {
      phase: 'resting', attack: null, timer: this.spec.firstRest, x: place.x, y: 0, facing: -1, speed: 0,
      health, maxHealth: this.spec.health, shield: this.spec.shieldHealth, openFor: 0, lostThisOpening: 0, mendTo: health, covered: 0,
      aim: null, wave: null, attacks: 0, roared: false,
    };
    this.goalX = place.x;
    this.solid = this.addSolid();
  }

  get defeated(): boolean {
    return this.state.phase === 'defeated';
  }

  /** The share of its health it still has: the next go at it starts from there. */
  get healthLeft(): number {
    return Math.min(1, this.state.health / this.state.maxHealth);
  }

  /** Below half health: its eye glows brighter and it rests less. */
  get angry(): boolean {
    return this.state.health <= this.state.maxHealth / 2;
  }

  /** The middle of its core, in the world. */
  get corePoint(): { x: number; y: number } {
    const { ahead, up } = this.spec.core;
    return this.point({ ahead, up: this.state.openFor > 0 ? up - this.spec.slump : up });
  }

  /** The middle of its shield, or tyre. */
  get shieldPoint(): { x: number; y: number } {
    return this.point(this.spec.shieldAt);
  }

  /** What the cannon aims at: the shield, or the core while it's open. */
  targets(): Target[] {
    if (this.defeated) return [];
    const open = this.state.openFor > 0;
    return [{
      id: open ? CORE_ID : SHIELD_ID,
      ...(open ? this.corePoint : this.shieldPoint),
      radius: open ? this.spec.core.radius : this.spec.shieldAt.radius,
      shellDamage: open ? this.spec.shellOnCore : this.spec.shellOnShield,
    }];
  }

  /** A shell hit, here or on another device. A late hit on a core that has closed does nothing. */
  hit(id: string, damage: number): BossEvent[] {
    this.events = [];
    if (!this.leading) {
      this.claims.push({ id, damage, shell: null });
      return [];
    }
    if (id === CORE_ID) this.hurtCore(damage);
    else if (id === SHIELD_ID) this.hurtShield(damage);
    return this.events;
  }

  /** One step. `preys` holds every player in the arena, wrecked or not. */
  step(dt: number, cars: readonly Prey[]): BossEvent[] {
    const times = strengthOf(this.difficulty, cars.length).bossDamage;
    const preys = times === 1 ? cars : cars.map((car): Prey => ({ ...car, hurt: (attack) => car.hurt({ ...attack, amount: attack.amount * times }) }));
    this.events = [];
    this.events.push(...moveLumps(this.lumps, dt, this.world, preys, this.spec.spit.damage));
    if (this.defeated) return this.events;
    if (!this.leading) {
      this.followStep(dt, preys);
      return this.events;
    }
    this.toughenFor(preys.length);
    this.tickShield(dt);
    this.mend(dt);
    this.act(dt, preys);
    this.moveWave(dt, preys);
    this.drill(dt, preys);
    this.settleSolid(preys);
    return this.events;
  }

  /**
   * A player is coming back. If nobody else is fighting, it goes home and
   * takes a breath first. Its damage stays: trying again always helps.
   */
  playerReturns(someoneFighting: boolean): void {
    // It may be standing on the flag. It turns solid again once nobody is in the way (settleSolid).
    this.solid.setActive(false);
    if (this.defeated || someoneFighting || !this.leading) return;
    this.lumps.length = 0;
    Object.assign(this.state, { phase: 'resting', attack: null, timer: this.spec.firstRest, x: this.place.x, y: 0, facing: -1, speed: 0, aim: null, wave: null });
    this.paceTo = null;
  }

  // ---------------------------------------------------------------- shared with another device

  /** This device runs the boss from now on, from wherever it is. */
  lead(): void {
    if (this.leading) return;
    this.leading = true;
    this.claims.length = 0;
    this.state.x = this.goalX;
    this.state.y = this.goalY;
    this.leapFrom = this.goalX;
    this.volleysLeft = 0;
    this.paceTo = null;
  }

  /** Another device runs the boss from now on. `latest` is the last it said, if anything. */
  follow(latest: BossState | null): void {
    this.leading = false;
    this.goalX = this.state.x;
    this.goalY = this.state.y;
    if (latest) this.hear(latest);
  }

  /** How it is, from the device that runs it (or from the server, before taking over). */
  hear(latest: BossState): void {
    // Beaten here stays beaten, if I run it.
    if (this.leading && this.defeated) return;
    if (latest.attacks !== this.state.attacks) this.struck.clear();
    const { x, y } = this.state;
    Object.assign(this.state, latest);
    this.goalX = latest.x;
    this.goalY = latest.y;
    if (!this.leading && Math.abs(latest.x - x) < JUMP_M) Object.assign(this.state, { x, y });
    if (this.defeated) this.fall();
  }

  /** It spat scrap over there: the lumps fly here too. */
  addLumps(lumps: readonly Lump[]): void {
    if (!this.defeated) this.lumps.push(...lumps.map((lump) => ({ ...lump })));
  }

  /** A step on the device that only follows: it carries on with what it was last said to be doing. */
  private followStep(dt: number, preys: readonly Prey[]): void {
    const { state } = this;
    state.timer = state.phase === 'resting' ? Math.max(0, state.timer - dt) : state.timer + dt;
    // Only the device that runs it closes the shield.
    if (state.openFor > 0) state.openFor = Math.max(0.01, state.openFor - dt);
    this.moveGoal(dt);
    state.x += (this.goalX - state.x) * (1 - Math.exp(-dt * GLIDE_PER_S));
    state.y += (this.goalY - state.y) * (1 - Math.exp(-dt * GLIDE_PER_S));
    if (Math.abs(this.goalX - state.x) < 0.01) state.x = this.goalX;
    if (state.phase === 'attacking' && state.attack === 'pounce') this.crush(preys);
    if (state.phase === 'attacking' && state.attack === 'sweep') this.swingTail(preys);
    if (state.phase === 'attacking' && state.attack === 'snap') this.bite(preys);
    if (state.phase === 'attacking' && state.attack === 'flame') this.burn(preys);
    if (state.phase === 'attacking' && state.attack === 'charge') this.strikeBox(this.bodyBox(), preys, this.spec.charge, state.facing);
    this.moveWave(dt, preys);
    this.drill(dt, preys);
    this.settleSolid(preys);
  }

  /** Between one word from the other device and the next, it keeps running, or flying. */
  private moveGoal(dt: number): void {
    const { state, place } = this;
    if (state.phase === 'attacking' && state.attack === 'charge') {
      this.goalX = Math.max(place.chargeTo, Math.min(place.chargeBackTo, this.goalX + state.facing * state.speed * dt));
    } else if (state.phase === 'attacking' && state.attack === 'pounce' && state.aim) {
      const left = Math.max(dt, this.spec.pounce.seconds - state.timer);
      const t = Math.min(1, state.timer / this.spec.pounce.seconds);
      this.goalX += (state.aim.x - this.goalX) * Math.min(1, dt / left);
      this.goalY = 4 * this.spec.pounce.height * t * (1 - t);
    }
  }

  // ---------------------------------------------------------------- what it does

  private act(dt: number, preys: readonly Prey[]): void {
    const { state } = this;
    const target = this.nearest(preys);
    switch (state.phase) {
      case 'resting':
        if (!target) return;
        this.face(target.x);
        this.pace(dt, preys);
        state.timer -= dt;
        if (state.timer <= 0) this.warn(this.choose(target), target);
        return;
      case 'warning':
        state.timer += dt;
        if (target) this.keepAim(target);
        if (state.timer >= this.warningFor(state.attack!)) this.strike();
        return;
      case 'attacking':
        state.timer += dt;
        if (state.attack === 'sweep') this.sweep(preys);
        else if (state.attack === 'pounce') this.leap(preys);
        else if (state.attack === 'snap') this.snap(preys);
        else if (state.attack === 'flame') this.flame(preys);
        else this.charge(dt, preys);
        return;
      case 'stunned':
        state.timer += dt;
        if (state.timer >= this.spec.charge.stunSeconds) this.rest();
    }
  }

  /** The stretch of flat ground nearest to x. */
  private flatNear(x: number): readonly [number, number] {
    const off = ([from, to]: readonly [number, number]) => Math.max(from - x, 0, x - to);
    return this.place.flats.reduce((best, flat) => (off(flat) < off(best) ? flat : best));
  }

  /** Walks to its next spot, and the one after that, on whichever side of the dip it is. */
  private pace(dt: number, preys: readonly Prey[]): void {
    const { state } = this;
    const [from, to] = this.flatNear(state.x);
    // He drives in under anyone hovering, to breathe fire at them.
    const over = this.spec.flame && preys.find((prey) => prey.alive() && this.isOverhead(prey));
    if (over) this.paceTo = Math.max(from, Math.min(to, over.x));
    this.paceTo ??= from + (to - from) * this.spec.pace.spots[this.paces % this.spec.pace.spots.length]!;
    const left = this.paceTo - state.x;
    const speed = this.spec.pace.speed * (state.openFor > 0 ? this.spec.limp : 1);
    const next = state.x + Math.sign(left) * Math.min(Math.abs(left), speed * dt);
    // It stops short of a car in its way.
    const blocked = this.isOnCar(this.bodyBox(next), preys) && !this.isOnCar(this.bodyBox(), preys);
    state.speed = Math.abs(left) > 0.01 && !blocked ? speed : 0;
    if (blocked) return;
    state.x = next;
    if (state.speed > 0) return;
    this.paces++;
    this.paceTo = null;
  }

  /** While it warns, it keeps its aim on where they'll be; just before it strikes, it stops. */
  private keepAim(target: Prey): void {
    const { state } = this;
    const { attack } = state;
    if (attack !== 'spit' && attack !== 'pounce') return;
    const left = this.warningFor(attack) - state.timer;
    if (left < (attack === 'spit' ? this.spec.spit.lockSeconds : this.spec.pounce.lockSeconds)) return;
    this.takeAim(attack, target, left);
  }

  private takeAim(attack: 'spit' | 'pounce', target: Prey, wait: number): void {
    const { state, place } = this;
    const flight = attack === 'spit' ? flightSeconds(this.point(this.spec.mouth), target) : this.spec.pounce.seconds;
    const ahead = Math.max(place.chargeTo - 2, Math.min(place.chargeBackTo + 2, target.x + target.vx * (wait + flight)));
    if (attack === 'spit') {
      state.aim = { x: ahead, y: target.y };
      return;
    }
    state.aim = { x: this.landingNear(ahead), y: 0 };
  }

  /** The nearest place to x that it can come down on. */
  private landingNear(x: number): number {
    const [from, to] = this.flatNear(x);
    return Math.max(from, Math.min(to, x));
  }

  private choose(target: Prey): BossAttack {
    const { state } = this;
    const { spec } = this;
    if (spec.roars && this.angry && !state.roared) return 'roar';
    const pick = (list: readonly BossAttack[]) => list[state.attacks % list.length]!;
    const away = Math.abs(target.x - state.x);
    if (this.isOverhead(target)) {
      // Fire only goes straight up. From too far off he jumps across to get under them, if there's anywhere to land.
      if (!spec.flame || away <= spec.flame.reach + 1) return pick(spec.above);
      const closer = Math.abs(this.landingNear(target.x) - state.x) > JUMP_M;
      return closer && state.openFor === 0 ? pick(['spit', 'pounce']) : 'spit';
    }
    const open = state.openFor > 0;
    if (away < spec.nearM) return pick((open && spec.nearWhenOpen) || spec.near);
    return pick((open && spec.farWhenOpen) || spec.far);
  }

  private isOverhead(target: Prey): boolean {
    return target.y > this.spec.body.height;
  }

  private warn(attack: BossAttack, target: Prey): void {
    this.enter('warning');
    this.state.attack = attack;
    this.state.attacks++;
    this.state.speed = 0;
    this.paceTo = null;
    if (attack === 'spit') this.volleysLeft = this.isOverhead(target) ? 1 : this.spec.spit.volleys;
    if (attack === 'spit' || attack === 'pounce') this.takeAim(attack, target, this.warningFor(attack));
    // To swing its tail at you, or throw dirt off its back wheels, it turns its back.
    if (attack === 'sweep' || (attack === 'spit' && this.spec.throwsBackwards)) this.state.facing = this.state.facing === 1 ? -1 : 1;
    this.events.push({ type: 'bossWarning', attack });
  }

  private strike(): void {
    const { state } = this;
    this.struck.clear();
    if (state.attack === 'stomp') {
      const from = state.x + state.facing * this.spec.body.ahead;
      state.wave = { x: from, from, direction: state.facing };
      this.events.push({ type: 'bossStomped', x: from });
      return this.rest();
    }
    if (state.attack === 'spit') {
      const lumps = throwLumps(this.point(this.spec.mouth), state.aim!, lumpsInSpit(state, this.spec));
      this.lumps.push(...lumps);
      this.events.push({ type: 'bossSpat', lumps: lumps.map((lump) => ({ ...lump })) });
      this.volleysLeft--;
      if (this.volleysLeft > 0) {
        // Its jaw stays open: straight on to the next, aimed afresh.
        state.timer = this.warningFor('spit') - this.spec.spit.againSeconds;
        return;
      }
      state.aim = null;
      return this.rest();
    }
    if (state.attack === 'roar') {
      state.roared = true;
      this.callRobots();
      this.events.push({ type: 'bossRoared' });
      return this.rest();
    }
    const attack = state.attack;
    this.enter('attacking');
    state.attack = attack;
    state.speed = 0;
    this.leapFrom = state.x;
    if (attack === 'sweep') this.events.push({ type: 'bossSwept', x: state.x });
    if (attack === 'snap') this.events.push({ type: 'bossSnapped', x: state.x + state.facing * this.spec.body.ahead });
    if (attack === 'flame') this.events.push({ type: 'bossFlamed', x: state.x });
  }

  private sweep(preys: readonly Prey[]): void {
    const { state } = this;
    this.swingTail(preys);
    if (state.timer < this.spec.sweep.seconds) return;
    state.facing = state.facing === 1 ? -1 : 1;
    this.rest();
  }

  /** Out behind it, further as the swing goes on. */
  private swingTail(preys: readonly Prey[]): void {
    const { state } = this;
    const behind = -state.facing;
    const reach = state.x + behind * this.spec.sweep.reach * Math.min(1, (state.timer / this.spec.sweep.seconds) * 2);
    this.strikeBox({ minX: Math.min(state.x, reach), maxX: Math.max(state.x, reach), minY: this.place.y + 0.1, maxY: this.place.y + this.spec.sweep.height }, preys, this.spec.sweep, behind);
  }

  private snap(preys: readonly Prey[]): void {
    this.bite(preys);
    if (this.state.timer >= this.spec.snap!.seconds) this.rest();
  }

  /** Its jaw, shooting out in front. */
  private bite(preys: readonly Prey[]): void {
    const { snap, body } = this.spec;
    if (!snap) return;
    const { x, facing } = this.state;
    const reach = x + facing * (body.ahead + snap.reach);
    this.strikeBox({ minX: Math.min(x, reach), maxX: Math.max(x, reach), minY: this.place.y + 0.1, maxY: this.place.y + snap.height }, preys, snap, facing);
  }

  private flame(preys: readonly Prey[]): void {
    this.burn(preys);
    if (this.state.timer >= this.spec.flame!.seconds) this.rest();
  }

  /** Fire out of its exhausts, as high as anyone can fly. It blows them off to whichever side they're on. */
  private burn(preys: readonly Prey[]): void {
    const { flame } = this.spec;
    if (!flame) return;
    const { x } = this.state;
    const box = { minX: x - flame.reach, maxX: x + flame.reach, minY: this.place.y + flame.from, maxY: this.place.y + 40 };
    for (const prey of preys) this.strikeBox(box, [prey], flame, prey.x < x ? -1 : 1);
  }

  /** Up in an arc, and down where it aimed. Landing sends a shockwave towards the nearest player. */
  private leap(preys: readonly Prey[]): void {
    const { state } = this;
    const t = Math.min(1, state.timer / this.spec.pounce.seconds);
    state.x = this.leapFrom + (state.aim!.x - this.leapFrom) * t;
    state.y = 4 * this.spec.pounce.height * t * (1 - t);
    this.crush(preys);
    if (t < 1) return;
    const target = this.nearest(preys);
    if (target) this.face(target.x);
    state.aim = null;
    const from = state.x + state.facing * this.spec.body.ahead;
    state.wave = { x: from, from, direction: state.facing };
    this.events.push({ type: 'bossLanded', x: state.x });
    this.rest();
  }

  /** On its way down, it hurts whoever is under it. */
  private crush(preys: readonly Prey[]): void {
    const { state } = this;
    if (state.timer < this.spec.pounce.seconds * 0.6) return;
    this.strikeBox(this.bodyBox(), preys, this.spec.pounce, state.facing);
  }

  private charge(dt: number, preys: readonly Prey[]): void {
    const { state } = this;
    state.speed = Math.min(this.spec.charge.speed, state.speed + this.spec.charge.acceleration * dt);
    state.x += state.facing * state.speed * dt;
    this.strikeBox(this.bodyBox(), preys, this.spec.charge, state.facing);
    const wall = state.facing === -1 ? this.place.chargeTo : this.place.chargeBackTo;
    if ((wall - state.x) * state.facing > 0) return;
    state.x = wall;
    state.speed = 0;
    this.events.push({ type: 'bossCrashed', x: state.x + state.facing * this.spec.body.ahead });
    this.enter('stunned');
    if (state.openFor <= 0) this.breakShield();
    state.openFor = Math.max(state.openFor, this.spec.charge.stunSeconds);
  }

  /** The shockwave runs along the flat ground. A car in the air, or down in the dip, lets it pass. */
  private moveWave(dt: number, preys: readonly Prey[]): void {
    const { wave } = this.state;
    if (!wave) return;
    wave.x += wave.direction * this.spec.stomp.speed * dt;
    const { y } = this.place;
    this.strikeBox({ minX: wave.x - this.spec.stomp.width / 2, maxX: wave.x + this.spec.stomp.width / 2, minY: y, maxY: y + this.spec.stomp.height }, preys, this.spec.stomp, wave.direction);
    if (Math.abs(wave.x - wave.from) >= this.spec.stomp.length) this.state.wave = null;
  }

  /** Hits this device's car if it touches the box, once per attack. The other car's own device sees to that one. */
  private strikeBox(box: Box, preys: readonly Prey[], blow: { damage: number; shove: number; shoveUp: number }, direction: number): void {
    for (const prey of preys) {
      if (prey.remote || !prey.alive() || this.struck.has(prey.id) || !overlaps(box, carBox(prey))) continue;
      this.struck.add(prey.id);
      prey.hurt({ amount: blow.damage, from: { x: this.state.x, y: this.place.y + 1 }, shieldBlocks: false });
      prey.shove(direction * blow.shove, blow.shoveUp);
    }
  }

  private enter(phase: BossPhase): void {
    this.state.phase = phase;
    this.state.attack = null;
    this.state.timer = 0;
  }

  private warningFor(attack: BossAttack): number {
    return this.spec.warning[attack] ?? 1;
  }

  private rest(): void {
    this.enter('resting');
    this.state.timer = this.angry ? this.spec.angryRest : this.spec.rest;
  }

  // ---------------------------------------------------------------- shield and core

  private tickShield(dt: number): void {
    const { state } = this;
    if (state.openFor <= 0) return;
    state.openFor = Math.max(0, state.openFor - dt);
    if (state.openFor <= 0) this.closeShield();
  }

  /** Its shield is up: some of what it lost comes back. */
  private mend(dt: number): void {
    const { state } = this;
    state.covered = state.openFor > 0 ? 0 : state.covered + dt;
    if (!isMending(state)) return;
    state.health = Math.min(state.mendTo, state.health + state.maxHealth * this.spec.mendPerSecond * dt);
  }

  private closeShield(): void {
    this.state.mendTo = this.state.health + this.state.lostThisOpening * this.spec.mendShare;
    this.state.covered = 0;
    this.state.openFor = 0;
    this.state.shield = fullShield(this.state, this.spec);
    this.events.push({ type: 'shieldClosed' });
  }

  private hurtShield(damage: number): void {
    const { state } = this;
    if (this.defeated || state.openFor > 0 || damage <= 0) return;
    state.shield = Math.max(0, state.shield - damage);
    this.events.push({ type: 'bossHurt', part: 'shield', ...this.shieldPoint });
    if (state.shield > 0) return;
    this.breakShield();
    state.openFor = this.spec.coreOpenSeconds;
  }

  private breakShield(): void {
    this.state.shield = 0;
    this.state.lostThisOpening = 0;
    this.events.push({ type: 'shieldBroke', ...this.shieldPoint });
  }

  private hurtCore(damage: number): void {
    const { state } = this;
    if (this.defeated || state.openFor <= 0 || damage <= 0) return;
    state.health = Math.max(0, state.health - damage);
    this.events.push({ type: 'bossHurt', part: 'core', ...this.corePoint });
    state.lostThisOpening += damage;
    if (state.health > 0) {
      if (state.lostThisOpening >= state.maxHealth * this.spec.mostPerOpening) this.closeShield();
      return;
    }
    this.enter('defeated');
    this.fall();
    this.events.push({ type: 'bossDefeated', x: state.x });
  }

  /** Beaten: nothing of it is left in anyone's way. */
  private fall(): void {
    this.state.wave = null;
    this.lumps.length = 0;
    this.solid.setActive(false);
  }

  /** The drill works on its front leg, for as long as it's held there. Another player's device says when theirs does. */
  private drill(dt: number, preys: readonly Prey[]): void {
    const { x, facing } = this.state;
    const ends = [x + facing * this.spec.leg.ahead, x - facing * this.spec.leg.behind];
    const leg = { minX: Math.min(...ends), maxX: Math.max(...ends), minY: this.place.y, maxY: this.place.y + this.spec.leg.height };
    for (const prey of preys) {
      if (prey.remote || !prey.alive() || !prey.drillBox || !overlaps(prey.drillBox, leg)) continue;
      const damage = this.spec.drillPerSecond * dt;
      if (this.leading) this.hurtShield(damage);
      else this.claims.push({ id: SHIELD_ID, damage, shell: null });
    }
  }

  /** Tougher the more players there are. Joining or leaving keeps its share of health. */
  private toughenFor(players: number): void {
    const { state } = this;
    const full = this.spec.health * forPlayers(this.spec.togetherHealth, players);
    if (Math.abs(state.maxHealth - full) < 0.01) return;
    state.health = (state.health / state.maxHealth) * full;
    state.mendTo = (state.mendTo / state.maxHealth) * full;
    const shieldShare = state.shield / fullShield(state, this.spec);
    state.maxHealth = full;
    state.shield = shieldShare * fullShield(state, this.spec);
  }

  // ---------------------------------------------------------------- where it is

  /** A point of its body in the world, whichever way it faces. */
  private point({ ahead, up }: { ahead: number; up: number }): { x: number; y: number } {
    return { x: this.state.x + this.state.facing * ahead, y: this.place.y + this.state.y + up };
  }

  private bodyBox(x = this.state.x): Box {
    const feet = this.place.y + this.state.y;
    return { minX: x - this.spec.body.behind, maxX: x + this.spec.body.ahead, minY: feet + 0.1, maxY: feet + this.spec.height };
  }

  private face(x: number): void {
    if (Math.abs(x - this.state.x) > 0.5) this.state.facing = x > this.state.x ? 1 : -1;
  }

  private nearest(preys: readonly Prey[]): Prey | null {
    const away = (p: Prey) => Math.abs(p.x - this.state.x);
    return preys.filter((p) => p.alive()).reduce<Prey | null>((best, p) => (best && away(best) <= away(p) ? best : p), null);
  }

  private addSolid(): Body {
    const { ahead, behind, height } = this.spec.body;
    const body = this.world.createBody({ type: 'static', position: new Vec2(this.place.x, this.place.y + height / 2) });
    body.createFixture(new PlanckBox((ahead + behind) / 2, height / 2), {
      friction: 0.4,
      filterCategoryBits: CATEGORY.boss,
      userData: { kind: 'boss', id: 'boss' } satisfies FixtureTag,
    });
    return body;
  }

  private isOnCar(box: Box, preys: readonly Prey[]): boolean {
    return preys.some((p) => p.alive() && overlaps(box, carBox(p)));
  }

  /** A car can press against its side, or land on its back, but only get this far in by appearing there. */
  private isInside(preys: readonly Prey[]): boolean {
    const { x } = this.solid.getPosition();
    return preys.some((p) => p.alive() && Math.abs(p.x - x) < this.spec.body.ahead + INSIDE_M && p.y - this.place.y < this.spec.body.height);
  }

  /**
   * On its feet it's solid. Charging or leaping it isn't, so it can't squash a car
   * into the floor, and it never turns solid on top of one.
   */
  private settleSolid(preys: readonly Prey[]): void {
    const { phase, attack, x } = this.state;
    const rushing = phase === 'attacking' && (attack === 'charge' || attack === 'pounce');
    if (rushing || this.defeated) {
      if (this.solid.isActive()) this.solid.setActive(false);
      return;
    }
    // Someone came back at the flag it's standing on: let them out, not down through the floor.
    if (this.solid.isActive() && this.isInside(preys)) this.solid.setActive(false);
    if (this.isOnCar(this.bodyBox(), preys)) return;
    if (this.solid.getPosition().x !== x) this.solid.setPosition(new Vec2(x, this.place.y + this.spec.body.height / 2));
    if (!this.solid.isActive()) this.solid.setActive(true);
  }
}
