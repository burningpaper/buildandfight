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
 * Its shapes and pieces are put together in vehicleBody.ts.
 *
 * Nothing here knows about drawing or input devices; the client reads
 * `pose()` to draw, and tests drive it with `setControls()`.
 */
import { Vec2, type Body, type World } from 'planck';
import { countPart, engineCount, isHelicopter, isWalker, type Build } from '../build.ts';
import { MOUNTS } from '../mounts.ts';
import type { AxleMountId } from '../parts.ts';
import type { Tuning } from '../tuning.ts';
import { levelOut, wrapAngle } from './angles.ts';
import { Down, type Way } from './down.ts';
import { GUST, type Wind } from './gusts.ts';
import { FLIGHT, Rotor } from './flight.ts';
import { LEGS, Legs, STANDING_M, type FootPose } from './legs.ts';
import { Bounce } from './bounce.ts';
import { PROPELLER, Propeller } from './propeller.ts';
import { WATER, drawnIn, swimAlong, type WaterPush } from './water.ts';
import { isSandy, touchingSurface, type FixtureTag, type Surface, type Tread } from './physicsWorld.ts';
import { TurnOver, TURN_OVER } from './turnOver.ts';
import { normalUnder, onMover, touchesWorld } from './touches.ts';
import { addHull, addParts, addWheels, artToLocal, carFilter, clawOf, middleOf, mirrorShapes, mirrored, reachOf, skidsBottom, type Frame, type WheelRig } from './vehicleBody.ts';

export { CLAW_IN_ART, ORIGIN_ART } from './vehicleBody.ts';

/** Leaning more than this, it can't drive itself out of it: steeper than any slope in the game. */
const TIPPED_ANGLE = Math.PI / 3;
/** On its roof, a car's middle is no higher than this above what it lies on, metres. */
const ROOF_REACH_M = 3;

/** Parked on something that moves, a car can keep up with it speeding up this much, m/s². */
const RIDING_BRAKE = 9;

export interface Controls {
  left: boolean;
  right: boolean;
  boost: boolean;
  hop: boolean;
  /** Helicopters: climb. With a propeller: float down, or swim up. Optional, so car code and tests can leave it out. */
  lift?: boolean;
  /** Helicopters: sink. With neither, they stay at the height they were left at. */
  down?: boolean;
}

export const NO_CONTROLS: Controls = { left: false, right: false, boost: false, hop: false, lift: false, down: false };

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
  /** Boosting tail first: to the left, up a tower. Left out everywhere else. */
  boostingLeft?: boolean;
  /** How tall it looks, as a share of its height: -1 upside down on a ceiling, and in between while it rolls over (turnOver.ts). Left out the usual way up. */
  roll?: number;
  /** 0..1, how charged the booster is. */
  boostCharge: number;
  grounded: boolean;
  /** Helicopters: climbing under Lift right now. With a propeller: Float is held. Optional, as older devices don't send it. */
  lifting?: boolean;
  /** A walking robot's soles: back, then front. */
  feet?: FootPose[];
}

/** How toffee tyres cling (see `updateToffee`). */
const TOFFEE = {
  /** The steepest slope they hold on to, as the up share of the way it faces: about 66°. */
  steepest: 0.4,
  /** The share of the downhill pull they take away. */
  carries: 0.7,
  /** How hard they hold the car to the slope, m/s². */
  press: 4,
  /** A slope this much off level counts as a hill: about 12°. */
  hill: 0.2,
  /** How firmly the car is kept along the slope. */
  hold: 40,
};

/** What pushes when Boost is pressed. */
interface BoosterKind {
  forceN: number;
  seconds: number;
}

/** How much of a shove each tank track keeps off: two of them, and it hardly moves. */
const TRACK_HOLD = 0.45;

function boosterOn(build: Build, tuning: Tuning): BoosterKind | null {
  if (build.parts.back === 'twin') return { forceN: tuning.twinForceN, seconds: tuning.twinSeconds };
  return build.parts.back === 'booster' ? { forceN: tuning.boosterForceN, seconds: tuning.boosterSeconds } : null;
}

/** Where something else has put the vehicle, and how it's moving there (loop.ts). */
export interface Carried {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  /** Radians per second. */
  spin: number;
}

export class Vehicle {
  readonly chassis: Body;
  private readonly wheels: WheelRig[];
  private readonly engines: number;
  private readonly wings: number;
  private readonly booster: BoosterKind | null;
  readonly canHop: boolean;
  /** How firmly it holds itself still with nobody steering, 0 to 1. On a tilting deck it's let go of (twists/pirateCove.ts). */
  brakes = 1;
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
  /** Which way is down for this vehicle, and everything that holds it up. */
  readonly ground = new Down();
  /** What it rolls about when it turns over: the middle of it all, in its own heights from the chassis's middle, metres. */
  private readonly middle: number;
  /** On its way to a new ground, turning over. Null the rest of the time. */
  private turning: TurnOver | null = null;
  /** Where each wheel sits on the chassis while something else carries the vehicle along. Null while it drives itself. */
  private heldWheels: Vec2[] | null = null;
  private controls: Controls = NO_CONTROLS;
  private motorSpeed = 0;
  private boostTimeLeft = 0;
  /** Which way the booster pushes: 1 is right. */
  private boostWay: 1 | -1 = 1;
  private rechargeTimeLeft = 0;
  private tippedTime = 0;
  private hopWasDown = false;
  private boostWasDown = false;
  /** Something threw it up, and it hasn't landed since. */
  private thrown = false;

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
    this.engines = engineCount(build);
    this.wings = countPart(build, 'wing');
    this.booster = boosterOn(build, tuning);
    this.canHop = Object.values(build.springs).some(Boolean);
    this.claw = clawOf(build);

    this.chassis = world.createBody({ type: 'dynamic', position: new Vec2(spawn.x, spawn.y) });
    const frame: Frame = { world, chassis: this.chassis, build, tuning, owner, filter: carFilter(groupIndex), down: this.ground };
    addHull(frame);
    if (isHelicopter(build)) this.rotor = new Rotor(this.chassis, world, tuning, this.engines, skidsBottom(), this.ground, build.parts.rotor === 'turbo');
    addParts(frame);
    this.wheels = addWheels(frame, this.driveTorque());
    const balls = this.wheels.filter((w) => w.tread === 'ball').length;
    if (balls > 0) this.bounce = new Bounce(balls / 2, tuning);
    if (countPart(build, 'propeller') > 0) this.propeller = new Propeller(this.chassis, world, tuning, this.ground);
    if (isWalker(build)) this.legs = new Legs(this.chassis, world, tuning, this.engines, reachOf(build), this.ground);
    this.middle = middleOf(this.chassis, this.wheels, this.legs && STANDING_M);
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
    return this.heldWheels !== null || this.legs?.standing || this.wheels.some((wheel) => touchesWorld(wheel.body)) || touchesWorld(this.chassis);
  }

  private wheelsOnGround(): boolean {
    return this.wheels.some((wheel) => touchesWorld(wheel.body));
  }

  /** Call once per physics step, before world.step(). */
  update(dt: number): void {
    this.updateBooster(dt);
    if (this.heldWheels) return;
    if (this.turning) return this.floatAcross(this.turning, dt);
    this.updateDrag();
    this.updatePropeller();
    if (this.rotor) {
      this.rotor.update({ left: this.controls.left, right: this.controls.right, lift: this.controls.lift ?? false, down: this.controls.down ?? false }, dt);
      this.updateSelfRighting(dt);
      return;
    }
    if (this.legs) {
      this.legs.update(Number(this.controls.right) - Number(this.controls.left), this.isBoosting(), dt);
      return;
    }
    const gliding = this.updateHover();
    const onGround = this.wheelsOnGround() || gliding;
    if (onGround && this.ground.own(this.chassis.getLinearVelocity().y) <= 0) this.thrown = false;
    this.updateMotors(dt, onGround);
    this.updateToffee();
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
      this.chassis.applyForceToCenter(forward.mul(this.booster!.forceN), true);
      if (this.boostTimeLeft <= 0) this.rechargeTimeLeft = this.tuning.boosterRechargeSeconds;
      return;
    }
    if (this.rechargeTimeLeft > 0) {
      this.rechargeTimeLeft -= dt;
      return;
    }
    if (pressed && this.booster) this.boostTimeLeft = this.booster.seconds;
  }

  /** Not boosting, and charged: a boost doesn't carry on after coming back at a flag. */
  freshBooster(): void {
    this.boostTimeLeft = 0;
    this.rechargeTimeLeft = 0;
  }

  isBoosting(): boolean {
    return this.boostTimeLeft > 0;
  }

  boostCharge(): number {
    if (!this.booster) return 0;
    if (this.boostTimeLeft > 0) return 0;
    return 1 - Math.max(0, this.rechargeTimeLeft) / this.tuning.boosterRechargeSeconds;
  }

  private updateMotors(dt: number, onGround: boolean): void {
    const { tuning } = this;
    const throttle = Number(this.controls.right) - Number(this.controls.left);
    const heavy = this.hasMonsterWheels;
    const topSpin = this.topSpin();
    // Clockwise spin (negative) drives the car to the right, on a floor. On a ceiling it's the other way round.
    const target = -throttle * topSpin;
    const spinUpSeconds = heavy ? tuning.monsterSpinUpSeconds : tuning.wheelSpinUpSeconds;
    if (heavy) this.keepRolling(target);
    const maxChange = (topSpin / spinUpSeconds) * dt;
    this.motorSpeed += Math.max(-maxChange, Math.min(maxChange, target - this.motorSpeed));

    const brake = this.brakeTorque();
    for (const { joint, gearing, pull: ownPull } of this.wheels) {
      const pull = this.isLopsided ? 1 : ownPull;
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
        joint.setMaxMotorTorque((brake * pull) / gearing);
      } else {
        joint.setMotorSpeed(this.ground.own(this.motorSpeed * gearing));
        joint.setMaxMotorTorque((this.driveTorque() * pull) / gearing);
      }
    }
  }

  /** How fast the wheels can turn, radians per second. */
  private topSpin(): number {
    const { tuning } = this;
    const tracked = this.wheels.filter((w) => w.tread === 'tracks').length / Math.max(1, this.wheels.length);
    return tuning.wheelTopSpin * (this.hasMonsterWheels ? tuning.monsterTopSpeed : 1 - tracked * (1 - tuning.tracksTopSpeed));
  }

  /** The fastest it goes along the flat by itself, m/s. */
  topSpeed(): number {
    return this.rotor?.topSpeed() ?? this.legs?.topSpeed() ?? this.topSpin() * this.tuning.wheelRadiusM;
  }

  /**
   * Monster wheels take so long to spin up that a car already moving, whose
   * player lets go and presses again, would be braked by its own motors. So
   * they start from the speed it's rolling at.
   */
  private keepRolling(target: number): void {
    const rolling = -this.chassis.getLinearVelocity().x / this.tuning.wheelRadiusM;
    if (rolling * target <= 0 || Math.abs(rolling) <= Math.abs(this.motorSpeed)) return;
    this.motorSpeed = Math.sign(target) * Math.min(Math.abs(rolling), Math.abs(target));
  }

  /** Torque per wheel that holds a parked car still. On a train or a crane it takes more, or the car would roll off as that speeds up. */
  private brakeTorque(): number {
    const usual = this.driveTorque() * this.tuning.holdTorqueFraction * this.brakes;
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

  /**
   * Throws the whole vehicle up off its own ground at this speed, every piece
   * together and no longer turning, so it can't tip. It keeps level until it lands.
   */
  throwUp(speed: number): void {
    for (const body of this.bodies()) {
      const v = body.getLinearVelocity();
      body.setLinearVelocity(new Vec2(v.x, this.ground.own(Math.max(this.ground.own(v.y), speed))));
    }
    this.chassis.setAngularVelocity(0);
    this.thrown = true;
  }

  /**
   * How much of it is on this kind of ground, from 0 to 1: half, for a car
   * with one wheel there. Treads in `except` don't feel it.
   */
  shareOn(surface: Surface, except: readonly Tread[] = []): number {
    if (this.legs) return this.legs.surface === surface ? 1 : 0;
    if (this.rotor) return touchingSurface(this.chassis) === surface ? 1 : 0;
    return this.wheels.filter(({ body, tread }) => !except.includes(tread) && touchingSurface(body) === surface).length / Math.max(1, this.wheels.length);
  }

  /** Speeds the whole vehicle up evenly, m/s², so it can't tip. `up` is away from its own ground. */
  pushEverything(along: number, up: number): void {
    for (const body of this.bodies()) body.applyForceToCenter(new Vec2(along * body.getMass(), this.ground.own(up * body.getMass())), true);
  }

  /** Bubbles and currents (see sea.ts). Call once per step, after update(). */
  swim({ up, along, toMiddle }: WaterPush): void {
    const v = this.chassis.getLinearVelocity();
    const current = along * this.currentGain();
    if (up === null) return this.pushEverything(current, 0);
    this.rotor?.carriedUp();
    const lift = Math.max(0, Math.min(WATER.maxLift, this.tuning.gravity + WATER.liftGain * (up - v.y)));
    const swimming = toMiddle === undefined ? swimAlong(this.throttle(), v.x) : drawnIn(toMiddle, v.x);
    // A helicopter already steers itself.
    this.pushEverything(current + (this.rotor ? 0 : swimming), lift);
    if (!this.rotor && !this.legs) levelOut(this.chassis, 0, WATER.levelGain);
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

  /**
   * Toffee sticks to what it rolls on: it presses the car to the slope, takes
   * most of its weight on a steep one, and keeps its wheels down, so a strong
   * engine doesn't tip it over backwards. Two such tyres do it all, one half.
   */
  private updateToffee(): void {
    const sticky = this.wheels.filter((w) => w.tread === 'toffee');
    if (!sticky.some(({ body }) => touchesWorld(body))) return;
    const ground = this.groundNormal();
    if (!ground || ground.y < TOFFEE.steepest) return;
    const share = sticky.length / this.wheels.length;
    // Up the slope, as long as the slope is steep: nothing on the flat.
    const uphill = new Vec2(-ground.x * ground.y, ground.x * ground.x).mul(this.tuning.gravity * TOFFEE.carries * share);
    const press = ground.clone().mul(-TOFFEE.press * share);
    this.pushEverything(uphill.x + press.x, uphill.y + press.y);
    if (Math.abs(ground.x) > TOFFEE.hill) this.ground.levelOut(this.chassis, Math.atan2(-ground.x, ground.y), TOFFEE.hold * share);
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
    if (lift > 0) this.rotor?.carriedUp();
    for (const body of this.bodies()) {
      const mass = body.getMass();
      body.applyForceToCenter(new Vec2(along * mass, lift * mass), true);
    }
  }

  /** Bouncy wheels throw the car back up after a fall (see bounce.ts). */
  private updateBounce(dt: number, hopPressed: boolean): void {
    if (!this.bounce) return;
    const { x, y } = this.chassis.getLinearVelocity();
    const up = this.bounce.step(dt, {
      velocity: { x, y: this.ground.own(y) },
      touching: this.wheelsOnGround(),
      normal: this.groundNormal(),
      ballTouching: this.wheels.some((w) => w.tread === 'ball' && touchesWorld(w.body)),
      hopHeld: this.canHop && this.controls.hop,
      hopPressed: this.canHop && hopPressed,
    });
    if (up === null) return;
    // Every piece goes up at the same speed and the car stops turning, so a
    // bounce never tips it, whatever it carries and whichever wheel is bouncy.
    this.throwUp(up);
  }

  /** Which way the ground under the wheels faces, in its own heights: the most level of what they touch. Null in the air. */
  private groundNormal(): Vec2 | null {
    let best: Vec2 | null = null;
    for (const { body } of this.wheels) {
      const normal = normalUnder(body, this.ground);
      if (normal && (!best || normal.y > best.y)) best = normal;
    }
    return best;
  }

  private hop(): void {
    if (!this.canHop) return;
    for (const body of this.bodies()) {
      const v = body.getLinearVelocity();
      body.setLinearVelocity(new Vec2(v.x, this.ground.own(Math.max(this.ground.own(v.y), 0) + this.tuning.hopSpeed)));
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
    const bouncing = this.thrown || (this.bounce?.flying ?? false);
    const mostLean = this.propeller?.turning ? Math.min(PROPELLER.leanDegrees, tuning.airTiltMaxDegrees) : tuning.airTiltMaxDegrees;
    const furthest = bouncing ? Math.min(tuning.bounceTiltMaxDegrees, mostLean) : mostLean;
    const target = (lean * furthest * Math.PI) / 180;
    const gain = lean !== 0 || bouncing ? tuning.airTiltGain : tuning.airLevelGain + this.wings * tuning.wingLevelGain;
    this.ground.levelOut(this.chassis, target, gain);
  }

  /** Upside down, or stood on its nose or tail, and nearly still for a while? Turn back over (spec §5). */
  private updateSelfRighting(dt: number): void {
    const angle = Math.abs(this.ground.lean(this.chassis));
    if (angle < TIPPED_ANGLE) {
      this.tippedTime = 0;
      return;
    }
    // Lying on its roof on a moving train, it's still as far as the train is concerned.
    const { x, y } = this.chassis.getPosition();
    const floor = this.ground.footing(this.world, x, this.ground.own(y), ROOF_REACH_M);
    const speed = this.chassis.getLinearVelocity().clone().sub(new Vec2(floor?.vx ?? 0, this.ground.own(floor?.vy ?? 0))).length();
    const still = speed < this.tuning.flipMaxSpeed && Math.abs(this.chassis.getAngularVelocity()) < 1.5;
    this.tippedTime = still ? this.tippedTime + dt : 0;
    if (this.tippedTime >= this.tuning.flipAfterSeconds) this.flipUpright();
  }

  /** Lifts the car a little, sets it upright and stops it. */
  flipUpright(): void {
    const p = this.chassis.getPosition();
    const way = this.boostWay;
    this.putDown({ x: p.x, y: p.y + this.ground.own(1.2) });
    this.boostWay = way;
  }

  /** Puts the whole car, wheels included, upright at a point (respawns use this too). */
  placeAt(point: { x: number; y: number }): void {
    this.setDown(1);
    this.putDown(point);
  }

  /** The same, but the right way up for wherever it is: on a ceiling, its wheels are on top. */
  private putDown(point: { x: number; y: number }): void {
    const position = new Vec2(point.x, point.y);
    this.turning = null;
    this.heldWheels = null;
    if (this.ground.side !== this.ground.way) this.mirror();
    this.chassis.setTransform(position, 0);
    for (const wheel of this.wheels) {
      const axle = MOUNTS.mounts[wheel.mount];
      wheel.body.setTransform(Vec2.add(position, mirrored(artToLocal(axle.x, axle.y), this.ground.side)), 0);
    }
    for (const body of this.bodies()) {
      body.setLinearVelocity(new Vec2(0, 0));
      body.setAngularVelocity(0);
      body.setAwake(true);
    }
    this.tippedTime = 0;
    this.motorSpeed = 0;
    this.boostWay = 1;
    this.forgetGround();
  }

  /** What it stood on is somewhere else now. */
  private forgetGround(): void {
    this.thrown = false;
    for (const wheel of this.wheels) wheel.hover?.reset();
    this.bounce?.reset();
    this.rotor?.reset();
    this.legs?.reset();
  }

  // ---------------------------------------------------------------- upside down (upsideDown.ts)

  /** Which way is down for it: 1 as usual, -1 up the screen. */
  get down(): Way {
    return this.ground.way;
  }

  /** On its way across to a new ground. */
  get floating(): boolean {
    return this.turning !== null;
  }

  /** How far it leans from the right way up, −π..π, whichever way up that is. */
  lean(): number {
    return this.ground.lean(this.chassis);
  }

  /** Something to stand on within `depth` metres, the way it falls. */
  hasGroundWithin(depth: number): boolean {
    const { x, y } = this.chassis.getPosition();
    return this.ground.footing(this.world, x, this.ground.own(y), depth) !== null;
  }

  /** Down is the other way from now on: it floats across, turning over, and lands on its wheels. */
  turnOver(way: Way): void {
    if (way === this.ground.way) return;
    this.setDown(way);
    this.forgetGround();
    this.legs?.dangle();
    for (const body of this.bodies()) body.setGravityScale(0);
    this.turning = new TurnOver(this.chassis, this.ground, this.roll());
  }

  /** How tall it looks (VehiclePose.roll). */
  private roll(): number {
    return this.turning?.roll ?? this.ground.side;
  }

  /** From here on its wheels are on the other side of it. It takes up the same room as before. */
  private mirror(): void {
    const { chassis, ground } = this;
    chassis.setTransform(Vec2.add(chassis.getPosition(), chassis.getWorldVector(new Vec2(0, 2 * this.middle * ground.side))), chassis.getAngle());
    ground.side = ground.side === 1 ? -1 : 1;
    mirrorShapes({ world: this.world, chassis, tuning: this.tuning }, this.wheels, ground.side, this.driveTorque());
  }

  private setDown(way: Way): void {
    this.ground.way = way;
    for (const body of this.bodies()) body.setGravityScale(way);
  }

  private floatAcross(turning: TurnOver, dt: number): void {
    const { vx, vy, spin } = turning.step(dt, this.throttle());
    if (Math.sign(turning.roll) !== this.ground.side) this.mirror();
    this.moveAsOne(this.chassis.getWorldCenter(), vx, vy, spin);
    this.legs?.dangle();
    // A helicopter stays wherever it has finished turning; the rest come down gently.
    const arrived = this.rotor !== null || this.hasGroundWithin(TURN_OVER.arrivedM);
    if (!turning.tooLong && !(turning.turned && arrived)) return;
    this.turning = null;
    // Nothing to land on, and not yet round: it finishes here.
    if (this.ground.side !== this.ground.way) this.mirror();
    this.setDown(this.ground.way);
    // Other things expect a vehicle that's level to be at 0, not at a whole turn.
    this.chassis.setTransform(this.chassis.getPosition(), wrapAngle(this.chassis.getAngle()));
    this.rotor?.stayHere();
  }

  /** Every piece of it moving like one solid thing, turning about `middle`. */
  private moveAsOne(middle: Vec2, vx: number, vy: number, spin: number): void {
    for (const body of this.bodies()) {
      const { x, y } = Vec2.sub(body.getWorldCenter(), middle);
      body.setLinearVelocity(new Vec2(vx - spin * y, vy + spin * x));
    }
    this.chassis.setAngularVelocity(spin);
  }

  // ---------------------------------------------------------------- carried along (loop.ts)

  /** From now on it only goes where `carry` puts it. */
  takeHold(): void {
    this.heldWheels = this.wheels.map(({ body }) => this.chassis.getLocalPoint(body.getPosition()));
  }

  /** Call once per step, after world.step(), until `letGo`. `travelled`, metres: how far its wheels have rolled, or its feet have run. */
  carry({ x, y, angle, vx, vy, spin }: Carried, travelled: number): void {
    const middle = new Vec2(x, y);
    this.chassis.setTransform(middle, angle);
    const speed = vx * Math.cos(angle) + vy * Math.sin(angle);
    this.wheels.forEach(({ body, gearing }, i) => {
      body.setTransform(this.chassis.getWorldPoint(this.heldWheels![i]!), body.getAngle());
      body.setAngularVelocity((-speed / this.tuning.wheelRadiusM) * gearing);
    });
    this.moveAsOne(middle, vx, vy, spin);
    this.legs?.runAlong(travelled);
  }

  /** Something has hold of it, and it goes where that puts it. */
  get held(): boolean {
    return this.heldWheels !== null;
  }

  /** It drives itself again, from wherever it is and as fast as it's going. */
  letGo(): void {
    this.heldWheels = null;
  }

  /** What the booster is doing for it right now, m/s², towards its nose. */
  boostPush(): number {
    return this.isBoosting() ? (this.booster!.forceN * this.boostWay) / this.totalMass() : 0;
  }

  /** Just where its middle is. `pose()` works out a good deal more, so it's for drawing and for the other device. */
  at(): { x: number; y: number } {
    const { x, y } = this.chassis.getPosition();
    return { x, y };
  }

  /**
   * Where a point on it is drawn, given where it is on the chassis. Just there,
   * but for while it rolls over: then it's squashed towards its middle.
   */
  private drawn(local: Vec2): Vec2 {
    const { side } = this.ground;
    const middle = this.middle * side;
    return this.chassis.getWorldPoint(new Vec2(local.x, middle + (local.y - middle) * Math.abs(this.roll())));
  }

  pose(): VehiclePose {
    const roll = this.roll();
    const p = this.turning ? this.drawn(new Vec2(0, 0)) : this.chassis.getPosition();
    const v = this.chassis.getLinearVelocity();
    return {
      x: p.x,
      y: p.y,
      angle: this.chassis.getAngle(),
      vx: v.x,
      vy: v.y,
      boosting: this.isBoosting(),
      ...(this.isBoosting() && this.boostWay === -1 ? { boostingLeft: true } : {}),
      ...(roll === 1 ? {} : { roll }),
      boostCharge: this.boostCharge(),
      grounded: this.isGrounded(),
      lifting: this.rotor?.isLifting() ?? this.propeller?.turning ?? false,
      ...(this.legs ? { feet: this.feet() } : {}),
      wheels: this.wheels.map((wheel) => {
        const local = this.chassis.getLocalPoint(wheel.body.getPosition());
        const wp = this.turning ? this.drawn(local) : wheel.body.getPosition();
        return {
          mount: wheel.mount,
          x: wp.x,
          y: wp.y,
          angle: wheel.body.getAngle(),
          compression: local.y * this.ground.side - wheel.restLocalY,
        };
      }),
    };
  }

  private feet(): FootPose[] {
    const feet = this.legs!.feet();
    return this.turning ? feet.map(({ x, y }) => this.drawn(this.chassis.getLocalPoint(new Vec2(x, y)))).map(({ x, y }) => ({ x, y })) : feet;
  }

  bodies(): Body[] {
    return [this.chassis, ...this.wheels.map((w) => w.body)];
  }

  /** How much of a robot's shove it feels. */
  get shoveShare(): number {
    return 1 - this.wheels.filter((w) => w.tread === 'tracks').length * TRACK_HOLD;
  }

  get hasMagnet(): boolean {
    return this.build.parts.nose === 'magnet';
  }

  /** The middle of the grabber's jaws, in the world, or null without one. */
  clawAt(): { x: number; y: number } | null {
    if (!this.claw) return null;
    const { x, y } = this.chassis.getWorldPoint(mirrored(this.claw, this.ground.side));
    return { x, y };
  }

  /** One monster wheel, and one of another kind. It gets none of the extra pull: with it, Whispering Woods could be rushed. */
  private get isLopsided(): boolean {
    return this.hasMonsterWheels && this.wheels.some(({ tread }) => tread !== 'monster');
  }

  private get hasMonsterWheels(): boolean {
    return this.wheels.some(({ tread }) => tread === 'monster');
  }

  hasMonsterWheel(mount: AxleMountId): boolean {
    return this.wheels.some((wheel) => wheel.mount === mount && wheel.tread === 'monster');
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
