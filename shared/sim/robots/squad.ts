/**
 * The robots along a level, as one squad: who's awake, the bullets and
 * rockets in flight, and the health pickups left behind. Each kind's behaviour lives in its own
 * file. This is the part they share: waking and giving up, taking damage,
 * being destroyed, the drill, bullets, rockets and pickups.
 *
 * The squad never touches the car directly. It's handed a `Prey` each step,
 * so the host can later run it for two players (Stage 18).
 *
 * Everything here is deterministic, drops included, so tests can rely on it.
 */
import { Box as PlanckBox, Vec2, type Body, type World } from 'planck';
import type { Target } from '../cannon.ts';
import { CATEGORY, type FixtureTag } from '../physicsWorld.ts';
import { moveBullets, type Bullet } from './bullets.ts';
import { ROCKET, moveRockets, type Rocket } from './rockets.ts';
import { groundNear } from './ground.ts';
import {
  DRILL_DPS_ON_ROBOTS,
  DRILL_HIT_ON_ROBOTS,
  DRILL_HIT_REARM_SECONDS,
  PICKUP_HEAL,
  PICKUP_REACH,
  ROBOT_SIGHT_UP_DOWN,
  ROBOTS,
  SHELL_DAMAGE_ON_ROBOTS,
  SNAPJAW,
  GIVE_UP_DISTANCE,
  timerOnWaking,
  type RobotKind,
} from './kinds.ts';
import { blockhead, boingo, boingoRecovers, rumbleball, shieldStops } from './medium.ts';
import { buzzbolt, zipbug } from './small.ts';
import { snapjaw } from './snapjaw.ts';
import {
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

const BRAINS: Record<RobotKind, Brain> = { zipbug, buzzbolt, boingo, rumbleball, blockhead, snapjaw };

export class RobotSquad {
  readonly robots: Robot[];
  readonly rockets: Rocket[] = [];
  private rocketCount = 0;
  readonly bullets: Bullet[] = [];
  readonly pickups: Pickup[] = [];
  private readonly blocks = new Map<string, Body>();
  private events: RobotEvent[] = [];

  constructor(
    private readonly world: World,
    placements: readonly RobotPlacement[],
  ) {
    this.robots = placements.map((p) => this.place(p));
  }

  /**
   * Living robots, and rockets in flight, as things the cannon can aim at.
   * Rockets are urgent: the cannon shoots them down before anything else.
   */
  targets(): Target[] {
    const robots = this.living().map((r) => ({
      id: r.id,
      x: r.x,
      y: r.y + r.lift + ROBOTS[r.kind].centreHeight,
      radius: ROBOTS[r.kind].radius,
      shellDamage: SHELL_DAMAGE_ON_ROBOTS,
    }));
    const rockets = this.rockets.map((rocket) => ({
      id: rocket.id,
      x: rocket.x,
      y: rocket.y,
      radius: ROCKET.radius,
      shellDamage: SHELL_DAMAGE_ON_ROBOTS,
      urgent: true,
    }));
    return [...rockets, ...robots];
  }

  /** True while a robot is holding the car (Snapjaw), so it can't drive. */
  holding(): boolean {
    return this.robots.some((r) => r.holding);
  }

  /**
   * Damage from a shell (with its direction) or the drill (without). A robot
   * that's hit wakes up. Some robots shrug some hits off: see `damageFor`.
   */
  hit(id: string, damage: number, shell?: { vx: number; vy: number; x: number; y: number }): RobotEvent[] {
    const rocket = this.rockets.findIndex((r) => r.id === id);
    if (rocket >= 0) return this.shootDown(rocket);
    const robot = this.robots.find((r) => r.id === id);
    if (!robot || robot.state === 'destroyed' || damage <= 0) return [];
    this.events = [];
    this.wake(robot);
    if (shell && shieldStops(robot, shell)) {
      this.events.push({ type: 'robotBlocked', id, x: shell.x, y: shell.y });
      return this.events;
    }
    this.damage(robot, this.damageFor(robot, damage));
    return this.events;
  }

  /** Any hit brings a rocket down. It bursts harmlessly where it was. */
  private shootDown(index: number): RobotEvent[] {
    const [rocket] = this.rockets.splice(index, 1);
    return [{ type: 'rocketExploded', id: rocket!.id, x: rocket!.x, y: rocket!.y, shotDown: true }];
  }

  step(dt: number, prey: Prey): RobotEvent[] {
    this.events = [];
    const ctx: BrainContext = {
      world: this.world,
      prey,
      dt,
      events: this.events,
      rockets: this.rockets,
      rocketId: () => `rocket-${this.rocketCount++}`,
      bullets: this.bullets,
      damage: (robot, amount) => this.damage(robot, amount),
    };
    for (const robot of this.living()) {
      this.watch(robot, prey);
      BRAINS[robot.kind](robot, ctx);
      boingoRecovers(robot);
    }
    this.drill(dt, prey);
    moveRockets(this.rockets, dt, this.world, prey, this.events);
    moveBullets(this.bullets, dt, this.world, prey);
    this.collectPickups(prey);
    return this.events;
  }

  // ---------------------------------------------------------------- waking

  /**
   * Wakes when the car comes close on its own level. Once awake it chases,
   * ahead or behind, and only dozes off when the car is wrecked or far away.
   * The cannon turns round to fight back. A robot mid-attack finishes it.
   */
  private watch(robot: Robot, prey: Prey): void {
    const stats = ROBOTS[robot.kind];
    const dx = prey.x - robot.x;
    const sameLayer = Math.abs(prey.y - (robot.y + stats.centreHeight)) < ROBOT_SIGHT_UP_DOWN;
    if (robot.state === 'asleep') {
      if (prey.alive() && sameLayer && Math.abs(dx) < stats.wakeRange) this.wake(robot);
      return;
    }
    const midAttack = robot.state === 'busy' || robot.state === 'stunned' || robot.holding;
    const gone = !prey.alive() || Math.hypot(dx, prey.y - robot.y) > GIVE_UP_DISTANCE;
    if (gone && !midAttack) {
      robot.state = 'asleep';
      robot.timer = 0;
      return;
    }
    // A Rumbleball keeps its line while it charges.
    if (robot.state !== 'busy' && dx !== 0) robot.facing = dx > 0 ? 1 : -1;
  }

  private wake(robot: Robot): void {
    if (robot.state !== 'asleep') return;
    robot.state = 'awake';
    robot.timer = timerOnWaking(robot.kind);
    this.events.push({ type: 'robotWoke', id: robot.id });
  }

  /**
   * After a wreck, every robot still standing goes back to where it started
   * and falls asleep, and anything in flight vanishes: nobody respawns into
   * a pack that chased them there. Damage stays, so a fight half won stays
   * half won.
   */
  sendHome(): void {
    this.rockets.length = 0;
    this.bullets.length = 0;
    for (const robot of this.living()) {
      Object.assign(robot, {
        x: robot.homeX,
        y: robot.homeY,
        lift: 0,
        state: 'asleep',
        facing: -1,
        timer: 0,
        cooldown: 0,
        recoil: 0,
        open: 0,
        holding: false,
        hopping: false,
        shots: 0,
        wiggles: 0,
        heldDamage: 0,
      } satisfies Partial<Robot>);
    }
  }

  // ---------------------------------------------------------------- damage

  /** How much of a hit counts, given what the robot is doing. */
  private damageFor(robot: Robot, damage: number): number {
    if (robot.kind === 'boingo' && robot.lift > 0.05) return 0;
    if (robot.kind === 'rumbleball' && robot.state === 'busy') return 0;
    if (robot.kind === 'rumbleball' && robot.state === 'stunned') return damage * 2;
    return damage;
  }

  private damage(robot: Robot, amount: number): void {
    if (robot.state === 'destroyed' || amount <= 0) return;
    robot.health = Math.max(0, robot.health - amount);
    if (robot.holding) robot.heldDamage += amount;
    this.events.push({ type: 'robotHurt', id: robot.id, health: robot.health });
    if (robot.health === 0) this.events.push(this.destroy(robot));
  }

  // ---------------------------------------------------------------- attacks in flight

  // ---------------------------------------------------------------- drill and pickups

  /**
   * The drill grinds anything it overlaps. A robot that doesn't block the road
   * is only touched for a moment as the car drives through, so the first
   * touch is a big hit: the drill smashes straight through a Blockhead's shield.
   */
  private drill(dt: number, prey: Prey): void {
    const box = prey.alive() ? prey.drillBox : null;
    for (const robot of this.living()) {
      robot.drillRearm = Math.max(0, robot.drillRearm - dt);
      if (!box || !overlaps(box, this.shape(robot))) continue;
      this.wake(robot);
      let amount = DRILL_DPS_ON_ROBOTS * dt;
      if (!ROBOTS[robot.kind].blocks && robot.drillRearm === 0) amount += DRILL_HIT_ON_ROBOTS;
      robot.drillRearm = DRILL_HIT_REARM_SECONDS;
      this.damage(robot, this.damageFor(robot, amount));
    }
  }

  /** A robot's body as a box, for the drill. */
  private shape(robot: Robot): Box {
    if (robot.kind === 'snapjaw') {
      const pad = 0.05;
      return { minX: robot.x - SNAPJAW.halfWidth - pad, maxX: robot.x + SNAPJAW.halfWidth + pad, minY: robot.y, maxY: robot.y + SNAPJAW.height };
    }
    const { radius, centreHeight } = ROBOTS[robot.kind];
    const cy = robot.y + robot.lift + centreHeight;
    return { minX: robot.x - radius, maxX: robot.x + radius, minY: cy - radius, maxY: cy + radius };
  }

  private collectPickups(prey: Prey): void {
    if (!prey.alive()) return;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i]!;
      if (Math.abs(prey.x - pickup.x) > PICKUP_REACH || Math.abs(prey.y - CAR_RIDE_HEIGHT - pickup.y) > 1.5) continue;
      this.pickups.splice(i, 1);
      prey.heal(PICKUP_HEAL);
      this.events.push({ type: 'pickupTaken', id: pickup.id, x: pickup.x, y: pickup.y });
    }
  }

  // ---------------------------------------------------------------- setting up and tearing down

  private place(placement: RobotPlacement): Robot {
    const robot: Robot = {
      id: placement.id,
      kind: placement.kind,
      x: placement.x,
      y: groundNear(this.world, placement.x, placement.y),
      lift: 0,
      health: ROBOTS[placement.kind].health,
      state: 'asleep',
      facing: -1,
      homeX: placement.x,
      homeY: 0,
      timer: 0,
      cooldown: 0,
      recoil: 0,
      open: 0,
      drillRearm: 0,
      fromX: placement.x,
      toX: placement.x,
      shots: 0,
      hopping: false,
      holding: false,
      wiggles: 0,
      lastSteer: 0,
      heldDamage: 0,
    };
    robot.homeY = robot.y;
    if (ROBOTS[placement.kind].blocks) this.blocks.set(robot.id, this.addBlock(robot));
    return robot;
  }

  /** Snapjaw is a solid block: no car gets past until it's destroyed. */
  private addBlock(robot: Robot): Body {
    const body = this.world.createBody({ type: 'static', position: new Vec2(robot.x, robot.y + SNAPJAW.height / 2) });
    body.createFixture(new PlanckBox(SNAPJAW.halfWidth, SNAPJAW.height / 2), {
      friction: 0.4,
      filterCategoryBits: CATEGORY.boss,
      userData: { kind: 'boss', id: robot.id } satisfies FixtureTag,
    });
    return body;
  }

  private destroy(robot: Robot): RobotEvent {
    robot.state = 'destroyed';
    robot.holding = false;
    const block = this.blocks.get(robot.id);
    if (block) {
      this.world.destroyBody(block);
      this.blocks.delete(robot.id);
    }
    const drop = chanceRoll(robot.id) < ROBOTS[robot.kind].dropChance;
    if (drop) this.pickups.push({ id: `${robot.id}-pickup`, x: robot.x, y: robot.y });
    const y = robot.y + robot.lift + ROBOTS[robot.kind].centreHeight;
    return { type: 'robotDestroyed', id: robot.id, kind: robot.kind, x: robot.x, y, drop };
  }

  private living(): Robot[] {
    return this.robots.filter((r) => r.state !== 'destroyed');
  }
}

function overlaps(a: Box, b: Box): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

/**
 * A steady "random" number in 0..1 from a robot's id, so whether it drops a
 * pickup is the same every time (tests, and both players' screens later).
 */
export function chanceRoll(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}
