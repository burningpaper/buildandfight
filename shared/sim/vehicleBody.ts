/**
 * What a vehicle is made of in the physics world: the shapes of its hull, a
 * box for every fitted part, and its wheels on their springs. This builds it,
 * once; vehicle.ts drives it.
 */
import { Box, Circle, Polygon, Vec2, WheelJoint, type Body, type Fixture, type World } from 'planck';
import { isHelicopter, isWalker, type Build } from '../build.ts';
import { HELICOPTER_ART, MOUNTS, ORIGIN_ART_Y, WALKER_ART, UNITS_PER_METRE } from '../mounts.ts';
import { partPlacements } from '../placements.ts';
import { CHASSIS_MASS_KG, LEGS_MASS_KG, PARTS, ROTOR_MASS_KG, isRolling, type AxleMountId, type PartId } from '../parts.ts';
import type { Tuning } from '../tuning.ts';
import type { Down } from './down.ts';
import { HoverPad } from './hover.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag, type Tread } from './physicsWorld.ts';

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
/** How much bigger the helicopter is drawn than flyer.svg. */
export const FLYER_SCALE = 1.3;

function flyerToArt([x, y]: [number, number]): [number, number] {
  const { body } = HELICOPTER_ART;
  return [body.x + x * FLYER_SCALE, body.y + y * FLYER_SCALE];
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

/** Between the jaws, in grab.svg. */
export const CLAW_IN_ART = { x: 0.8, y: 0.48 };

/** Parts' collision boxes are a little smaller than their art, so they don't snag. */
const PART_BOX_SCALE = 0.85;

/** How far past its box the drill can feel, in metres. */
const DRILL_SENSOR_REACH = 0.35;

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

export interface WheelRig {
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
  /** How much harder it pulls than a plain wheel. */
  pull: number;
  /** Set for a hover pad: what carries it over a gap. */
  hover: HoverPad | null;
}

/** What an axle's part rolls on. */
function treadOf(part: PartId | undefined): Tread {
  return part === 'paddle' || part === 'spikes' || part === 'hover' || part === 'ball' || part === 'monster' || part === 'toffee' || part === 'tracks' ? part : 'wheel';
}

/** The vehicle being built, and what every piece of it needs to know. */
export interface Frame {
  world: World;
  chassis: Body;
  build: Build;
  tuning: Tuning;
  owner: string;
  filter: object;
  down: Down;
}

/** `groupIndex`: a unique negative number per car, so a car's own pieces never collide. */
export function carFilter(groupIndex: number): object {
  return {
    filterGroupIndex: groupIndex,
    filterCategoryBits: CATEGORY.car,
    filterMaskBits: CATEGORY.ground | CATEGORY.prop | CATEGORY.boss | CATEGORY.mover,
  };
}

export function addHull(frame: Frame): void {
  const { chassis, build, owner, filter } = frame;
  if (isHelicopter(build)) return addHelicopterHull(frame);
  const walker = isWalker(build);
  const outline = (walker ? WALKER_HULL_ART : CHASSIS_OUTLINE_ART).map(([x, y]) => artToLocal(x, y));
  chassis.createFixture(new Polygon(outline), {
    ...filter,
    density: (CHASSIS_MASS_KG + (walker ? LEGS_MASS_KG : 0)) / polygonArea(outline),
    friction: walker ? WALKER_FRICTION : 0.6,
    userData: { kind: 'car', owner, id: 'chassis' } satisfies FixtureTag,
  });
}

/** The hull (with the rotor's weight), the tail boom and the skids. */
function addHelicopterHull({ chassis, build, owner, filter }: Frame): void {
  const turbo = build.parts.rotor === 'turbo' ? PARTS.turbo.massKg : 0;
  const hull = HULL_ART.map(([x, y]) => artToLocal(x, y));
  const tail = TAIL_ART.map(([x, y]) => artToLocal(x, y));
  const skids = SKIDS_ART.map(([x, y]) => artToLocal(x, y));
  const shapes: [string, Vec2[], number, number][] = [
    ['chassis', hull, (CHASSIS_MASS_KG * 0.85 + ROTOR_MASS_KG + turbo) / polygonArea(hull), 0.6],
    ['tail', tail, (CHASSIS_MASS_KG * 0.1) / polygonArea(tail), 0.6],
    ['skids', skids, (CHASSIS_MASS_KG * 0.05) / polygonArea(skids), SKID_FRICTION],
  ];
  for (const [id, points, density, friction] of shapes) {
    chassis.createFixture(new Polygon(points), {
      ...filter,
      density,
      friction,
      userData: { kind: 'car', owner, id } satisfies FixtureTag,
    });
  }
}

/** How far down the skids reach, from the chassis's own middle. */
export function skidsBottom(): number {
  return artToLocal(0, Math.max(...SKIDS_ART.map(([, y]) => y))).y;
}

/** Every fitted part but the wheels. */
export function addParts(frame: Frame): void {
  const { chassis, build, owner, filter } = frame;
  for (const { part, rect, mount } of partPlacements(build)) {
    if (isRolling(part)) continue;
    const hw = (rect.w / 2 / UNITS_PER_METRE) * PART_BOX_SCALE;
    const hh = (rect.h / 2 / UNITS_PER_METRE) * PART_BOX_SCALE;
    const centre = artToLocal(rect.x + rect.w / 2, rect.y + rect.h / 2);
    chassis.createFixture(new Box(hw, hh, centre), {
      ...filter,
      // A hull has its weight, but never catches on the top of a hill.
      isSensor: part === 'hull',
      density: PARTS[part].massKg / (4 * hw * hh),
      friction: isWalker(build) ? WALKER_FRICTION : 0.6,
      userData: { kind: 'car', owner, id: `${part}@${mount}` } satisfies FixtureTag,
    });
    if (part === 'drill' || part === 'saw') addBiteSensor(frame, part, hw, hh, centre);
  }
}

/**
 * The drill "works by itself on contact" (spec §6). Its box rarely presses
 * into a gentle rock pile, so a sensor a little bigger than the drill, mostly
 * forward and down, decides what it is touching. Sensors push nothing. A saw
 * blade has one too, for robots, logs and vines.
 */
function addBiteSensor({ chassis, owner, filter }: Frame, part: 'drill' | 'saw', hw: number, hh: number, centre: Vec2): void {
  const reach = DRILL_SENSOR_REACH;
  const sensorCentre = new Vec2(centre.x + reach / 2, centre.y - reach / 2);
  chassis.createFixture(new Box(hw + reach / 2, hh + reach / 2, sensorCentre), {
    ...filter,
    isSensor: true,
    density: 0,
    userData: { kind: 'car', owner, id: `${part}-sensor` } satisfies FixtureTag,
  });
}

export function addWheels(frame: Frame, torque: number): WheelRig[] {
  return (['rearAxle', 'frontAxle'] as const).filter((mount) => isRolling(frame.build.parts[mount])).map((mount) => addWheel(frame, mount, torque));
}

/** A wheel on its axle: a body of its own, on a sprung joint with a motor of `torque`. */
function addWheel({ world, chassis, build, tuning, owner, filter, down }: Frame, mount: AxleMountId, torque: number): WheelRig {
  const axle = MOUNTS.mounts[mount];
  const local = artToLocal(axle.x, axle.y);
  const position = chassis.getWorldPoint(local);
  const body = world.createBody({ type: 'dynamic', position });
  const tread = treadOf(build.parts[mount]);
  const r = { wheel: tuning.wheelRadiusM, paddle: tuning.paddleRadiusM, spikes: tuning.spikesRadiusM, hover: tuning.hoverRadiusM, ball: tuning.ballRadiusM, monster: tuning.monsterRadiusM, toffee: tuning.toffeeRadiusM, tracks: tuning.tracksRadiusM }[tread];
  const springMass = build.springs[mount] ? PARTS.spring.massKg : 0;
  body.createFixture(new Circle(r), {
    ...filter,
    density: (PARTS[tread].massKg + springMass) / (Math.PI * r * r),
    // Planck mixes friction as sqrt(a * b); this makes the mix equal tyreGrip.
    friction: (tuning.tyreGrip * tuning.tyreGrip) / GROUND_FRICTION,
    userData: { kind: 'wheel', owner, id: mount, tread } satisfies FixtureTag,
  });
  const joint = hangWheel({ world, chassis, tuning }, body, torque);
  const hover = tread === 'hover' ? new HoverPad(body, world, tuning, down) : null;
  return { mount, tread, body, joint, restLocalY: local.y, gearing: tuning.wheelRadiusM / r, pull: tread === 'monster' ? tuning.monsterPull : 1, hover };
}

/** Joins a wheel to the chassis, sprung, wherever it is now. */
function hangWheel({ world, chassis, tuning }: Pick<Frame, 'world' | 'chassis' | 'tuning'>, wheel: Body, torque: number): WheelJoint {
  const motor = { enableMotor: true, motorSpeed: 0, maxMotorTorque: torque };
  const spring = { frequencyHz: tuning.suspensionHz, dampingRatio: tuning.suspensionDamping };
  return world.createJoint(new WheelJoint({ ...motor, ...spring }, chassis, wheel, wheel.getPosition(), chassis.getWorldVector(new Vec2(0, 1)))) as WheelJoint;
}

/** A point on the chassis, as it is with the vehicle this way up (down.ts). */
export const mirrored = ({ x, y }: { x: number; y: number }, side: 1 | -1): Vec2 => new Vec2(x, y * side);

/** Turns the chassis, its parts and its wheels into their mirror image, top to bottom: what a vehicle on a ceiling is. Its angle stays as it was. */
export function mirrorShapes(frame: Pick<Frame, 'world' | 'chassis' | 'tuning'>, wheels: readonly WheelRig[], side: 1 | -1, torque: number): void {
  const { chassis, world } = frame;
  const fixtures: Fixture[] = [];
  for (let fixture = chassis.getFixtureList(); fixture; fixture = fixture.getNext()) fixtures.push(fixture);
  // The list is last one first.
  for (const fixture of fixtures.reverse()) {
    const corners = (fixture.getShape() as Polygon).m_vertices.map((corner) => mirrored(corner, -1));
    chassis.createFixture(new Polygon(corners), {
      density: fixture.getDensity(),
      friction: fixture.getFriction(),
      isSensor: fixture.isSensor(),
      filterGroupIndex: fixture.getFilterGroupIndex(),
      filterCategoryBits: fixture.getFilterCategoryBits(),
      filterMaskBits: fixture.getFilterMaskBits(),
      userData: fixture.getUserData(),
    });
    chassis.destroyFixture(fixture);
  }
  for (const wheel of wheels) {
    const axle = MOUNTS.mounts[wheel.mount];
    world.destroyJoint(wheel.joint);
    wheel.body.setTransform(chassis.getWorldPoint(mirrored(artToLocal(axle.x, axle.y), side)), wheel.body.getAngle());
    wheel.joint = hangWheel(frame, wheel.body, torque);
  }
}

/** The height of the middle of everything there is of it, wheels and legs too, from the chassis's own middle, metres: what it rolls about. */
export function middleOf(chassis: Body, wheels: readonly WheelRig[], legsBelow: number | null): number {
  const heights = wheels.flatMap(({ body, restLocalY }) => [restLocalY - radiusOf(body), restLocalY + radiusOf(body)]);
  for (let fixture = chassis.getFixtureList(); fixture; fixture = fixture.getNext()) {
    if (!fixture.isSensor()) heights.push(...(fixture.getShape() as Polygon).m_vertices.map(({ y }) => y));
  }
  if (legsBelow !== null) heights.push(-legsBelow);
  return (Math.min(...heights) + Math.max(...heights)) / 2;
}

const radiusOf = (wheel: Body): number => wheel.getFixtureList()!.getShape().getRadius();

/** How far its hull and parts stick out from its middle, metres. */
export function reachOf(build: Build): { back: number; front: number; below: number } {
  const points = WALKER_HULL_ART.map(([x, y]) => artToLocal(x, y));
  for (const { rect } of partPlacements(build)) points.push(artToLocal(rect.x, rect.y + rect.h), artToLocal(rect.x + rect.w, rect.y));
  const hullBottom = artToLocal(0, WALKER_ART.hull.y + WALKER_ART.hull.h).y;
  return {
    back: -Math.min(...points.map((p) => p.x)),
    front: Math.max(...points.map((p) => p.x)),
    below: -Math.min(hullBottom, ...points.map((p) => p.y)),
  };
}

/** The middle of the grabber's jaws, from the chassis's own middle, or null without one. */
export function clawOf(build: Build): Vec2 | null {
  const grab = partPlacements(build).find((p) => p.part === 'grab')?.rect;
  return grab ? artToLocal(grab.x + grab.w * CLAW_IN_ART.x, grab.y + grab.h * CLAW_IN_ART.y) : null;
}
