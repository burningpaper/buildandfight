/**
 * The robots along a level, as one squad: who's awake, who's warning, the
 * bolts and shockwaves in flight, and the health pickups left behind.
 *
 * Robots aren't physics bodies (except the Crusher's solid block, which has
 * to stop cars). They follow the ground by looking down for it, which keeps
 * them simple, predictable and cheap. The squad never touches the car
 * directly: it's handed a `Prey` each step and calls `hurt`, `heal` and
 * `shove` on it, so the same squad can later be run by the host for two
 * players (Stage 18).
 *
 * Everything here is deterministic, drops included, so tests can rely on it.
 */
import { Box, Vec2, type Body, type World } from 'planck';
import type { Target } from './cannon.ts';
import { CATEGORY, groundBelow, type FixtureTag } from './physicsWorld.ts';
import {
  BOLTER,
  CRUSHER,
  DRILL_DPS_ON_ROBOTS,
  PICKUP_HEAL,
  PICKUP_REACH,
  ROBOT_SIGHT_UP_DOWN,
  ROBOTS,
  SCRAPPER,
  SHELL_DAMAGE_ON_ROBOTS,
  type RobotKind,
} from './robotKinds.ts';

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
}

export interface Attack {
  amount: number;
  from: { x: number; y: number };
  shieldBlocks: boolean;
}

/** The car, as the robots see it. */
export interface Prey {
  x: number;
  y: number;
  alive(): boolean;
  drillBox: { minX: number; minY: number; maxX: number; maxY: number } | null;
  hurt(attack: Attack): void;
  heal(amount: number): void;
  shove(vx: number, vy: number): void;
}

export type RobotState = 'asleep' | 'awake' | 'warning' | 'destroyed';

export interface Robot {
  id: string;
  kind: RobotKind;
  x: number;
  /** The ground under its feet. */
  y: number;
  health: number;
  state: RobotState;
  facing: 1 | -1;
  /** Counts up towards the next attack (Bolter, Crusher). */
  timer: number;
  /** Seconds left of a bump's recoil (Scrapper). */
  recoil: number;
  /** Seconds until it can bump again (Scrapper) or warn again (Crusher). */
  cooldown: number;
}

export interface Bolt {
  x: number;
  y: number;
  dir: 1 | -1;
  travelled: number;
  from: string;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  hit: boolean;
  from: string;
}

export interface Pickup {
  id: string;
  x: number;
  y: number;
}

export type RobotEvent =
  | { type: 'robotWoke'; id: string }
  | { type: 'robotWarning'; id: string; attack: 'bolt' | 'stomp' }
  | { type: 'robotAttacked'; id: string; attack: 'bump' | 'bolt' | 'stomp'; x: number; y: number }
  | { type: 'robotHurt'; id: string; health: number }
  | { type: 'robotDestroyed'; id: string; kind: RobotKind; x: number; y: number; drop: boolean }
  | { type: 'pickupTaken'; id: string; x: number; y: number };

export class RobotSquad {
  readonly robots: Robot[];
  readonly bolts: Bolt[] = [];
  readonly waves: Shockwave[] = [];
  readonly pickups: Pickup[] = [];
  private readonly blocks = new Map<string, Body>();

  constructor(
    private readonly world: World,
    placements: readonly RobotPlacement[],
  ) {
    this.robots = placements.map((p) => this.place(p));
  }

  /** Living robots, as things the cannon can aim at. */
  targets(): Target[] {
    return this.living().map((r) => ({
      id: r.id,
      x: r.x,
      y: r.y + ROBOTS[r.kind].centreHeight,
      radius: ROBOTS[r.kind].radius,
      shellDamage: SHELL_DAMAGE_ON_ROBOTS,
    }));
  }

  isRobot(id: string): boolean {
    return this.robots.some((r) => r.id === id);
  }

  /** Damage from a shell or the drill. A robot that's hit wakes up. */
  hit(id: string, damage: number): RobotEvent[] {
    const robot = this.robots.find((r) => r.id === id);
    if (!robot || robot.state === 'destroyed' || damage <= 0) return [];
    const events: RobotEvent[] = [];
    if (robot.state === 'asleep') {
      robot.state = 'awake';
      events.push({ type: 'robotWoke', id });
    }
    robot.health = Math.max(0, robot.health - damage);
    events.push({ type: 'robotHurt', id, health: robot.health });
    if (robot.health === 0) events.push(this.destroy(robot));
    return events;
  }

  step(dt: number, prey: Prey): RobotEvent[] {
    const events: RobotEvent[] = [];
    for (const robot of this.living()) {
      this.watch(robot, prey, events);
      if (robot.kind === 'scrapper') this.scrapper(robot, dt, prey, events);
      else if (robot.kind === 'bolter') this.bolter(robot, dt, events);
      else this.crusher(robot, dt, prey, events);
    }
    this.drill(dt, prey, events);
    this.moveBolts(dt, prey);
    this.moveWaves(dt, prey);
    this.collectPickups(prey, events);
    return events;
  }

  // ---------------------------------------------------------------- each robot

  /**
   * Wakes when the car comes close; dozes off again when it's long gone, wrecked,
   * or has driven past. The car's cannon only points forward, so a robot
   * behind it couldn't be fought back: once you're past, it gives up.
   */
  private watch(robot: Robot, prey: Prey, events: RobotEvent[]): void {
    const stats = ROBOTS[robot.kind];
    const dx = prey.x - robot.x;
    const sameLayer = Math.abs(prey.y - (robot.y + stats.centreHeight)) < ROBOT_SIGHT_UP_DOWN;
    const passed = dx > stats.radius;
    const near = prey.alive() && sameLayer && !passed && -dx < stats.wakeRange;
    if (robot.state === 'asleep' && near) {
      robot.state = 'awake';
      events.push({ type: 'robotWoke', id: robot.id });
    } else if (robot.state !== 'asleep' && (!prey.alive() || passed || -dx > stats.wakeRange * 1.6 || !sameLayer)) {
      robot.state = 'asleep';
      robot.timer = 0;
    }
    if (robot.state !== 'asleep' && dx !== 0) robot.facing = dx > 0 ? 1 : -1;
  }

  private scrapper(robot: Robot, dt: number, prey: Prey, events: RobotEvent[]): void {
    robot.cooldown = Math.max(0, robot.cooldown - dt);
    if (robot.recoil > 0) {
      robot.recoil -= dt;
      this.roll(robot, -robot.facing * SCRAPPER.recoilSpeed * dt);
      return;
    }
    if (robot.state === 'asleep') return;
    const gap = Math.abs(prey.x - robot.x) - CAR_HALF_LENGTH - ROBOTS.scrapper.radius;
    const level = Math.abs(prey.y - CAR_RIDE_HEIGHT - robot.y) < 1.2;
    if (gap > SCRAPPER.reach) {
      this.roll(robot, robot.facing * Math.min(SCRAPPER.speed * dt, gap));
      return;
    }
    if (!level || robot.cooldown > 0) return;
    prey.hurt({ amount: SCRAPPER.damage, from: { x: robot.x, y: robot.y + ROBOTS.scrapper.centreHeight }, shieldBlocks: false });
    prey.shove(robot.facing * SCRAPPER.knockback, SCRAPPER.lift);
    robot.cooldown = SCRAPPER.cooldown;
    robot.recoil = SCRAPPER.recoilSeconds;
    events.push({ type: 'robotAttacked', id: robot.id, attack: 'bump', x: robot.x + robot.facing * ROBOTS.scrapper.radius, y: robot.y + 0.4 });
  }

  /** Rolls along the ground, refusing ledges too tall to climb or too deep to drop. */
  private roll(robot: Robot, distance: number): void {
    if (distance === 0) return;
    const x = robot.x + distance;
    const ground = groundBelow(this.world, x, robot.y + SCRAPPER.maxStepUp, SCRAPPER.maxStepUp + SCRAPPER.maxDrop);
    if (ground === null) return;
    robot.x = x;
    robot.y = ground;
  }

  private bolter(robot: Robot, dt: number, events: RobotEvent[]): void {
    if (robot.state === 'asleep') return;
    robot.timer += dt;
    if (robot.state === 'awake' && robot.timer >= BOLTER.interval - BOLTER.warning) {
      robot.state = 'warning';
      events.push({ type: 'robotWarning', id: robot.id, attack: 'bolt' });
    }
    if (robot.timer < BOLTER.interval) return;
    robot.timer = 0;
    robot.state = 'awake';
    const x = robot.x + robot.facing * ROBOTS.bolter.radius;
    this.bolts.push({ x, y: robot.y + BOLTER.boltHeight, dir: robot.facing, travelled: 0, from: robot.id });
    events.push({ type: 'robotAttacked', id: robot.id, attack: 'bolt', x, y: robot.y + BOLTER.boltHeight });
  }

  private crusher(robot: Robot, dt: number, prey: Prey, events: RobotEvent[]): void {
    robot.cooldown = Math.max(0, robot.cooldown - dt);
    if (robot.state === 'warning') {
      robot.timer += dt;
      if (robot.timer < CRUSHER.warning) return;
      robot.state = 'awake';
      robot.timer = 0;
      robot.cooldown = CRUSHER.rest + CRUSHER.waveReach / CRUSHER.waveSpeed;
      this.waves.push({ x: robot.x, y: robot.y, radius: CRUSHER.halfWidth, hit: false, from: robot.id });
      events.push({ type: 'robotAttacked', id: robot.id, attack: 'stomp', x: robot.x, y: robot.y });
      return;
    }
    const close = Math.abs(prey.x - robot.x) < CRUSHER.stompTrigger;
    if (robot.state === 'awake' && close && prey.alive() && robot.cooldown === 0) {
      robot.state = 'warning';
      robot.timer = 0;
      events.push({ type: 'robotWarning', id: robot.id, attack: 'stomp' });
    }
  }

  // ---------------------------------------------------------------- attacks in flight

  private moveBolts(dt: number, prey: Prey): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i]!;
      const step = BOLTER.boltSpeed * dt;
      bolt.x += bolt.dir * step;
      bolt.travelled += step;
      // Skims the ground: up gentle slopes, but a wall or a drop ends it.
      const ground = groundBelow(this.world, bolt.x, bolt.y + 0.5, 1.2);
      const over = bolt.travelled >= BOLTER.boltRange || ground === null || ground > bolt.y;
      if (!over) bolt.y = ground + BOLTER.boltHeight;
      const above = prey.y - bolt.y;
      const hits = prey.alive() && Math.abs(prey.x - bolt.x) < CAR_HALF_LENGTH && above > -0.5 && above < BOLTER.clearance;
      if (hits) prey.hurt({ amount: BOLTER.damage, from: { x: bolt.x - bolt.dir, y: bolt.y }, shieldBlocks: true });
      if (hits || over) this.bolts.splice(i, 1);
    }
  }

  private moveWaves(dt: number, prey: Prey): void {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i]!;
      wave.radius += CRUSHER.waveSpeed * dt;
      if (!wave.hit && prey.alive() && Math.abs(prey.x - wave.x) - CAR_HALF_LENGTH <= wave.radius && this.onTheGround(prey)) {
        wave.hit = true;
        prey.hurt({ amount: CRUSHER.damage, from: { x: wave.x, y: wave.y }, shieldBlocks: false });
      }
      if (wave.radius >= CRUSHER.halfWidth + CRUSHER.waveReach) this.waves.splice(i, 1);
    }
  }

  /** Low enough for a shockwave to catch: not mid-hop. */
  private onTheGround(prey: Prey): boolean {
    const ground = groundBelow(this.world, prey.x, prey.y, 4);
    return ground !== null && prey.y - ground < CAR_RIDE_HEIGHT + CRUSHER.clearance;
  }

  // ---------------------------------------------------------------- drill and pickups

  private drill(dt: number, prey: Prey, events: RobotEvent[]): void {
    const box = prey.alive() ? prey.drillBox : null;
    if (!box) return;
    for (const robot of this.living()) {
      if (overlaps(box, this.shape(robot))) events.push(...this.hit(robot.id, DRILL_DPS_ON_ROBOTS * dt));
    }
  }

  /** A robot's body as a box, for the drill. */
  private shape(robot: Robot): { minX: number; minY: number; maxX: number; maxY: number } {
    if (robot.kind === 'crusher') {
      const pad = 0.05;
      return { minX: robot.x - CRUSHER.halfWidth - pad, maxX: robot.x + CRUSHER.halfWidth + pad, minY: robot.y, maxY: robot.y + CRUSHER.height };
    }
    const { radius, centreHeight } = ROBOTS[robot.kind];
    const cy = robot.y + centreHeight;
    return { minX: robot.x - radius, maxX: robot.x + radius, minY: cy - radius, maxY: cy + radius };
  }

  private collectPickups(prey: Prey, events: RobotEvent[]): void {
    if (!prey.alive()) return;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i]!;
      if (Math.abs(prey.x - pickup.x) > PICKUP_REACH || Math.abs(prey.y - CAR_RIDE_HEIGHT - pickup.y) > 1.5) continue;
      this.pickups.splice(i, 1);
      prey.heal(PICKUP_HEAL);
      events.push({ type: 'pickupTaken', id: pickup.id, x: pickup.x, y: pickup.y });
    }
  }

  // ---------------------------------------------------------------- setting up and tearing down

  private place(placement: RobotPlacement): Robot {
    const ground = groundBelow(this.world, placement.x, placement.y + 1, 6) ?? placement.y;
    const robot: Robot = {
      id: placement.id,
      kind: placement.kind,
      x: placement.x,
      y: ground,
      health: ROBOTS[placement.kind].health,
      state: 'asleep',
      facing: -1,
      timer: 0,
      recoil: 0,
      cooldown: 0,
    };
    if (ROBOTS[placement.kind].blocks) this.blocks.set(robot.id, this.addBlock(robot));
    return robot;
  }

  /** The Crusher is a solid block: no car gets past until it's destroyed. */
  private addBlock(robot: Robot): Body {
    const body = this.world.createBody({ type: 'static', position: new Vec2(robot.x, robot.y + CRUSHER.height / 2) });
    body.createFixture(new Box(CRUSHER.halfWidth, CRUSHER.height / 2), {
      friction: 0.4,
      filterCategoryBits: CATEGORY.boss,
      userData: { kind: 'boss', id: robot.id } satisfies FixtureTag,
    });
    return body;
  }

  private destroy(robot: Robot): RobotEvent {
    robot.state = 'destroyed';
    const block = this.blocks.get(robot.id);
    if (block) {
      this.world.destroyBody(block);
      this.blocks.delete(robot.id);
    }
    const drop = chanceRoll(robot.id) < ROBOTS[robot.kind].dropChance;
    if (drop) this.pickups.push({ id: `${robot.id}-pickup`, x: robot.x, y: robot.y });
    return { type: 'robotDestroyed', id: robot.id, kind: robot.kind, x: robot.x, y: robot.y + ROBOTS[robot.kind].centreHeight, drop };
  }

  private living(): Robot[] {
    return this.robots.filter((r) => r.state !== 'destroyed');
  }
}

function overlaps(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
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
