/**
 * A buggy in the physics world, built from a Build.
 *
 * The chassis is one rigid body. Every fitted part becomes a box fixture on
 * that body with the part's real mass, so a heavy engine on the roof really
 * does raise the centre of mass and make the car easier to tip. Wheels are
 * separate bodies on wheel joints: the joint's spring is the suspension and
 * its motor drives the car (spec §4: "suspension and a motor in one piece").
 *
 * A helicopter body has no wheels: its hull, tail and skids are fixtures on
 * the same chassis, and a Rotor (flight.ts) flies it.
 *
 * A walking robot has none either: its hull is the only fixture, and Legs
 * (legs.ts) hold it up off the ground and walk it along.
 *
 * Nothing here knows about drawing or input devices; the client reads
 * `pose()` to draw, and tests drive it with `setControls()`.
 */
import { Box, Circle, Polygon, Vec2, WheelJoint, type Body, type Contact, type World } from 'planck';
import { countPart, isHelicopter, isWalker, type Build } from '../build.ts';
import { HELICOPTER_ART, MOUNTS, ORIGIN_ART_Y, WALKER_ART, UNITS_PER_METRE } from '../mounts.ts';
import { partPlacements } from '../placements.ts';
import { CHASSIS_MASS_KG, LEGS_MASS_KG, PARTS, ROTOR_MASS_KG, isRolling, type AxleMountId, type PartId } from '../parts.ts';
import type { Tuning } from '../tuning.ts';
import { GUST, type Wind } from './gusts.ts';
import { FLIGHT, Rotor } from './flight.ts';
import { LEGS, Legs, type FootPose } from './legs.ts';
import { HoverPad } from './hover.ts';
import { Bounce } from './bounce.ts';
import { PROPELLER, Propeller } from './propeller.ts';
import { WATER, drawnIn, swimAlong, type WaterPush } from './water.ts';
import { CATEGORY, GROUND_FRICTION, footingBelow, isSandy, touchingSurface, type FixtureTag, type Tread } from './physicsWorld.ts';

/** The chassis body's origin, in chassis art units. */
export const ORIGIN_ART = { x: 320, y: ORIGIN_ART_Y };

/** The buggy body outline from chassis.svg, simplified to a convex shape. */
const CHASSIS_OUTLINE_ART: [number, number][] = [
  [70, 204], [98, 178], [250, 172], [390, 172], [544, 204], [562, 236], [554, 262], [78, 262],
];

/**
 * The helicopter's shapes, traced from flyer.svg and placed as HELICOPTER_ART
 * draws it (1.3× and moved), so they match the picture: the hull, the tail
 * boom, and the skids it lands on.
 */
function flyerToArt([x, y]: [number, number]): [number, number] {
  const { body } = HELICOPTER_ART;
  return [body.x + x * 1.3, body.y + y * 1.3];
}
const HULL_FLYER: [number, number][] = [[112, 146], [200, 98], [318, 92], [396, 156], [330, 204], [176, 204]];
const TAIL_FLYER: [number, number][] = [[12, 72], [44, 66], [130, 112], [130, 150], [34, 126]];
const SKIDS_FLYER: [number, number][] = [[84, 230], [336, 230], [336, 240], [84, 240]];
const HULL_ART = HULL_FLYER.map(flyerToArt);
const TAIL_ART = TAIL_FLYER.map(flyerToArt);
const SKIDS_ART = SKIDS_FLYER.map(flyerToArt);
/** Skids slide a little on the ground rather than gripping like tyres. */
const SKID_FRICTION = 0.5;

/** The walking robot's hull, traced from walker-hull.svg where WALKER_ART draws it. */
const WALKER_HULL_ART: [number, number][] = [
  [132, 149], [150, 106], [228, 77], [396, 77], [474, 106], [492, 149], [468, 235], [156, 235],
];
/** Slippery, so its hull slides up the face of a step instead of catching on it. */
const WALKER_FRICTION = 0.1;

/** On its roof, a car's middle is no higher than this above what it lies on, metres. */
const ROOF_REACH_M = 3;

/** Parked on something that moves, a car can keep up with it speeding up this much, m/s². */
const RIDING_BRAKE = 9;

/** Between the jaws, in grab.svg. */
export const CLAW_IN_ART = { x: 0.8, y: 0.48 };

/** Parts' collision boxes are a little smaller than their art, so they don't snag. */
const PART_BOX_SCALE = 0.85;

export interface Controls {
  left: boolean;
  right: boolean;
  boost: boolean;
  hop: boolean;
  /** Helicopters: climb. With a propeller: float down, or swim up. Optional, so car code and tests can leave it out. */
  lift?: boolean;
}

export const NO_CONTROLS: Controls = { left: false, right: false, boost: false, hop: false, lift: false };

export interface WheelPose {
  mount: AxleMountId;
  x: number;
  y: number;
  angle: number;
  /** How far the suspension is squashed, metres (positive = compressed). */
  compression: number;
}

export interface VehiclePose {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  wheels: WheelPose[];
  boosting: boolean;
  /** Boosting to the left, up a tower. Left out everywhere else. */
  boostingLeft?: boolean;
  /** 0..1, how charged the booster is. */
  boostCharge: number;
  grounded: boolean;
  /** Helicopters: climbing under Lift right now. With a propeller: Float is held. Optional, as older devices don't send it. */
  lifting?: boolean;
  /** A walking robot's soles: back, then front. */
  feet?: FootPose[];
}

/** Converts a point in chassis art units to chassis-local metres (y up). */
export function artToLocal(x: number, y: number): Vec2 {
  return new Vec2((x - ORIGIN_ART.x) / UNITS_PER_METRE, (ORIGIN_ART.y - y) / UNITS_PER_METRE);
}

function polygonArea(points: Vec2[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    twice += a.x * b.y - b.x * a.y;
  }
  return Math.abs(twice) / 2;
}

function normaliseAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

interface WheelRig {
  mount: AxleMountId;
  tread: Tread;
  body: Body;
  joint: WheelJoint;
  restLocalY: number;
  /**
   * The plain wheel's radius over this one's. A bigger paddle or spiked wheel spins
   * this much slower, with this much more torque, so it drives at the same
   * speed and pull as a wheel on ordinary ground.
   */
  gearing: number;
  /** Set for a hover pad: what carries it over a gap. */
  hover: HoverPad | null;
}

/** What an axle's part rolls on. */
function treadOf(part: PartId | undefined): Tread {
  return part === 'paddle' || part === 'spikes' || part === 'hover' || part === 'ball' ? part : 'wheel';
}

export class Vehicle {
  readonly chassis: Body;
  private readonly wheels: WheelRig[] = [];
  private readonly engines: number;
  private readonly wings: number;
  private readonly hasBooster: boolean;
  readonly canHop: boolean;
  /** Set for a helicopter body: it flies instead of driving. */
  readonly rotor: Rotor | null = null;
  /** Set for a walking robot: it walks instead of driving. */
  readonly legs: Legs | null = null;
  /** Set with a bouncy wheel on either axle. */
  private readonly bounce: Bounce | null = null;
  /** Set with a propeller on top. */
  readonly propeller: Propeller | null = null;
  /** The middle of the grabber's jaws, from the chassis's own middle. */
  private readonly claw: Vec2 | null;
  private controls: Controls = NO_CONTROLS;
  private motorSpeed = 0;
  private boostTimeLeft = 0;
  /** Which way the booster pushes: 1 is right. */
  private boostWay: 1 | -1 = 1;
  private rechargeTimeLeft = 0;
  private upsideDownTime = 0;
  private hopWasDown = false;
  private boostWasDown = false;

  constructor(
    private readonly world: World,
    readonly build: Build,
    spawn: { x: number; y: number },
    private readonly tuning: Tuning,
    readonly owner: string,
    /** A unique negative number per car, so a car's own pieces never collide. */
    groupIndex: number,
    /** Up a tower half the floors go left, so there the booster pushes whichever way you steer. */
    private readonly boostsBothWays = false,
  ) {
    this.engines = countPart(build, 'engine');
    this.wings = countPart(build, 'wing');
    this.hasBooster = build.parts.back === 'booster';
    this.canHop = Object.values(build.springs).some(Boolean);
    const grab = partPlacements(build).find((p) => p.part === 'grab')?.rect;
    this.claw = grab ? artToLocal(grab.x + grab.w * CLAW_IN_ART.x, grab.y + grab.h * CLAW_IN_ART.y) : null;

    const filter = {
      filterGroupIndex: groupIndex,
      filterCategoryBits: CATEGORY.car,
      filterMaskBits: CATEGORY.ground | CATEGORY.prop | CATEGORY.boss | CATEGORY.mover,
    };

    this.chassis = world.createBody({ type: 'dynamic', position: new Vec2(spawn.x, spawn.y) });
    if (isHelicopter(build)) {
      this.addHelicopterBody(filter);
      const skidsY = artToLocal(0, Math.max(...SKIDS_ART.map(([, y]) => y))).y;
      this.rotor = new Rotor(this.chassis, world, tuning, this.engines, skidsY, build.parts.rotor === 'turbo');
    } else {
      const walker = isWalker(build);
      const outline = (walker ? WALKER_HULL_ART : CHASSIS_OUTLINE_ART).map(([x, y]) => artToLocal(x, y));
      this.chassis.createFixture(new Polygon(outline), {
        ...filter,
        density: (CHASSIS_MASS_KG + (walker ? LEGS_MASS_KG : 0)) / polygonArea(outline),
        friction: walker ? WALKER_FRICTION : 0.6,
        userData: { kind: 'car', owner, id: 'chassis' } satisfies FixtureTag,
      });
    }

    for (const { part, rect, mount } of partPlacements(build)) {
      if (isRolling(part)) continue;
      const hw = (rect.w / 2 / UNITS_PER_METRE) * PART_BOX_SCALE;
      const hh = (rect.h / 2 / UNITS_PER_METRE) * PART_BOX_SCALE;
      const centre = artToLocal(rect.x + rect.w / 2, rect.y + rect.h / 2);
      this.chassis.createFixture(new Box(hw, hh, centre), {
        ...filter,
        density: PARTS[part].massKg / (4 * hw * hh),
        friction: isWalker(build) ? WALKER_FRICTION : 0.6,
        userData: { kind: 'car', owner, id: `${part}@${mount}` } satisfies FixtureTag,
      });
      if (part === 'drill' || part === 'saw') this.addBiteSensor(part, hw, hh, centre, filter);
    }

    for (const mount of ['rearAxle', 'frontAxle'] as const) {
      if (!isRolling(build.parts[mount])) continue;
      this.wheels.push(this.addWheel(mount, filter));
    }
    const balls = this.wheels.filter((w) => w.tread === 'ball').length;
    if (balls > 0) this.bounce = new Bounce(balls / 2, tuning);
    if (countPart(build, 'propeller') > 0) this.propeller = new Propeller(this.chassis, world, tuning);
    if (isWalker(build)) this.legs = new Legs(this.chassis, world, tuning, this.engines, this.reach());
  }

  /** How far its hull and parts stick out from its middle, metres. */
  private reach(): { back: number; front: number; below: number } {
    const points = WALKER_HULL_ART.map(([x, y]) => artToLocal(x, y));
    for (const { rect } of partPlacements(this.build)) points.push(artToLocal(rect.x, rect.y + rect.h), artToLocal(rect.x + rect.w, rect.y));
    const hullBottom = artToLocal(0, WALKER_ART.hull.y + WALKER_ART.hull.h).y;
    return {
      back: -Math.min(...points.map((p) => p.x)),
      front: Math.max(...points.map((p) => p.x)),
      below: -Math.min(hullBottom, ...points.map((p) => p.y)),
    };
  }

  /** The hull (with the rotor's weight), the tail boom and the skids. */
  private addHelicopterBody(filter: object): void {
    const turbo = this.build.parts.rotor === 'turbo' ? PARTS.turbo.massKg : 0;
    const hull = HULL_ART.map(([x, y]) => artToLocal(x, y));
    const tail = TAIL_ART.map(([x, y]) => artToLocal(x, y));
    const skids = SKIDS_ART.map(([x, y]) => artToLocal(x, y));
    const shapes: [string, Vec2[], number, number][] = [
      ['chassis', hull, (CHASSIS_MASS_KG * 0.85 + ROTOR_MASS_KG + turbo) / polygonArea(hull), 0.6],
      ['tail', tail, (CHASSIS_MASS_KG * 0.1) / polygonArea(tail), 0.6],
      ['skids', skids, (CHASSIS_MASS_KG * 0.05) / polygonArea(skids), SKID_FRICTION],
    ];
    for (const [id, points, density, friction] of shapes) {
      this.chassis.createFixture(new Polygon(points), {
        ...filter,
        density,
        friction,
        userData: { kind: 'car', owner: this.owner, id } satisfies FixtureTag,
      });
    }
  }

  /**
   * The drill "works by itself on contact" (spec §6). Its box rarely presses
   * into a gentle rock pile, so a sensor a little bigger than the drill, mostly
   * forward and down, decides what it is touching. Sensors push nothing. A saw
   * blade has one too, for robots, logs and vines.
   */
  private addBiteSensor(part: 'drill' | 'saw', hw: number, hh: number, centre: Vec2, filter: object): void {
    const reach = DRILL_SENSOR_REACH;
    const sensorCentre = new Vec2(centre.x + reach / 2, centre.y - reach / 2);
    this.chassis.createFixture(new Box(hw + reach / 2, hh + reach / 2, sensorCentre), {
      ...filter,
      isSensor: true,
      density: 0,
      userData: { kind: 'car', owner: this.owner, id: `${part}-sensor` } satisfies FixtureTag,
    });
  }

  private addWheel(mount: AxleMountId, filter: object): WheelRig {
    const { tuning } = this;
    const axle = MOUNTS.mounts[mount];
    const local = artToLocal(axle.x, axle.y);
    const position = this.chassis.getWorldPoint(local);
    const body = this.world.createBody({ type: 'dynamic', position });
    const tread = treadOf(this.build.parts[mount]);
    const r = { wheel: tuning.wheelRadiusM, paddle: tuning.paddleRadiusM, spikes: tuning.spikesRadiusM, hover: tuning.hoverRadiusM, ball: tuning.ballRadiusM }[tread];
    const springMass = this.build.springs[mount] ? PARTS.spring.massKg : 0;
    body.createFixture(new Circle(r), {
      ...filter,
      density: (PARTS[tread].massKg + springMass) / (Math.PI * r * r),
      // Planck mixes friction as sqrt(a * b); this makes the mix equal tyreGrip.
      friction: (tuning.tyreGrip * tuning.tyreGrip) / GROUND_FRICTION,
      userData: { kind: 'wheel', owner: this.owner, id: mount, tread } satisfies FixtureTag,
    });
    const joint = this.world.createJoint(
      new WheelJoint(
        {
          enableMotor: true,
          motorSpeed: 0,
          maxMotorTorque: this.driveTorque(),
          frequencyHz: tuning.suspensionHz,
          dampingRatio: tuning.suspensionDamping,
        },
        this.chassis,
        body,
        position,
        new Vec2(0, 1),
      ),
    ) as WheelJoint;
    const hover = tread === 'hover' ? new HoverPad(body, this.world, tuning) : null;
    return { mount, tread, body, joint, restLocalY: local.y, gearing: tuning.wheelRadiusM / r, hover };
  }

  /** Motor torque per wheel: more engines, more climbing power. */
  driveTorque(): number {
    return this.tuning.baseTorquePerWheel + this.engines * this.tuning.engineTorquePerWheel;
  }

  totalMass(): number {
    return this.chassis.getMass() + this.wheels.reduce((sum, w) => sum + w.body.getMass(), 0);
  }

  /** Centre of mass of the chassis and parts, in chassis-local metres. */
  localCentreOfMass(): Vec2 {
    return this.chassis.getLocalCenter();
  }

  setControls(controls: Controls): void {
    this.controls = controls;
    // It follows the steering all the way through a boost, so holding the other way is always a brake.
    if (this.boostsBothWays && controls.left !== controls.right) this.boostWay = controls.right ? 1 : -1;
  }

  isGrounded(): boolean {
    return this.legs?.standing || this.wheels.some((wheel) => touchesWorld(wheel.body)) || touchesWorld(this.chassis);
  }

  private wheelsOnGround(): boolean {
    return this.wheels.some((wheel) => touchesWorld(wheel.body));
  }

  /** Call once per physics step, before world.step(). */
  update(dt: number): void {
    this.updateBooster(dt);
    this.updateDrag();
    this.updatePropeller();
    if (this.rotor) {
      this.rotor.update({ left: this.controls.left, right: this.controls.right, lift: this.controls.lift ?? false }, dt);
      this.updateSelfRighting(dt);
      return;
    }
    if (this.legs) {
      this.legs.update(Number(this.controls.right) - Number(this.controls.left), this.isBoosting(), dt);
      return;
    }
    const gliding = this.updateHover();
    const onGround = this.wheelsOnGround() || gliding;
    this.updateMotors(dt, onGround);
    this.updateSand();
    this.updateSinking();
    const hopPressed = this.controls.hop && !this.hopWasDown;
    this.hopWasDown = this.controls.hop;
    this.updateBounce(dt, hopPressed);
    if (!onGround) this.updateAirControl();
    else if (hopPressed && !this.bounce?.busy) this.hop();
    this.updateSelfRighting(dt);
  }

  private updateBooster(dt: number): void {
    const pressed = this.controls.boost && !this.boostWasDown;
    this.boostWasDown = this.controls.boost;
    if (this.boostTimeLeft > 0) {
      this.boostTimeLeft -= dt;
      const forward = this.chassis.getWorldVector(new Vec2(this.boostWay, 0));
      this.chassis.applyForceToCenter(forward.mul(this.tuning.boosterForceN), true);
      if (this.boostTimeLeft <= 0) this.rechargeTimeLeft = this.tuning.boosterRechargeSeconds;
      return;
    }
    if (this.rechargeTimeLeft > 0) {
      this.rechargeTimeLeft -= dt;
      return;
    }
    if (pressed && this.hasBooster) this.boostTimeLeft = this.tuning.boosterSeconds;
  }

  isBoosting(): boolean {
    return this.boostTimeLeft > 0;
  }

  boostCharge(): number {
    if (!this.hasBooster) return 0;
    if (this.boostTimeLeft > 0) return 0;
    return 1 - Math.max(0, this.rechargeTimeLeft) / this.tuning.boosterRechargeSeconds;
  }

  private updateMotors(dt: number, onGround: boolean): void {
    const { tuning } = this;
    const throttle = Number(this.controls.right) - Number(this.controls.left);
    // Clockwise spin (negative) drives the car to the right.
    const target = -throttle * tuning.wheelTopSpin;
    const maxChange = (tuning.wheelTopSpin / tuning.wheelSpinUpSeconds) * dt;
    this.motorSpeed += Math.max(-maxChange, Math.min(maxChange, target - this.motorSpeed));

    const brake = this.brakeTorque();
    for (const { joint, gearing } of this.wheels) {
      joint.setSpringFrequencyHz(tuning.suspensionHz);
      joint.setSpringDampingRatio(tuning.suspensionDamping);
      // Motors fight the booster if left on (spec §5), and in the air they
      // would only twist the car, so the wheels roll freely then.
      if (this.isBoosting() || !onGround) {
        joint.enableMotor(false);
        continue;
      }
      joint.enableMotor(true);
      if (throttle === 0) {
        // Hold still on hills instead of rolling back down.
        this.motorSpeed = 0;
        joint.setMotorSpeed(0);
        joint.setMaxMotorTorque(brake / gearing);
      } else {
        joint.setMotorSpeed(this.motorSpeed * gearing);
        joint.setMaxMotorTorque(this.driveTorque() / gearing);
      }
    }
  }

  /** Torque per wheel that holds a parked car still. On a train or a crane it takes more, or the car would roll off as that speeds up. */
  private brakeTorque(): number {
    const usual = this.driveTorque() * this.tuning.holdTorqueFraction;
    if (!this.wheels.some(({ body }) => onMover(body))) return usual;
    return Math.max(usual, (this.totalMass() * RIDING_BRAKE * this.tuning.wheelRadiusM) / this.wheels.length);
  }

  /** Water holds everything back, the more the faster it goes (Deep Sea). */
  private updateDrag(): void {
    const { drag } = this.tuning;
    if (drag === 0) return;
    const share = drag / this.totalMass();
    for (const body of this.bodies()) body.applyForceToCenter(body.getLinearVelocity().clone().mul(-share * body.getMass()), true);
  }

  private updatePropeller(): void {
    const push = this.propeller?.push(this.controls.lift ?? false, this.throttle(), this.isGrounded());
    if (push) this.pushEverything(push.along, push.up);
  }

  private throttle(): number {
    return Number(this.controls.right) - Number(this.controls.left);
  }

  /** Speeds the whole vehicle up evenly, m/s², so it can't tip. */
  private pushEverything(along: number, up: number): void {
    for (const body of this.bodies()) body.applyForceToCenter(new Vec2(along * body.getMass(), up * body.getMass()), true);
  }

  /** Bubbles and currents (see sea.ts). Call once per step, after update(). */
  swim({ up, along, toMiddle }: WaterPush): void {
    const v = this.chassis.getLinearVelocity();
    const current = along * this.currentGain();
    if (up === null) return this.pushEverything(current, 0);
    const lift = Math.max(0, Math.min(WATER.maxLift, this.tuning.gravity + WATER.liftGain * (up - v.y)));
    const swimming = toMiddle === undefined ? swimAlong(this.throttle(), v.x) : drawnIn(toMiddle, v.x);
    // A helicopter already steers itself.
    this.pushEverything(current + (this.rotor ? 0 : swimming), lift);
    if (!this.rotor && !this.legs) this.levelOut(0, WATER.levelGain);
  }

  /** What each m/s of a current does to this vehicle, m/s². Feet hold on when they're standing still. */
  private currentGain(): number {
    if (this.rotor) return FLIGHT.pushGain * WATER.currentOnSteered;
    if (!this.legs?.standing) return WATER.currentOnWheels;
    return this.throttle() === 0 ? 0 : LEGS.pushGain * WATER.currentOnSteered;
  }

  /** Hover pads over a small gap hold the car up and push it on. True while any of them does. */
  private updateHover(): boolean {
    const push = Number(this.controls.right) - Number(this.controls.left);
    const share = this.totalMass() / Math.max(1, this.wheels.length);
    let gliding = false;
    for (const { body, hover } of this.wheels) if (hover?.carry(touchesWorld(body), share, push)) gliding = true;
    return gliding;
  }

  /** Sand drags at plain wheels (force = slowdown × speed, shared between the wheels). Paddle wheels push through, and hover pads float over it. */
  private updateSand(): void {
    const share = this.tuning.sandSlowdown / Math.max(1, this.wheels.length);
    for (const { body, tread } of this.wheels) {
      if (tread === 'paddle' || tread === 'hover' || !isSandy(touchingSurface(body))) continue;
      body.applyForceToCenter(body.getLinearVelocity().clone().mul(-share), true);
    }
  }

  /**
   * A sinking pit holds every car to a crawl: 3 m/s, or 6 m/s boosting or on
   * paddle wheels. Faster than that, it pulls the whole car back.
   */
  private updateSinking(): void {
    if (!this.inSinkingSand()) return;
    const { tuning } = this;
    const paddles = this.wheels.some((w) => w.tread === 'paddle');
    const cap = this.isBoosting() || paddles ? tuning.sinkFastSpeed : tuning.sinkSpeed;
    const velocity = this.chassis.getLinearVelocity();
    const speed = velocity.length();
    if (speed <= cap) return;
    const pull = (tuning.sinkHold * (speed - cap) * this.totalMass()) / speed;
    this.chassis.applyForceToCenter(velocity.clone().mul(-pull), true);
  }

  /** True while any wheel (or the car's body) is in a sinking pit. Hover pads float over it. */
  inSinkingSand(): boolean {
    return [this.chassis, ...this.wheels.filter((w) => w.tread !== 'hover').map((w) => w.body)].some((body) => touchingSurface(body) === 'sinking');
  }

  /** The axles whose wheels are in sand right now: the renderer kicks up dust there. */
  wheelsInSand(): AxleMountId[] {
    return this.wheels.filter((w) => isSandy(touchingSurface(w.body))).map((w) => w.mount);
  }

  /** The wheels throwing up sand, snow or moon dust behind them, for drawing. */
  wheelsKickingUp(): AxleMountId[] {
    return this.wheels
      .filter((w) => {
        const surface = touchingSurface(w.body);
        return isSandy(surface) || surface === 'snow' || surface === 'moondust';
      })
      .map((w) => w.mount);
  }

  /**
   * Wind carrying the vehicle (see gusts.ts): it takes the weight and brings
   * the speed towards the wind's. A helicopter already holds itself up, so
   * the wind hurries it along, and only lifts it when it is below the gust. Call once per step, after update().
   */
  blow(wind: Wind): void {
    const { gravity } = this.tuning;
    const v = this.chassis.getLinearVelocity();
    const along = Math.max(0, Math.min(GUST.maxPush, GUST.gain * (wind.vx - v.x)));
    const rise = Math.min(GUST.maxLift, GUST.gain * (wind.vy - v.y));
    const lift = this.rotor ? (wind.vy > 0 ? Math.max(0, rise) : 0) : Math.max(0, gravity + rise);
    for (const body of this.bodies()) {
      const mass = body.getMass();
      body.applyForceToCenter(new Vec2(along * mass, lift * mass), true);
    }
  }

  /** Bouncy wheels throw the car back up after a fall (see bounce.ts). */
  private updateBounce(dt: number, hopPressed: boolean): void {
    if (!this.bounce) return;
    const up = this.bounce.step(dt, {
      velocity: this.chassis.getLinearVelocity(),
      touching: this.wheelsOnGround(),
      normal: this.groundNormal(),
      ballTouching: this.wheels.some((w) => w.tread === 'ball' && touchesWorld(w.body)),
      hopHeld: this.canHop && this.controls.hop,
      hopPressed: this.canHop && hopPressed,
    });
    if (up === null) return;
    // Every piece goes up at the same speed and the car stops turning, so a
    // bounce never tips it, whatever it carries and whichever wheel is bouncy.
    for (const body of this.bodies()) {
      const v = body.getLinearVelocity();
      body.setLinearVelocity(new Vec2(v.x, Math.max(v.y, up)));
    }
    this.chassis.setAngularVelocity(0);
  }

  /** Which way the ground under the wheels faces: the most level of what they touch. Null in the air. */
  private groundNormal(): Vec2 | null {
    let best: Vec2 | null = null;
    for (const { body } of this.wheels) {
      const normal = normalUnder(body);
      if (normal && (!best || normal.y > best.y)) best = normal;
    }
    return best;
  }

  private hop(): void {
    if (!this.canHop) return;
    for (const body of this.bodies()) {
      const v = body.getLinearVelocity();
      body.setLinearVelocity(new Vec2(v.x, Math.max(v.y, 0) + this.tuning.hopSpeed));
    }
  }

  /**
   * In the air: left/right lean the car back or forward towards a set angle,
   * and with no button it gently levels itself (more firmly with wings, or after a bounce).
   * Both are a damped spring towards a target angle (`levelOut`), so nothing spins wildly.
   */
  private updateAirControl(): void {
    const { tuning } = this;
    // Right leans the nose down (clockwise, negative), left lifts it.
    const lean = Number(this.controls.left) - Number(this.controls.right);
    const bouncing = this.bounce?.flying ?? false;
    const mostLean = this.propeller?.turning ? Math.min(PROPELLER.leanDegrees, tuning.airTiltMaxDegrees) : tuning.airTiltMaxDegrees;
    const furthest = bouncing ? Math.min(tuning.bounceTiltMaxDegrees, mostLean) : mostLean;
    const target = (lean * furthest * Math.PI) / 180;
    const gain = lean !== 0 || bouncing ? tuning.airTiltGain : tuning.airLevelGain + this.wings * tuning.wingLevelGain;
    this.levelOut(target, gain);
  }

  /** A damped spring towards an angle. */
  private levelOut(target: number, gain: number): void {
    const angle = normaliseAngle(this.chassis.getAngle());
    const accel = gain * (target - angle) - 2 * Math.sqrt(gain) * this.chassis.getAngularVelocity();
    this.chassis.applyTorque(this.chassis.getInertia() * accel, true);
  }

  /** Upside down and nearly still for a while? Turn back over (spec §5). */
  private updateSelfRighting(dt: number): void {
    const angle = Math.abs(normaliseAngle(this.chassis.getAngle()));
    const upsideDown = angle > (100 * Math.PI) / 180;
    if (!upsideDown) {
      this.upsideDownTime = 0;
      return;
    }
    // Lying on its roof on a moving train, it's still as far as the train is concerned.
    const { x, y } = this.chassis.getPosition();
    const floor = footingBelow(this.world, x, y, ROOF_REACH_M);
    const speed = this.chassis.getLinearVelocity().clone().sub(new Vec2(floor?.vx ?? 0, floor?.vy ?? 0)).length();
    const still = speed < this.tuning.flipMaxSpeed && Math.abs(this.chassis.getAngularVelocity()) < 1.5;
    this.upsideDownTime = still ? this.upsideDownTime + dt : 0;
    if (this.upsideDownTime >= this.tuning.flipAfterSeconds) this.flipUpright();
  }

  /** Lifts the car a little, sets it upright and stops it. */
  flipUpright(): void {
    const p = this.chassis.getPosition();
    const way = this.boostWay;
    this.placeAt({ x: p.x, y: p.y + 1.2 });
    this.boostWay = way;
  }

  /** Puts the whole car, wheels included, upright at a point (respawns use this too). */
  placeAt(point: { x: number; y: number }): void {
    const position = new Vec2(point.x, point.y);
    this.chassis.setTransform(position, 0);
    for (const wheel of this.wheels) {
      const axle = MOUNTS.mounts[wheel.mount];
      wheel.body.setTransform(Vec2.add(position, artToLocal(axle.x, axle.y)), 0);
    }
    for (const body of this.bodies()) {
      body.setLinearVelocity(new Vec2(0, 0));
      body.setAngularVelocity(0);
      body.setAwake(true);
    }
    this.upsideDownTime = 0;
    this.motorSpeed = 0;
    this.boostWay = 1;
    for (const wheel of this.wheels) wheel.hover?.reset();
    this.bounce?.reset();
    this.rotor?.reset();
    this.legs?.reset();
  }

  pose(): VehiclePose {
    const p = this.chassis.getPosition();
    const v = this.chassis.getLinearVelocity();
    return {
      x: p.x,
      y: p.y,
      angle: this.chassis.getAngle(),
      vx: v.x,
      vy: v.y,
      boosting: this.isBoosting(),
      ...(this.isBoosting() && this.boostWay === -1 ? { boostingLeft: true } : {}),
      boostCharge: this.boostCharge(),
      grounded: this.isGrounded(),
      lifting: this.rotor?.isLifting() ?? this.propeller?.turning ?? false,
      ...(this.legs ? { feet: this.legs.feet() } : {}),
      wheels: this.wheels.map((wheel) => {
        const wp = wheel.body.getPosition();
        const local = this.chassis.getLocalPoint(wp);
        return {
          mount: wheel.mount,
          x: wp.x,
          y: wp.y,
          angle: wheel.body.getAngle(),
          compression: local.y - wheel.restLocalY,
        };
      }),
    };
  }

  bodies(): Body[] {
    return [this.chassis, ...this.wheels.map((w) => w.body)];
  }

  get hasMagnet(): boolean {
    return this.build.parts.nose === 'magnet';
  }

  /** The middle of the grabber's jaws, in the world, or null without one. */
  clawAt(): { x: number; y: number } | null {
    if (!this.claw) return null;
    const { x, y } = this.chassis.getWorldPoint(this.claw);
    return { x, y };
  }

  /** True with a saw blade on the nose. */
  get hasSaw(): boolean {
    return this.build.parts.nose === 'saw';
  }

  /**
   * The space the drill (or the saw blade) can reach, in world metres, or null without one.
   * Robots aren't touched by the drill's sensor (sensors don't feel other
   * sensors), so they check this box instead.
   */
  drillBox(): { minX: number; minY: number; maxX: number; maxY: number } | null {
    for (let fixture = this.chassis.getFixtureList(); fixture; fixture = fixture.getNext()) {
      const tag = fixture.getUserData() as FixtureTag | undefined;
      if (!isSensor(tag, this.owner, 'drill') && !isSensor(tag, this.owner, 'saw')) continue;
      const box = fixture.getAABB(0);
      return { minX: box.lowerBound.x, minY: box.lowerBound.y, maxX: box.upperBound.x, maxY: box.upperBound.y };
    }
    return null;
  }

  /**
   * What the drill is touching right now: the tags of every non-car fixture
   * pressed against the drill. Empty when no drill is fitted.
   */
  drillTouching(): FixtureTag[] {
    const touching: FixtureTag[] = [];
    for (let edge = this.chassis.getContactList(); edge; edge = edge.next ?? null) {
      const contact = edge.contact;
      if (!contact.isTouching()) continue;
      const a = contact.getFixtureA();
      const b = contact.getFixtureB();
      const tagA = a.getUserData() as FixtureTag | undefined;
      const tagB = b.getUserData() as FixtureTag | undefined;
      if (isSensor(tagA, this.owner, 'drill') && tagB) touching.push(tagB);
      else if (isSensor(tagB, this.owner, 'drill') && tagA) touching.push(tagA);
    }
    return touching;
  }

  destroy(): void {
    for (const body of this.bodies()) this.world.destroyBody(body);
  }
}

function isSensor(tag: FixtureTag | undefined, owner: string, part: 'drill' | 'saw'): boolean {
  return tag?.kind === 'car' && tag.owner === owner && tag.id === `${part}-sensor`;
}

/** How far past its box the drill can feel, in metres. */
const DRILL_SENSOR_REACH = 0.35;

/** The body's touches with anything that isn't a car. */
function* worldTouches(body: Body): Generator<Contact> {
  for (let edge = body.getContactList(); edge; edge = edge.next) {
    const contact = edge.contact;
    // A platform being passed through from below isn't touched.
    if (!contact.isTouching() || !contact.isEnabled()) continue;
    const other = contact.getFixtureA().getBody() === body ? contact.getFixtureB() : contact.getFixtureA();
    const tag = other.getUserData() as FixtureTag | undefined;
    if (tag?.kind === 'ground' || tag?.kind === 'prop') yield contact;
  }
}

function onMover(body: Body): boolean {
  for (const contact of worldTouches(body)) {
    if ([contact.getFixtureA(), contact.getFixtureB()].some((f) => (f.getUserData() as FixtureTag | null)?.deck)) return true;
  }
  return false;
}

function touchesWorld(body: Body): boolean {
  return !worldTouches(body).next().done;
}

/** Which way the most level thing under a wheel faces, or null if it touches nothing. */
function normalUnder(wheel: Body): Vec2 | null {
  let best: Vec2 | null = null;
  for (const contact of worldTouches(wheel)) {
    const manifold = contact.getWorldManifold(null);
    if (!manifold) continue;
    // Planck's normal points from fixture A to fixture B; this one points at the wheel.
    const towards = contact.getFixtureB().getBody() === wheel ? 1 : -1;
    const normal = new Vec2(manifold.normal.x * towards, manifold.normal.y * towards);
    if (!best || normal.y > best.y) best = normal;
  }
  return best;
}
