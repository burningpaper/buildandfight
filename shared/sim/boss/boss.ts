/**
 * Clankosaurus (spec §8), as a state machine with no screen code.
 *
 * To beat it: break the shield over its chest, with shells or, much faster, a
 * drill at its front leg. The core is open for 8 seconds, and shells on it
 * hurt. Then the shield closes, and it starts again.
 *
 * It does one attack at a time. Each begins with a warning of a second or
 * more, and a rest follows. Close by it stomps, or turns its back and swings
 * its tail; further off it spits scrap, or charges the whole arena. A charge
 * ends in the wall: it's stunned, its shield is knocked open, and then it
 * plods home, harmlessly. At half health it roars, once, for robots.
 *
 * Which attack comes next depends only on what it has done so far and how far
 * off the player is, so every fight can be replayed in a test.
 *
 * With two players, one device runs it, the one that runs the robots. On the
 * other it only follows: it does as it's told, and its hits are sent off as
 * claims. Whoever runs it, each device decides whether its own car is hit, so
 * what you dodged on your screen stays dodged.
 */
import { Box as PlanckBox, Vec2, type Body, type World } from 'planck';
import type { LevelBoss } from '../../level/types.ts';
import type { Target } from '../cannon.ts';
import { CATEGORY, type FixtureTag } from '../physicsWorld.ts';
import { carBox, overlaps } from '../robots/boxes.ts';
import type { Box, Claim, Prey } from '../robots/types.ts';
import { moveLumps, throwLumps, type Lump, type LumpLanding } from './lumps.ts';
import { BOSS, CHARGE, SPIT, STOMP, SWEEP, WARNING, type BossAttack } from './numbers.ts';

export type BossPhase = 'resting' | 'warning' | 'attacking' | 'stunned' | 'walkingHome' | 'defeated';

/** Everything that changes about it: what one device tells another, and what the screen draws. */
export interface BossState {
  phase: BossPhase;
  /** The attack it is warning of or doing. */
  attack: BossAttack | null;
  /** Seconds in this phase; while resting, seconds until the next attack. */
  timer: number;
  x: number;
  facing: 1 | -1;
  speed: number;
  health: number;
  maxHealth: number;
  shield: number;
  /** Seconds the core stays open; 0 while the shield is up. */
  openFor: number;
  /** Where its scrap will land: where the player was when its jaw opened. */
  aim: { x: number; y: number } | null;
  /** Where the stomp's shockwave has got to, and which way it runs. */
  wave: { x: number; from: number; direction: 1 | -1 } | null;
  /** Health the core has lost since it opened: enough, and the shield slams shut. */
  lostThisOpening: number;
  /** How many attacks it has begun: picks the next one. */
  attacks: number;
  roared: boolean;
}

export type BossEvent =
  | { type: 'bossWarning'; attack: BossAttack }
  | { type: 'bossStomped'; x: number }
  | { type: 'bossSpat'; lumps: Lump[] }
  | { type: 'bossSwept'; x: number }
  | { type: 'bossCrashed'; x: number }
  | { type: 'bossRoared' }
  | { type: 'bossHurt'; part: 'shield' | 'core'; x: number; y: number }
  | { type: 'shieldBroke'; x: number; y: number }
  | { type: 'shieldClosed' }
  | { type: 'bossDefeated'; x: number }
  | LumpLanding;

/** The shield at its strongest: tougher against two, like its health. */
export const fullShield = (state: BossState): number =>
  BOSS.shieldHealth * (state.maxHealth > BOSS.health ? BOSS.togetherShield : 1);

/**
 * How many lumps of scrap its next spit is: more once it's angry, but not at
 * something up high, where they'd all pass through the same spot. The arena's
 * floor is at 0.
 */
export const lumpsInSpit = (state: BossState): number => {
  const angry = state.health <= state.maxHealth / 2;
  return angry && (state.aim?.y ?? 0) <= BOSS.body.height ? SPIT.moreLumps : SPIT.lumps;
};

export const SHIELD_ID = 'boss-shield';
export const CORE_ID = 'boss-core';

/** Following: how fast it glides to where it was last said to be (1/s), and the most it will glide before it just jumps, metres. */
const GLIDE_PER_S = 14;
const JUMP_M = 4;

const NEAR_ATTACKS: readonly BossAttack[] = ['stomp', 'sweep', 'spit'];
const FAR_ATTACKS: readonly BossAttack[] = ['spit', 'charge', 'spit', 'charge', 'spit'];

export class Boss {
  readonly state: BossState;
  readonly lumps: Lump[] = [];
  /** Following: hits by this device's car, waiting to be sent to the device that runs the boss. */
  readonly claims: Claim[] = [];
  /** False when another device runs the boss, and this one only shows what it says. */
  private leading = true;
  /** Following: where it was last said to be, moving on as it would. */
  private goalX: number;
  private readonly solid: Body;
  /** Players this attack has already hit: once each is enough. */
  private readonly struck = new Set<string>();
  private events: BossEvent[] = [];

  constructor(
    private readonly world: World,
    private readonly place: LevelBoss,
    /** Called once, when it roars for help. */
    private readonly callRobots: () => void,
  ) {
    this.state = {
      phase: 'resting', attack: null, timer: BOSS.firstRest, x: place.x, facing: -1, speed: 0,
      health: BOSS.health, maxHealth: BOSS.health, shield: BOSS.shieldHealth, openFor: 0, lostThisOpening: 0,
      aim: null, wave: null, attacks: 0, roared: false,
    };
    this.goalX = place.x;
    this.solid = this.addSolid();
  }

  get defeated(): boolean {
    return this.state.phase === 'defeated';
  }

  /** Below half health: its eye glows brighter and it rests less. */
  get angry(): boolean {
    return this.state.health <= this.state.maxHealth / 2;
  }

  /** The middle of its core, in the world. */
  get corePoint(): { x: number; y: number } {
    return this.point(BOSS.core);
  }

  /** What the cannon aims at: the shield, or the core while it's open. */
  targets(): Target[] {
    if (this.defeated) return [];
    const open = this.state.openFor > 0;
    return [{
      id: open ? CORE_ID : SHIELD_ID,
      ...this.corePoint,
      radius: BOSS.core.radius,
      shellDamage: open ? BOSS.shellOnCore : BOSS.shellOnShield,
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
  step(dt: number, preys: readonly Prey[]): BossEvent[] {
    this.events = [];
    this.events.push(...moveLumps(this.lumps, dt, this.world, preys));
    if (this.defeated) return this.events;
    if (!this.leading) {
      this.followStep(dt, preys);
      return this.events;
    }
    this.toughenFor(preys.length);
    this.tickShield(dt);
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
    if (this.defeated || someoneFighting || !this.leading) return;
    this.lumps.length = 0;
    Object.assign(this.state, { phase: 'resting', attack: null, timer: BOSS.firstRest, x: this.place.x, facing: -1, speed: 0, aim: null, wave: null });
  }

  // ---------------------------------------------------------------- shared with another device

  /** This device runs the boss from now on, from wherever it is. */
  lead(): void {
    if (this.leading) return;
    this.leading = true;
    this.claims.length = 0;
    this.state.x = this.goalX;
  }

  /** Another device runs the boss from now on. `latest` is the last it said, if anything. */
  follow(latest: BossState | null): void {
    this.leading = false;
    this.goalX = this.state.x;
    if (latest) this.hear(latest);
  }

  /** How it is, from the device that runs it (or from the server, before taking over). */
  hear(latest: BossState): void {
    // Beaten here stays beaten, if I run it.
    if (this.leading && this.defeated) return;
    if (latest.attacks !== this.state.attacks) this.struck.clear();
    const { x } = this.state;
    Object.assign(this.state, latest);
    this.goalX = latest.x;
    if (!this.leading && Math.abs(latest.x - x) < JUMP_M) this.state.x = x;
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
    if (Math.abs(this.goalX - state.x) < 0.01) state.x = this.goalX;
    if (state.phase === 'attacking' && state.attack === 'sweep') this.swingTail(preys);
    if (state.phase === 'attacking' && state.attack === 'charge') this.strikeBox(this.bodyBox(), preys, CHARGE, state.facing);
    this.moveWave(dt, preys);
    this.drill(dt, preys);
    this.settleSolid(preys);
  }

  /** Between one word from the other device and the next, it keeps running or plodding. */
  private moveGoal(dt: number): void {
    const { state, place } = this;
    if (state.phase === 'attacking' && state.attack === 'charge') {
      this.goalX = Math.max(place.chargeTo, this.goalX + state.facing * state.speed * dt);
    } else if (state.phase === 'walkingHome') {
      this.goalX = Math.min(place.x, this.goalX + CHARGE.walkSpeed * dt);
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
        state.timer -= dt;
        if (state.timer <= 0) this.warn(this.choose(target), target);
        return;
      case 'warning':
        state.timer += dt;
        if (state.timer >= WARNING[state.attack!]) this.strike();
        return;
      case 'attacking':
        state.timer += dt;
        if (state.attack === 'sweep') this.sweep(preys);
        else this.charge(dt, preys);
        return;
      case 'stunned':
        state.timer += dt;
        if (state.timer < CHARGE.stunSeconds) return;
        this.enter('walkingHome');
        this.face(this.place.x);
        return;
      case 'walkingHome': {
        state.timer += dt;
        const left = this.place.x - state.x;
        state.x += Math.sign(left) * Math.min(Math.abs(left), CHARGE.walkSpeed * dt);
        if (state.x === this.place.x) this.rest();
      }
    }
  }

  private choose(target: Prey): BossAttack {
    const { state } = this;
    if (this.angry && !state.roared) return 'roar';
    // Up there, nothing but scrap can reach it, and a charge would only stun itself.
    if (this.isOverhead(target)) return 'spit';
    const near = Math.abs(target.x - state.x) < BOSS.nearM;
    const list = near ? NEAR_ATTACKS : FAR_ATTACKS;
    const attack = list[state.attacks % list.length]!;
    // It charges away from its own wall, never into it.
    return attack === 'charge' && target.x > state.x ? 'spit' : attack;
  }

  private isOverhead(target: Prey): boolean {
    return target.y > BOSS.body.height;
  }

  private warn(attack: BossAttack, target: Prey): void {
    this.enter('warning');
    this.state.attack = attack;
    this.state.attacks++;
    if (attack === 'spit') this.state.aim = { x: target.x, y: target.y };
    // To swing its tail at you, it turns its back.
    if (attack === 'sweep') this.state.facing = this.state.facing === 1 ? -1 : 1;
    this.events.push({ type: 'bossWarning', attack });
  }

  private strike(): void {
    const { state } = this;
    this.struck.clear();
    if (state.attack === 'stomp') {
      const from = state.x + state.facing * BOSS.body.ahead;
      state.wave = { x: from, from, direction: state.facing };
      this.events.push({ type: 'bossStomped', x: from });
      return this.rest();
    }
    if (state.attack === 'spit') {
      const lumps = throwLumps(this.point(BOSS.mouth), state.aim!, lumpsInSpit(state));
      state.aim = null;
      this.lumps.push(...lumps);
      this.events.push({ type: 'bossSpat', lumps: lumps.map((lump) => ({ ...lump })) });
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
    if (attack === 'sweep') this.events.push({ type: 'bossSwept', x: state.x });
  }

  private sweep(preys: readonly Prey[]): void {
    const { state } = this;
    this.swingTail(preys);
    if (state.timer < SWEEP.seconds) return;
    state.facing = state.facing === 1 ? -1 : 1;
    this.rest();
  }

  /** Out behind it, further as the swing goes on. */
  private swingTail(preys: readonly Prey[]): void {
    const { state } = this;
    const behind = -state.facing;
    const reach = state.x + behind * SWEEP.reach * Math.min(1, (state.timer / SWEEP.seconds) * 2);
    this.strikeBox({ minX: Math.min(state.x, reach), maxX: Math.max(state.x, reach), minY: this.place.y + 0.1, maxY: this.place.y + SWEEP.height }, preys, SWEEP, behind);
  }

  private charge(dt: number, preys: readonly Prey[]): void {
    const { state } = this;
    state.speed = Math.min(CHARGE.speed, state.speed + CHARGE.acceleration * dt);
    state.x += state.facing * state.speed * dt;
    this.strikeBox(this.bodyBox(), preys, CHARGE, state.facing);
    if (state.x > this.place.chargeTo) return;
    state.x = this.place.chargeTo;
    state.speed = 0;
    this.events.push({ type: 'bossCrashed', x: state.x + state.facing * BOSS.body.ahead });
    this.enter('stunned');
    if (state.openFor <= 0) this.breakShield();
    state.openFor = Math.max(state.openFor, CHARGE.stunSeconds);
  }

  /** The shockwave runs along the flat ground. A car in the air, or down in the dip, lets it pass. */
  private moveWave(dt: number, preys: readonly Prey[]): void {
    const { wave } = this.state;
    if (!wave) return;
    wave.x += wave.direction * STOMP.speed * dt;
    const { y } = this.place;
    this.strikeBox({ minX: wave.x - STOMP.width / 2, maxX: wave.x + STOMP.width / 2, minY: y, maxY: y + STOMP.height }, preys, STOMP, wave.direction);
    if (Math.abs(wave.x - wave.from) >= STOMP.length) this.state.wave = null;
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

  private rest(): void {
    this.enter('resting');
    this.state.timer = this.angry ? BOSS.angryRest : BOSS.rest;
  }

  // ---------------------------------------------------------------- shield and core

  private tickShield(dt: number): void {
    const { state } = this;
    if (state.openFor <= 0) return;
    state.openFor = Math.max(0, state.openFor - dt);
    if (state.openFor <= 0) this.closeShield();
  }

  private closeShield(): void {
    this.state.openFor = 0;
    this.state.shield = fullShield(this.state);
    this.events.push({ type: 'shieldClosed' });
  }

  private hurtShield(damage: number): void {
    const { state } = this;
    if (this.defeated || state.openFor > 0 || damage <= 0) return;
    state.shield = Math.max(0, state.shield - damage);
    this.events.push({ type: 'bossHurt', part: 'shield', ...this.corePoint });
    if (state.shield > 0) return;
    this.breakShield();
    state.openFor = BOSS.coreOpenSeconds;
  }

  private breakShield(): void {
    this.state.shield = 0;
    this.state.lostThisOpening = 0;
    this.events.push({ type: 'shieldBroke', ...this.corePoint });
  }

  private hurtCore(damage: number): void {
    const { state } = this;
    if (this.defeated || state.openFor <= 0 || damage <= 0) return;
    state.health = Math.max(0, state.health - damage);
    this.events.push({ type: 'bossHurt', part: 'core', ...this.corePoint });
    state.lostThisOpening += damage;
    if (state.health > 0) {
      if (state.lostThisOpening >= state.maxHealth * BOSS.mostPerOpening) this.closeShield();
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

  /** The drill works on its front leg, for as long as it's held there. The other player's device says when theirs does. */
  private drill(dt: number, preys: readonly Prey[]): void {
    const { x, facing } = this.state;
    const ends = [x + facing * BOSS.leg.ahead, x - facing * BOSS.leg.behind];
    const leg = { minX: Math.min(...ends), maxX: Math.max(...ends), minY: this.place.y, maxY: this.place.y + BOSS.leg.height };
    for (const prey of preys) {
      if (prey.remote || !prey.alive() || !prey.drillBox || !overlaps(prey.drillBox, leg)) continue;
      const damage = BOSS.drillPerSecond * dt;
      if (this.leading) this.hurtShield(damage);
      else this.claims.push({ id: SHIELD_ID, damage, shell: null });
    }
  }

  /** Tougher with two players. Joining or leaving keeps its share of health. */
  private toughenFor(players: number): void {
    const { state } = this;
    const full = BOSS.health * (players > 1 ? BOSS.togetherHealth : 1);
    if (Math.abs(state.maxHealth - full) < 0.01) return;
    state.health = (state.health / state.maxHealth) * full;
    const shieldShare = state.shield / fullShield(state);
    state.maxHealth = full;
    state.shield = shieldShare * fullShield(state);
  }

  // ---------------------------------------------------------------- where it is

  /** A point of its body in the world, whichever way it faces. */
  private point({ ahead, up }: { ahead: number; up: number }): { x: number; y: number } {
    return { x: this.state.x + this.state.facing * ahead, y: this.place.y + up };
  }

  private bodyBox(): Box {
    const { x } = this.state;
    return { minX: x - BOSS.body.behind, maxX: x + BOSS.body.ahead, minY: this.place.y + 0.1, maxY: this.place.y + BOSS.height };
  }

  private face(x: number): void {
    if (Math.abs(x - this.state.x) > 0.5) this.state.facing = x > this.state.x ? 1 : -1;
  }

  private nearest(preys: readonly Prey[]): Prey | null {
    const away = (p: Prey) => Math.abs(p.x - this.state.x);
    return preys.filter((p) => p.alive()).reduce<Prey | null>((best, p) => (best && away(best) <= away(p) ? best : p), null);
  }

  private addSolid(): Body {
    const { ahead, behind, height } = BOSS.body;
    const body = this.world.createBody({ type: 'static', position: new Vec2(this.place.x, this.place.y + height / 2) });
    body.createFixture(new PlanckBox((ahead + behind) / 2, height / 2), {
      friction: 0.4,
      filterCategoryBits: CATEGORY.boss,
      userData: { kind: 'boss', id: 'boss' } satisfies FixtureTag,
    });
    return body;
  }

  /**
   * At its own end it's solid. On the move it isn't, so it can't squash a car
   * into the floor, and it doesn't turn solid again on top of one.
   */
  private settleSolid(preys: readonly Prey[]): void {
    const standing = this.state.x === this.place.x && !this.defeated;
    if (!standing) {
      if (this.solid.isActive()) this.solid.setActive(false);
    } else if (!this.solid.isActive() && !preys.some((p) => p.alive() && overlaps(this.bodyBox(), carBox(p)))) {
      this.solid.setActive(true);
    }
  }
}
