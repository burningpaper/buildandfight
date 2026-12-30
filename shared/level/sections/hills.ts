/**
 * Green Hills' sections. Each starts where the road has got to, adds its
 * ground (and any chest or flag that belongs to its shape), and reports the
 * places tests and levels need to know about: where a lip is, how high a
 * cave floor sits.
 *
 * Robots and trees are left to the level, which places them by distance from
 * a section's start, so the same section can be used again with a different
 * fight on it.
 *
 * A side-on level can't have a true fork: a car always rides the top surface.
 * So the optional bits are built in layers:
 *
 * - A booster gap lands on a rock arch, where a chest can sit. Falling short
 *   drops you onto the lower road, which runs under the arch and out the
 *   other side, so you rejoin the main road just after the chest.
 * - A cave is under the road. Cracked rocks plug a hole in the road as a
 *   gentle mound anyone can drive over. A drill smashes them and you drop in.
 *   Drive on and hop up a 1 m step to the chest. The step drops 1.5 m into
 *   the exit pit, so nobody can sneak in the back way from the pit.
 * - A driller without a spring can't climb the step. They aren't trapped: the
 *   "stuck" button takes them back to the last flag.
 */
import type { PartId } from '../../parts.ts';
import type { LevelBuilder } from '../builder.ts';
import { JUMP, ramp, rampFoot, slope, type GroundPoint } from '../features.ts';

const DEG = Math.PI / 180;

/**
 * The cave's hole in the road. A driller arriving at full speed (14 m/s)
 * smashes the rocks while already climbing their mound, and sails over an
 * 8 m hole; at 10 m it drops in. Much wider and the cave floor is long
 * enough to build up speed and bump up the step without a spring (12 m does).
 */
const HOLE_WIDTH = 10;

/** A chest a section can hold: its saved id and the part inside. */
export interface ChestSpec {
  id: string;
  part: PartId;
}

/** Little bumps, `count` of them, each `width` long and `height` tall. */
export function bumps(fromX: number, y: number, count: number, width: number, height: number): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (let i = 0; i < count; i++) {
    for (let s = 1; s <= 8; s++) {
      const t = s / 8;
      points.push([fromX + (i + t) * width, y + height * Math.sin(Math.PI * t) ** 2]);
    }
  }
  return points;
}

/** Gentle rolling hills: `count` humps of `width`, each `height` tall. */
export function rolling(fromX: number, y: number, count: number, width: number, height: number): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (let i = 0; i < count; i++) {
    for (let s = 1; s <= 10; s++) {
      const t = s / 10;
      points.push([fromX + (i + t) * width, y + (height * (1 - Math.cos(2 * Math.PI * t))) / 2]);
    }
  }
  return points;
}

/**
 * The opening: 16 m of flat (bumps and all), a little jump, and a 20° hill
 * with a flat top. The level's start flag stands 12 m in from the back wall.
 * Ends just over the hilltop's far edge.
 */
export function startHill(b: LevelBuilder, options: { hillHeight: number; chest?: ChestSpec; flag?: string }) {
  const o = b.x + 12;
  const y0 = b.y;
  const hillTop = y0 + options.hillHeight;
  const hillFoot = o + 32;
  const hillTopEnd = o + 58;
  const points: GroundPoint[] = [[o + 4, y0], ...bumps(o + 4, y0, 3, 4, 0.3), [o + 20, y0]];
  const smallJump = ramp(o + 20, y0, 12, 0.7);
  points.push(...smallJump.points, [smallJump.lip[0] + 0.7 / Math.tan(8 * DEG), y0], [hillFoot, y0]);
  points.push(...rampFoot(hillFoot, y0, 20, 6));
  const climbFrom = points[points.length - 1]!;
  const climbTo = slope(climbFrom, 20, (hillTop - 0.6 - climbFrom[1]) / Math.sin(20 * DEG));
  const [cx, cy] = climbTo;
  points.push(climbTo, [cx + 1.2, cy + 0.35], [cx + 2.4, cy + 0.52], [cx + 3.4, hillTop]);
  points.push([hillTopEnd, hillTop], [hillTopEnd + 1, hillTop - 0.1], [hillTopEnd + 2, hillTop - 0.3]);
  b.road(points);
  b.flag('start', o, y0);
  if (options.chest) b.chest({ ...options.chest, x: o + 52, y: hillTop });
  if (options.flag) b.flag(options.flag, o + 57, hillTop);
  return { start: o, hillFoot, hillTopEnd, hillTop };
}

/**
 * Room under an arch. A car needs 2.4 m, but a walking robot bobs as it
 * strides and a helicopter tips its nose: at 2.7 m both hit the edge.
 */
const ARCH_ROOM_M = 3.4;
/** How long the slope past the cave's step is. */
const PAST_STEP_M = 4;

/**
 * Down at 15° by `drop`, a flat run-up, and the booster ramp over a 17 m gap
 * onto a rock arch. The lower road runs on under the arch. Ends on the lower
 * road just past the arch, `JUMP.lowerRoadDrop` below the lip.
 */
export function boosterGap(b: LevelBuilder, options: { drop: number; rampAt: number; chest?: ChestSpec; flag?: string }) {
  const from = b.end;
  const runUp = from[1] - options.drop;
  const rampStart = from[0] + options.rampAt;
  const down = slope(from, -15, options.drop / Math.sin(15 * DEG));
  const jump = ramp(rampStart, runUp);
  b.road([down, [down[0] + 1, runUp], [rampStart, runUp], ...jump.points]);

  const [lipX, lip] = jump.lip;
  const road = lip - JUMP.lowerRoadDrop;
  const archCeiling = road + ARCH_ROOM_M;
  const archFoot = runUp + 0.2;
  const farX = lipX + JUMP.gapWidth;
  const archTopEnd = farX + 7;
  const archEnd = archTopEnd + (lip - archFoot) / Math.tan(15 * DEG);
  const arch: GroundPoint[] = [[farX, archCeiling], [farX, lip], [archTopEnd, lip], [archEnd, archFoot], [archEnd, archCeiling]];

  b.roadOnly([[lipX, road], [archEnd + 2, road]]);
  b.skyline([[lipX, road], [farX, road], ...arch.slice(1, 4), [archEnd, road], [archEnd + 2, road]]);
  b.stroke(b.edgeStyle, [[lipX, road], [farX, road]]);
  b.stroke(b.edgeStyle, arch.slice(1, 4));
  b.stroke(b.edgeStyle, [[archEnd, road], [archEnd + 2, road]]);
  b.solid('arch', arch);
  b.cave([[farX, road], [archEnd, road], [archEnd, archCeiling], [farX, archCeiling]]);
  if (options.chest) b.chest({ ...options.chest, x: farX + 3.5, y: lip });
  if (options.flag) b.flag(options.flag, archTopEnd - 1.5, lip);
  return { runUp, runUpStart: down[0], rampStart, lipX, lip, road, farX, archTopEnd, archEnd, archCeiling, archFoot };
}

/** Three little bumps and a small jump: 4 m of flat, 12 m of bumps, 4 m of flat, then the jump and its landing. */
export function bumpy(b: LevelBuilder) {
  const [x0, y0] = b.end;
  const points: GroundPoint[] = [[x0 + 4, y0], ...bumps(x0 + 4, y0, 3, 4, 0.3), [x0 + 20, y0]];
  const jump = ramp(x0 + 20, y0, 12, 0.7);
  const landing = jump.lip[0] + 0.7 / Math.tan(8 * DEG);
  points.push(...jump.points, [landing, y0], [landing + 4, y0]);
  b.road(points);
  return { start: x0, jump: x0 + 20, end: landing + 4 };
}

/**
 * Up a 20° slope (eased in at the foot and rounded at the top, so the
 * suspension isn't kicked) by `height`, then `top` metres of flat. Ends on top.
 */
export function climb(b: LevelBuilder, options: { height: number; top: number; flat?: number }) {
  const [x0, y0] = b.end;
  const foot = x0 + (options.flat ?? 4);
  const topY = y0 + options.height;
  const points: GroundPoint[] = [[foot, y0], ...rampFoot(foot, y0, 20, 6)];
  const from = points[points.length - 1]!;
  const to = slope(from, 20, (topY - 0.6 - from[1]) / Math.sin(20 * DEG));
  const [cx, cy] = to;
  const topStart = cx + 3.4;
  points.push(to, [cx + 1.2, cy + 0.35], [cx + 2.4, cy + 0.52], [topStart, topY], [topStart + options.top, topY]);
  b.road(points);
  return { start: x0, topStart, topEnd: topStart + options.top, top: topY };
}

/** Over a rounded edge and down at `degrees` (15° unless told) by `drop`, then `flat` metres on. */
export function descend(b: LevelBuilder, options: { drop: number; degrees?: number; flat?: number }) {
  const [x0, y0] = b.end;
  const degrees = options.degrees ?? 15;
  const edge: GroundPoint = [x0 + 2, y0 - 0.3];
  const bottom = slope(edge, -degrees, (options.drop - 0.3) / Math.sin(degrees * DEG));
  const end = bottom[0] + (options.flat ?? 4);
  b.road([[x0 + 1, y0 - 0.1], edge, bottom, [end, bottom[1]]]);
  return { start: x0, foot: bottom[0], end, bottom: bottom[1] };
}

/** A hill: `climb`, then `descend` back down to where it started. */
export function hill(b: LevelBuilder, options: { height: number; top: number; flat?: number }) {
  const up = climb(b, options);
  const down = descend(b, { drop: options.height, flat: options.flat ?? 4 });
  return { ...up, foot: down.foot, end: down.end };
}

/** Rolling humps, then flat to `length` metres from where it started. */
export function meadow(b: LevelBuilder, options: { length: number; humps: number; humpWidth: number; humpHeight: number }) {
  const [x0, y0] = b.end;
  b.road([...rolling(x0, y0, options.humps, options.humpWidth, options.humpHeight), [x0 + options.length, y0]]);
  return { start: x0, end: x0 + options.length };
}

/**
 * A hole in the road plugged with cracked rocks, a cave under it with a 1 m
 * step up to a chest, and an exit pit everyone climbs out of up a 20° ramp.
 * Ends at the top of that ramp, back at road height.
 */
export function cave(b: LevelBuilder, options: { rockId: string; chest: ChestSpec }) {
  const [hole0, road] = b.end;
  const hole1 = hole0 + HOLE_WIDTH;
  /**
   * The step's top corner is cut at 45°. A hop has to carry both axles past
   * the corner, so it is a running jump. With a sharp corner the hop only
   * worked from one spot; with this bevel it works from a 2.5 m stretch. Any
   * bigger and a car without a spring drives straight up.
   */
  const bevel = 0.5;
  const caveLeft = hole0 - 2;
  // The step stands 10 m past the hole. If another player has already
  // smashed the rocks, a car at full speed flies across the open hole; any
  // nearer and it landed on the step's corner and bounced up it without a
  // spring. At 10 m it lands on the floor and meets the step on its wheels.
  const shelfX = [hole1 + 10, hole1 + 16] as const;
  // The road over the cave ends 3 m past the step, and the exit pit has 9 m of
  // flat floor: a heavy car without an engine needs that run-up to get out.
  // With the two closer, a car that rolled slowly off the road (knocked back
  // by the Rumbleball, say) caught its tail on the step's corner and hung there.
  const slabEnd = shelfX[1] + 3;
  const exitRamp = shelfX[1] + PAST_STEP_M + 9;
  const caveCeiling = road - 0.8;
  const shelf = road - 4;
  const caveFloor = road - 5;
  const exitPit = road - 6.3;
  const exitRampTop: GroundPoint = [exitRamp + (road - exitPit) / Math.tan(20 * DEG), road];

  // Past the step it drops only 1 m, then slopes to the pit. Straight down to
  // the pit, a car rolling slowly off caught its tail on the corner and hung
  // there. (Cutting that corner was worse: it gave the car more to rest on.)
  const stepEnd: GroundPoint[] = [[shelfX[1], shelf], [shelfX[1], caveFloor], [shelfX[1] + PAST_STEP_M, exitPit]];

  const floor: GroundPoint[] = [
    [hole0, caveCeiling],
    [caveLeft, caveCeiling],
    [caveLeft, caveFloor],
    [shelfX[0], caveFloor],
    [shelfX[0], shelf - bevel],
    [shelfX[0] + bevel, shelf],
    ...stepEnd,
    [exitRamp, exitPit],
    exitRampTop,
  ];
  const slab: GroundPoint[] = [[hole1, road], [slabEnd, road], [slabEnd, caveCeiling], [hole1, caveCeiling]];

  b.roadOnly(floor);
  b.allowSteep(floor[4]!, floor[5]!);
  b.skyline(slab.slice(0, 2));
  b.stroke(b.edgeStyle, slab.slice(0, 2));
  b.stroke('rock', floor.slice(1));
  b.solid('slab', slab);
  b.cave([
    [caveLeft, caveCeiling],
    [hole0, caveCeiling],
    [hole0, road],
    [hole1, road],
    [hole1, caveCeiling],
    [slabEnd, caveCeiling],
    [slabEnd, road],
    exitRampTop,
    [exitRamp, exitPit],
    ...[...stepEnd].reverse(),
    [shelfX[0] + bevel, shelf],
    [shelfX[0], shelf - bevel],
    [shelfX[0], caveFloor],
    [caveLeft, caveFloor],
  ]);

  // Two cracked rocks plug the hole as one smooth mound, 0.8 m high.
  const mid = (hole0 + hole1) / 2;
  b.rock({
    id: options.rockId,
    // A quarter of a second of drilling: they smash "on contact".
    health: 10,
    parts: [
      [[hole0, caveCeiling], [mid, caveCeiling], [mid, road + 0.8], [hole0, road]],
      [[mid, caveCeiling], [hole1, caveCeiling], [hole1, road], [mid, road + 0.8]],
    ],
  });
  b.chest({ ...options.chest, x: (shelfX[0] + shelfX[1]) / 2, y: shelf });
  /** The floor `past` metres beyond the step, on the slope down to the pit. */
  const pastStep = (past: number): GroundPoint => [shelfX[1] + past, caveFloor + ((exitPit - caveFloor) * past) / PAST_STEP_M];
  return { pastStep, caveLeft, hole: [hole0, hole1] as const, shelfX, slabEnd, exitRamp, exitRampTop, caveCeiling, shelf, caveFloor, exitPit, road };
}

/** A last stretch with a gentle rise, the gate, and the end wall. `length` from start to wall. */
export function gateRun(b: LevelBuilder, options: { length: number; flag: string; wallHeight?: number }) {
  const [x0, y0] = b.end;
  const end = x0 + options.length;
  b.road([[x0 + 12, y0], [x0 + 16, y0 + 0.4], [x0 + 20, y0 + 0.6], [end, y0 + 0.6]]);
  b.flag(options.flag, x0 + 11, y0);
  b.finish(6, options.wallHeight);
  return { start: x0, end };
}
