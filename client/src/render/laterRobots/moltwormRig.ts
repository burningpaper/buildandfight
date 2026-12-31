/**
 * Moltworm: a worm of hot rock. Underground only a cracked, glowing mound
 * shows. It bursts out head first with its body following along the arc
 * (wormPath.ts), then lies there panting, and sinks back in.
 *
 * Its art is the guide's at twice the size, so it stays sharp.
 */
import { Container, Graphics } from 'pixi.js';
import { MOLTWORM, ROBOTS, isUnderground, type Robot } from '../../../../shared/sim/robots/index.ts';
import { atSize, ease, piece, progress, type Moving, type RigFrame, type RigPlan, type RigSpec } from '../rigParts.ts';
import type { TextureSet } from '../textures.ts';
import { leapProgress, pointsBehind, type PathPoint } from './wormPath.ts';

const { radius, centreHeight } = ROBOTS.moltworm;
/** Sized so that the glow round its head is the simulation's hit circle. */
const UNITS = 108 / radius;
const spec: RigSpec = {
  unitsPerMetre: UNITS,
  originX: -12,
  originY: 0,
  originHeight: centreHeight,
  eyes: [{ x: -28, y: -36, r: 24 }],
  weakSpot: { x: -28, y: -36, r: 22 },
  top: -148,
};
const GROUND = centreHeight * UNITS;

/** The segments' sizes in the guide, from the neck to the tail; the piece is drawn at the first. */
const SIZES = [34.1, 32.2, 30.3, 28.4, 26.5, 24.6, 22.7, 20.8, 18.9];
/** How far behind the head each one is, metres: as spread out as in the guide when it leaps... */
const LEAPING = SIZES.map((_, i) => (i + 1) * 0.84);
/** ...and bunched up when it lies there. */
const LYING = SIZES.map((_, i) => 0.8 + i * 0.44);
const HINGE = { x: 40, y: 32 };
/** How long it takes to flop down after landing, and to sink in at the end of its rest, seconds. */
const FLOP = 0.35;
const SINK = 0.4;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A cracked mound of earth, and the glow in its cracks. */
function makeMound(t: TextureSet) {
  const root = new Container();
  const cracks = piece(t, 'moltworm-cracks', 0, 0);
  root.addChild(piece(t, 'moltworm-mound', 0, 0), cracks);
  return { root, cracks };
}

/** Lava spitting from the ground under it while it warns. Each blob hops up and falls back, as in the guide. */
function drawBubbles(g: Graphics, robot: Robot, calm: boolean): void {
  g.clear();
  if (robot.state !== 'warning') return;
  const boiling = progress(robot.timer, MOLTWORM.warning);
  for (let i = 0; i < 7; i++) {
    const hop = calm ? 0.35 + 0.1 * (i % 3) : (robot.timer / 0.6 + i * 0.37) % 1;
    const height = Math.sin(hop * Math.PI) * (50 + 90 * boiling);
    const size = (i % 2 ? 11 : 17) * (0.6 + 0.6 * boiling);
    const x = spec.originX + (i - 3) * 44;
    g.circle(x, GROUND - height, size * 1.7).fill({ color: 0xff8a2f, alpha: 0.4 });
    g.circle(x, GROUND - height, size).fill(0xffd35a);
  }
}

function jawAngle(robot: Robot, { clock, calm }: RigFrame): number {
  // Wide open until it has bitten somebody; then shut.
  if (robot.state === 'busy') return robot.leapHit ? 0.15 : -0.42;
  return calm ? -0.08 : -0.08 + 0.08 * Math.sin(clock * 8);
}

function build(root: Container, t: TextureSet): Moving {
  const body = new Container();
  // From the tail up, so each overlaps the one behind it.
  const segments = SIZES.map(() => piece(t, 'moltworm-segment', 0, 0));
  const head = new Container();
  const jaw = piece(t, 'moltworm-jaw', HINGE.x, HINGE.y);
  head.addChild(new Graphics().circle(spec.originX, 0, 108).fill({ color: 0xff8a2f, alpha: 0.4 }), jaw, piece(t, 'moltworm'));
  head.pivot.set(spec.originX, 0);
  body.addChild(...[...segments].reverse(), head);
  const mound = makeMound(t);
  const crumbs = [0.55, 0.36].map((size) => {
    const crumb = makeMound(t);
    crumb.root.scale.set(size);
    return crumb;
  });
  const bubbles = new Graphics();
  root.addChild(body, ...crumbs.map((c) => c.root), mound.root, bubbles);

  /** The height of the ground it leapt from: on landing, `robot.y` is where it came down. */
  let leftFrom: number | null = null;
  let lastLift = 0;
  let tunnelling = 0;
  let moundSize = 1;

  /** Puts something at a place in the level, `up` metres above the level's zero. */
  const place = (thing: Container, robot: Robot, x: number, up: number) => {
    thing.position.set(spec.originX - robot.facing * (x - robot.x) * UNITS, -(up - robot.y - robot.lift - centreHeight) * UNITS);
  };

  const showSegments = (robot: Robot, points: PathPoint[], sizeAt: (point: PathPoint, i: number) => number) => {
    segments.forEach((segment, i) => {
      const point = points[i]!;
      const size = sizeAt(point, i);
      segment.visible = size > 0.02;
      segment.scale.set(atSize((size * SIZES[i]!) / SIZES[0]!));
      segment.rotation = point.steep;
      place(segment, robot, point.x, point.y);
    });
  };

  const leap = (robot: Robot) => {
    const from = (leftFrom ??= robot.y);
    const at = leapProgress(robot, lastLift);
    const [neck, ...rest] = pointsBehind(robot, at, [0, ...LEAPING]);
    head.position.set(spec.originX, 0);
    head.rotation = neck!.steep;
    const points = rest.map((p) => ({ ...p, y: p.y + from + centreHeight }));
    // Each one swells as it comes out of the hole.
    showSegments(robot, points, (p) => progress(p.y - from, 0.65));
    place(mound.root, robot, robot.fromX, from);
    moundSize = 1.15;
  };

  const lie = (robot: Robot, { clock, calm }: RigFrame) => {
    const from = leftFrom ?? robot.y;
    const down = progress(robot.timer, FLOP);
    const sunk = 1 - progress(robot.open, SINK);
    const across = robot.toX - robot.fromX;
    const slope = Math.abs(across) > 0.5 ? (robot.y - from) / across : 0;
    const arc = pointsBehind(robot, 1, LEAPING);
    const points = arc.map((p, i) => {
      const x = robot.x - robot.facing * LYING[i]!;
      // As it sinks it shrinks towards the ground: the ground is drawn behind it, so it can't go under.
      const size = ((SIZES[i]! * 2) / UNITS) * (1 - sunk);
      const hump = 0.3 * (1 - sunk) * Math.max(0, Math.sin((i - 1) * 0.9));
      // It only leaves the ground when a silly weapon picks it up, and all of it goes.
      const y = robot.y + robot.lift + slope * (x - robot.x) + size + hump;
      return { x: mix(p.x, x, down), y: mix(p.y + from + centreHeight, y, down), steep: mix(p.steep, Math.cos(i * 0.9) * -0.25, down) };
    });
    const pant = (i: number) => (calm ? 1 : 1 + 0.06 * Math.sin(clock * 8 - i * 0.7));
    showSegments(robot, points, (_, i) => pant(i) * (1 - sunk));
    head.rotation = mix(neckAngle(robot), 0, down);
    head.position.set(spec.originX, (calm ? 0 : Math.sin(clock * 8) * 3) - 8 * down + sunk * GROUND);
    head.scale.set(1 - sunk);
    // The hole it came out of closes; at the end it digs a new one.
    place(mound.root, robot, sunk > 0 ? robot.x : robot.fromX, sunk > 0 ? robot.y : from);
    moundSize = sunk > 0 ? sunk : 1.15 * (1 - down);
  };

  /** Only the mound shows, rocking as it tunnels, with smaller ones settling behind it. */
  const tunnel = (robot: Robot, { dt, clock, calm }: RigFrame, roll: number) => {
    leftFrom = null;
    head.scale.set(1);
    const moving = Math.abs(roll) > 0.002;
    tunnelling = ease(tunnelling, moving ? 1 : 0, dt, 6);
    place(mound.root, robot, robot.x, robot.y);
    const swell = robot.state === 'warning' ? 1 + 0.45 * progress(robot.timer, MOLTWORM.warning) : 1;
    moundSize = ease(moundSize, swell, dt, 14);
    mound.root.rotation = calm ? 0 : Math.sin(clock * 13) * 0.05 * tunnelling;
    if (robot.state === 'warning' && !calm) mound.root.x += Math.sin(clock * 50) * 3;
  };

  return {
    face: head,
    animate(robot, frame, roll) {
      const under = isUnderground(robot);
      body.visible = !under;
      if (under) tunnel(robot, frame, roll);
      else if (robot.state === 'busy') leap(robot);
      else lie(robot, frame);
      lastLift = robot.lift;

      mound.root.visible = moundSize > 0.02;
      mound.root.scale.set(moundSize);
      const glow = robot.state === 'asleep' ? 0.3 : robot.state !== 'awake' || frame.calm ? 1 : 0.8 + 0.2 * Math.sin(frame.clock * 3.7);
      crumbs.forEach(({ root: crumb, cracks }, i) => {
        crumb.visible = under && tunnelling > 0.05;
        crumb.position.set(spec.originX + 185 + i * 115, GROUND);
        crumb.alpha = tunnelling;
        cracks.alpha = 0.7 - 0.3 * i;
      });
      mound.cracks.alpha = glow;
      jaw.rotation = jawAngle(robot, frame);
      drawBubbles(bubbles, robot, frame.calm);
    },
  };
}

/** How its head is tilted as it lands. */
function neckAngle(robot: Robot): number {
  return -Math.atan2(4 * robot.leapHeight, Math.abs(robot.toX - robot.fromX));
}

export const moltworm: RigPlan = { spec, build };
