/**
 * The drawbridges of Castle Siege: down for a while, a bell, up, and down
 * again, all by the shared clock. One takes four kinds of care:
 *
 * - It only ever holds up a vehicle from on top. One coming down on somebody
 *   passes through them, so nobody is ever squashed.
 * - Going up, it tips whoever is on it gently back to its hinge, and off on to
 *   the road there.
 * - Just before it goes up, whoever sits half on its far end is moved off it,
 *   or they'd be left hanging over the moat.
 * - Up, it shuts the way for a helicopter too, which is held off from it. A
 *   helicopter above it is let through: there's a gatehouse behind some of
 *   them, and nobody is to be caught between the two.
 *
 * Whoever drives at the moat while it's up falls in: that's the river's rule
 * in exploreRun.ts, back to the last flag, unharmed.
 *
 * Robots and shells don't feel it. Their fights are on solid ground.
 */
import { Polygon, Vec2, type Body, type Contact, type World } from 'planck';
import type { LevelDrawbridge } from '../../../level/types.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from '../../physicsWorld.ts';
import type { Vehicle } from '../../vehicle.ts';
import { turnTo } from '../turnTo.ts';
import type { TwistContext } from '../twist.ts';

const DEG = Math.PI / 180;

export const DRAWBRIDGE = {
  /** The bell rings for this long before it goes up, seconds. */
  bell: 1.4,
  /** Going up, standing open, and coming down, seconds. */
  rising: 3,
  up: 1,
  falling: 2.2,
  /** How steep it stands when it's up, degrees. */
  raised: 62,
  thick: 0.3,
  /** It lies this far over what's at each end, so there's never a crack, metres. */
  over: 0.05,
  /** Nobody further off than this hears it, metres. */
  earshot: 26,
} as const;

/** What's tipped off it slides at this speed, m/s, and gets there this firmly (1/s, and at most m/s²). */
const SLIDE = { speed: 6, gain: 6, most: 14 } as const;
/** Steeper than this it slides you, degrees. Someone driving up it against that is let, up to the second. */
const SLIDES_FROM = 1;
const SLIDES_ALL_FROM = 32;
/** How much of its brakes a vehicle keeps on it while it's tipping. */
const BRAKES = 0.02;
/** Its far end is cleared from this long before it goes up, seconds, until it's this steep, degrees. */
const CLEARS = { before: 0.8, until: 14 } as const;
/** Someone with their middle this close to its far end is half on it, metres. One going on to it this fast will make it, m/s. */
const HALF_ON = 1.9;
const WILL_MAKE_IT = 4;
/** A helicopter may sit on it until it's this steep, degrees. */
const HELICOPTER_RIDES_UNTIL = 9;
/** It shuts the way for helicopters from this steep on, degrees, and holds them this far off, metres. */
const SHUTS_FROM = 20;
const HOLDS_OFF = 2.6;
/** A wheel with its middle this far over the top, or a hull with its lowest corner there, can be held up by it, metres. */
const ON_TOP = 0.05;
/** This close above it, a vehicle is on it, metres. */
const RIDE_HEIGHT = 2.2;
/** Past its hinge, but leaning this much, a vehicle still has its tail up on it, radians. */
const TAIL_UP = 0.2;

export type BridgeDoing = 'down' | 'bell' | 'rising' | 'up' | 'falling';

export interface BridgeNow {
  doing: BridgeDoing;
  /** 0 lying across the moat, 1 standing up. */
  raised: number;
  /** Seconds until it does something else. */
  left: number;
}

/** From one going up to the next, seconds. */
export const roundOf = ({ down }: LevelDrawbridge): number => down + DRAWBRIDGE.rising + DRAWBRIDGE.up + DRAWBRIDGE.falling;

/** What a bridge is doing at `time`. A round begins as it touches down. */
export function bridgeAt(bridge: LevelDrawbridge, time: number): BridgeNow {
  const { bell, rising, up, falling } = DRAWBRIDGE;
  const round = roundOf(bridge);
  let t = (((time + bridge.start) % round) + round) % round;
  const parts: [BridgeDoing, number][] = [['down', bridge.down - bell], ['bell', bell], ['rising', rising], ['up', up], ['falling', falling]];
  for (const [doing, seconds] of parts) {
    if (t < seconds) return { doing, raised: raisedAfter(doing, t / seconds), left: seconds - t };
    t -= seconds;
  }
  return { doing: 'falling', raised: 0, left: 0 };
}

const ease = (t: number): number => t * t * (3 - 2 * t);

function raisedAfter(doing: BridgeDoing, share: number): number {
  if (doing === 'rising') return ease(share);
  if (doing === 'falling') return 1 - ease(share);
  return doing === 'up' ? 1 : 0;
}

/** Which way it reaches from its hinge: 1 to the right, -1 to the left. */
export const wayOf = ({ hinge, tip }: LevelDrawbridge): 1 | -1 => (tip[0] > hinge[0] ? 1 : -1);
export const lengthOf = ({ hinge, tip }: LevelDrawbridge): number => Math.hypot(tip[0] - hinge[0], tip[1] - hinge[1]);

/** How steep it is, its far end up, radians. */
export function steepness(bridge: LevelDrawbridge, time: number): number {
  const lying = Math.atan2(bridge.tip[1] - bridge.hinge[1], Math.abs(bridge.tip[0] - bridge.hinge[0]));
  return lying + (DRAWBRIDGE.raised * DEG - lying) * bridgeAt(bridge, time).raised;
}

interface Bridge {
  def: LevelDrawbridge;
  way: 1 | -1;
  length: number;
  body: Body;
  /** It holds my vehicle up. If not, it lets it through. */
  holds: boolean;
  now: BridgeNow;
  steep: number;
}

export class Drawbridges {
  private readonly bridges: Bridge[];
  private readonly solid: Map<Body, Bridge>;

  constructor(world: World, defs: readonly LevelDrawbridge[]) {
    this.bridges = defs.map((def) => ({ def, way: wayOf(def), length: lengthOf(def), body: addBridge(world, def), holds: false, now: bridgeAt(def, 0), steep: steepness(def, 0) }));
    this.solid = new Map(this.bridges.map((bridge) => [bridge.body, bridge]));
    world.on('pre-solve', (contact) => this.letBy(contact));
  }

  /** Before the physics step: sets each one turning to where it will be at `time`, and sees to my vehicle. */
  before({ time, dt, car, controls }: TwistContext): void {
    car.brakes = 1;
    const steer = Number(controls.right) - Number(controls.left);
    for (const bridge of this.bridges) {
      const wasOn = bridge.holds && this.isOn(bridge, car);
      bridge.now = bridgeAt(bridge.def, time);
      bridge.steep = steepness(bridge.def, time);
      const jumped = turnTo(bridge.body, { at: bridge.def.hinge, angle: bridge.way * bridge.steep }, dt);
      if (jumped && wasOn) setDown(car, bridge);
      bridge.holds = this.holdsUp(bridge, car);
      if (!this.isNear(bridge, car)) continue;
      this.tipOff(bridge, car, steer);
      this.clearTheEnd(bridge, car);
      if (car.rotor) this.holdOff(bridge, car);
    }
  }

  /** After it: what there is to hear. */
  after({ time, dt, me, tell }: TwistContext): void {
    for (const { def, now } of this.bridges) {
      const [x, y] = def.tip;
      if (Math.abs(x - me.x) > DRAWBRIDGE.earshot) continue;
      if (now.doing === bridgeAt(def, time - dt).doing) continue;
      if (now.doing === 'bell') tell('bridgeBell', x, y, def.id);
      else if (now.doing === 'falling') tell('bridgeFalling', def.hinge[0], def.hinge[1], def.id);
      else if (now.doing === 'down') tell('bridgeDown', x, y, def.id);
    }
  }

  /** My car is somewhere else now. */
  forget(): void {
    for (const bridge of this.bridges) bridge.holds = false;
  }

  /** Where my vehicle is, along the bridge from its hinge and up from its top, metres. */
  private placeOn({ body, way }: Bridge, { x, y }: { x: number; y: number }): { along: number; over: number } {
    const local = body.getLocalPoint(new Vec2(x, y));
    return { along: local.x * way, over: local.y };
  }

  private isNear({ def, length }: Bridge, car: Vehicle): boolean {
    return Math.abs(car.at().x - def.hinge[0]) < length + HOLDS_OFF * 2;
  }

  private isOn(bridge: Bridge, car: Vehicle): boolean {
    const { along, over } = this.placeOn(bridge, car.at());
    const from = Math.abs(car.chassis.getAngle()) > TAIL_UP ? -HALF_ON : 0;
    return along > from && along < bridge.length && over > 0 && over < RIDE_HEIGHT;
  }

  /** From on top only. Once it has hold of a vehicle it keeps it, until that's clear of it. */
  private holdsUp(bridge: Bridge, car: Vehicle): boolean {
    if (car.rotor && bridge.steep > HELICOPTER_RIDES_UNTIL * DEG) return false;
    if (bridge.holds) return this.placeOn(bridge, car.at()).over > 0;
    return [...corners(car.chassis), ...car.bodies().map((body) => body.getPosition())].every((point) => this.placeOn(bridge, point).over > ON_TOP);
  }

  private tipOff(bridge: Bridge, car: Vehicle, steer: number): void {
    const { now, steep, way } = bridge;
    const tipping = now.raised > 0 && steep > SLIDES_FROM * DEG;
    // It can't ride up as far as a car, so it's helped off sooner.
    const leaving = car.rotor !== null && (now.doing === 'bell' || now.doing === 'rising');
    if (!(tipping || leaving) || !bridge.holds || !this.isOn(bridge, car) || !car.isGrounded()) return;
    car.brakes = BRAKES;
    if (steer === way && steep < SLIDES_ALL_FROM * DEG) return;
    // With its nose on the road already, pushing it down the slope would only stand it on that.
    const noseOff = this.placeOn(bridge, car.at()).along < HALF_ON;
    push(car, noseOff ? new Vec2(-way, 0) : new Vec2(-way * Math.cos(steep), -Math.sin(steep)), SLIDE.speed);
  }

  /** Whoever is half on its far end goes back to the bank. */
  private clearTheEnd(bridge: Bridge, car: Vehicle): void {
    const { now, steep, way, length } = bridge;
    const goingUp = (now.doing === 'bell' && now.left < CLEARS.before) || (now.doing === 'rising' && steep < CLEARS.until * DEG);
    const { along, over } = this.placeOn(bridge, car.at());
    if (!goingUp || Math.abs(along - length) > HALF_ON || Math.abs(over) > RIDE_HEIGHT) return;
    if (-car.chassis.getLinearVelocity().x * way > WILL_MAKE_IT) return;
    push(car, new Vec2(way, 0), SLIDE.speed);
  }

  /** Stood up, it's a wall to a helicopter coming along from the left, and it stays clear of it. */
  private holdOff({ def, steep, way, length }: Bridge, car: Vehicle): void {
    const { x, y } = car.at();
    const up = y - def.hinge[1];
    if (steep < SHUTS_FROM * DEG || up < 0 || up > length * Math.sin(steep) + 1) return;
    const before = def.hinge[0] + (way * up) / Math.tan(steep) - x;
    if (before < 0 || before > HOLDS_OFF) return;
    const { x: vx } = car.chassis.getLinearVelocity();
    const most = before - HOLDS_OFF;
    if (vx > most) for (const body of car.bodies()) body.setLinearVelocity(new Vec2(most, body.getLinearVelocity().y));
  }

  private letBy(contact: Contact): void {
    const bridge = this.solid.get(contact.getFixtureA().getBody()) ?? this.solid.get(contact.getFixtureB().getBody());
    if (bridge && !bridge.holds) contact.setEnabled(false);
  }
}

/** Every corner of a hull and what's fitted to it, in the world. */
function corners(hull: Body): Vec2[] {
  const points: Vec2[] = [];
  for (let fixture = hull.getFixtureList(); fixture; fixture = fixture.getNext()) {
    const shape = fixture.getShape();
    if (shape instanceof Polygon) points.push(...shape.m_vertices.map((corner) => hull.getWorldPoint(corner)));
  }
  return points;
}

/** Gets all of a vehicle alike up to `speed` that way. A helicopter's rotor holds it where it is, so no push would do. */
function push(car: Vehicle, way: Vec2, speed: number): void {
  if (car.rotor) return car.bodies().forEach((body) => body.setLinearVelocity(new Vec2(way.x * speed, body.getLinearVelocity().y)));
  const going = Vec2.dot(car.chassis.getLinearVelocity(), way);
  const accel = Math.max(0, Math.min(SLIDE.most, SLIDE.gain * (speed - going)));
  for (const body of car.bodies()) body.applyForceToCenter(Vec2.mul(way, accel * body.getMass()), true);
}

/** The clock has jumped, and the bridge with it: down on the road behind its hinge. */
function setDown(car: Vehicle, { def, way }: Bridge): void {
  car.placeAt({ x: def.hinge[0] - way * 3, y: def.hinge[1] + 1 });
}

function addBridge(world: World, def: LevelDrawbridge): Body {
  const way = wayOf(def);
  const body = world.createBody({ type: 'kinematic', position: new Vec2(def.hinge[0], def.hinge[1]), angle: way * steepness(def, 0) });
  const far = way * (lengthOf(def) + DRAWBRIDGE.over);
  const near = -way * DRAWBRIDGE.over;
  const corners = [[near, 0], [far, 0], [far, -DRAWBRIDGE.thick], [near, -DRAWBRIDGE.thick]] as const;
  body.createFixture(new Polygon(corners.map(([x, y]) => new Vec2(x, y))), {
    friction: GROUND_FRICTION,
    filterCategoryBits: CATEGORY.mover,
    filterMaskBits: CATEGORY.car,
    userData: { kind: 'ground', id: def.id } satisfies FixtureTag,
  });
  return body;
}
