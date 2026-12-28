/**
 * Green Hills (spec §7), stored as data: ground lines, earth and cave shapes,
 * rocks, chests, checkpoints and the boss gate. Metres, x right, y up.
 *
 * A side-on level can't have a true fork: a car always rides the top surface.
 * So the optional bits are built in layers:
 *
 * - The booster gap lands on a rock arch, where chest 2 sits. Falling short
 *   drops you onto the lower road, which runs under the arch and out into the
 *   valley beyond it, so you rejoin the main path just after the chest.
 * - The cave is under the road. Cracked rocks plug a hole in the road as a
 *   gentle mound anyone can drive over. A drill smashes them and you drop in.
 *   Drive on and hop up a 1 m step to chest 3. The step drops 1.5 m into the
 *   exit pit, so nobody can sneak in the back way from the pit.
 * - Main-road cars cross the rocks, then drop into the exit pit and climb out.
 *   Everyone leaves by the same 20° ramp.
 * - A driller without a spring can't climb the step. They aren't trapped: the
 *   "stuck" button (see driveSession) takes them back to the last checkpoint.
 */
import type { RobotPlacement } from '../sim/robots/index.ts';
import { JUMP, ramp, rampFoot, slope, type GroundPoint } from './features.ts';

export interface LevelChain {
  id: string;
  points: GroundPoint[];
  loop?: boolean;
}

export interface LevelStroke {
  points: GroundPoint[];
  style: 'grass' | 'rock';
}

export interface LevelRock {
  id: string;
  /** Convex pieces; smashing the rock removes them all. */
  parts: GroundPoint[][];
  health: number;
}

export interface LevelMarker {
  id: string;
  x: number;
  y: number;
}

export interface LevelData {
  chains: LevelChain[];
  strokes: LevelStroke[];
  /** Solid earth to draw, back to front. */
  earth: GroundPoint[][];
  /** Dark hollows drawn over the earth. */
  caves: GroundPoint[][];
  rocks: LevelRock[];
  chests: LevelMarker[];
  checkpoints: LevelMarker[];
  /** Robots to fight, from small to large (Milestone 4). */
  robots: RobotPlacement[];
  gate: { x: number; y: number };
  trees: { x: number; y: number; scale: number }[];
  /** Segments allowed to be steeper than 25°: the faces of walls, steps and edges. */
  walls: [GroundPoint, GroundPoint][];
  bounds: { left: number; right: number; bottom: number };
}

const DEG = Math.PI / 180;

const LIP_X = 85 + 8 * Math.sin(20 * DEG) + (2 - 8 * (1 - Math.cos(20 * DEG))) / Math.tan(20 * DEG);
const ARCH_TOP_END = LIP_X + JUMP.gapWidth + 7;
const ARCH_END = ARCH_TOP_END + (1.5 + JUMP.rampRise - 1.7) / Math.tan(15 * DEG);
const HOLE = ARCH_END + 13;
/** Wide enough that a car at full speed can't bridge it once the rocks are gone. */
const HOLE_WIDTH = 8;
/**
 * The cave step's top corner is cut at 45°. A hop has to carry both axles past
 * the corner, so it is a running jump. With a sharp corner the hop only worked
 * from one spot; with this bevel it works from a 2.5 m stretch. Any bigger and
 * a car without a spring drives straight up.
 */
const STEP_BEVEL = 0.5;

/** Key heights and places, named so tests can talk about them. */
export const HILLS = {
  hillTop: 5,
  runUp: 1.5,
  lip: 1.5 + JUMP.rampRise,
  road: 1.5 + JUMP.rampRise - JUMP.lowerRoadDrop,
  archCeiling: 1.2,
  archFoot: 1.7,
  caveCeiling: -2.3,
  shelf: -5.5,
  caveFloor: -6.5,
  exitPit: -7.8,
  x: {
    start: -12,
    hillFoot: 32,
    hillTopEnd: 58,
    rampStart: 85,
    lip: LIP_X,
    archTopEnd: ARCH_TOP_END,
    archEnd: ARCH_END,
    caveLeft: HOLE - 2,
    hole: [HOLE, HOLE + HOLE_WIDTH] as const,
    shelf: [HOLE + HOLE_WIDTH + 6, HOLE + HOLE_WIDTH + 12] as const,
    slabEnd: HOLE + HOLE_WIDTH + 13,
    exitRamp: HOLE + HOLE_WIDTH + 14,
    end: 210,
  },
} as const;

function bumps(fromX: number, y: number, count: number, width: number, height: number): GroundPoint[] {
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
function rolling(fromX: number, y: number, count: number, width: number, height: number): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (let i = 0; i < count; i++) {
    for (let s = 1; s <= 10; s++) {
      const t = s / 10;
      points.push([fromX + (i + t) * width, y + (height * (1 - Math.cos(2 * Math.PI * t))) / 2]);
    }
  }
  return points;
}

/** 0–60 m: bumps, a little jump, and the 20° hill with chest 1 on top. */
function startSection(): GroundPoint[] {
  const H = HILLS;
  const points: GroundPoint[] = [[H.x.start, 12], [H.x.start, 0], [4, 0]];
  points.push(...bumps(4, 0, 3, 4, 0.3), [20, 0]);
  const smallJump = ramp(20, 0, 12, 0.7);
  points.push(...smallJump.points, [smallJump.lip[0] + 0.7 / Math.tan(8 * DEG), 0], [H.x.hillFoot, 0]);

  points.push(...rampFoot(H.x.hillFoot, 0, 20, 6));
  const climbFrom = points[points.length - 1]!;
  const climbTo = slope(climbFrom, 20, (H.hillTop - 0.6 - climbFrom[1]) / Math.sin(20 * DEG));
  const [cx, cy] = climbTo;
  points.push(climbTo, [cx + 1.2, cy + 0.35], [cx + 2.4, cy + 0.52], [cx + 3.4, H.hillTop]);
  points.push([H.x.hillTopEnd, H.hillTop], [H.x.hillTopEnd + 1, H.hillTop - 0.1], [H.x.hillTopEnd + 2, H.hillTop - 0.3]);
  return points;
}

/** 60–95 m: down at 15°, a flat run-up, and the booster ramp. Ends at the lip. */
function jumpSection(): GroundPoint[] {
  const H = HILLS;
  const from: GroundPoint = [H.x.hillTopEnd + 2, H.hillTop - 0.3];
  const down = slope(from, -15, (from[1] - H.runUp) / Math.sin(15 * DEG));
  return [down, [down[0] + 1, H.runUp], [H.x.rampStart, H.runUp], ...ramp(H.x.rampStart, H.runUp).points];
}

function buildGreenHills(): LevelData {
  const H = HILLS;
  const X = H.x;

  const start = startSection();
  const jump = jumpSection();
  const lip = jump[jump.length - 1]!;
  const lipX = lip[0];
  const farX = lipX + JUMP.gapWidth;
  const archEnd = X.archEnd;

  // The arch the jump lands on, a closed rock shape over the lower road.
  const arch: GroundPoint[] = [
    [farX, H.archCeiling],
    [farX, H.lip],
    [X.archTopEnd, H.lip],
    [archEnd, H.archFoot],
    [archEnd, H.archCeiling],
  ];

  // The valley after the arch, where both roads meet.
  const valley: GroundPoint[] = [[archEnd, H.road], [archEnd + 2, H.road], ...rolling(archEnd + 2, H.road, 1, 10, 1.2)];
  valley.push([X.hole[0], H.road]);

  // Down the hole's left edge, back along the ceiling, the floor, the step, the exit pit.
  const exitRampTop: GroundPoint = [X.exitRamp + (H.road - H.exitPit) / Math.tan(20 * DEG), H.road];
  const cave: GroundPoint[] = [
    [X.hole[0], H.caveCeiling],
    [X.caveLeft, H.caveCeiling],
    [X.caveLeft, H.caveFloor],
    [X.shelf[0], H.caveFloor],
    [X.shelf[0], H.shelf - STEP_BEVEL],
    [X.shelf[0] + STEP_BEVEL, H.shelf],
    [X.shelf[1], H.shelf],
    [X.shelf[1], H.exitPit],
    [X.exitRamp, H.exitPit],
    exitRampTop,
  ];

  // The road over the cave, from the hole to the edge of the exit pit.
  const slab: GroundPoint[] = [
    [X.hole[1], H.road],
    [X.slabEnd, H.road],
    [X.slabEnd, H.caveCeiling],
    [X.hole[1], H.caveCeiling],
  ];

  // 160–210 m: the last checkpoint, a rise, and the boss gate.
  const finish: GroundPoint[] = [
    [exitRampTop[0] + 12, H.road],
    [exitRampTop[0] + 16, H.road + 0.4],
    [exitRampTop[0] + 20, H.road + 0.6],
    [X.end, H.road + 0.6],
    [X.end, 14],
  ];

  const mainChain: GroundPoint[] = [...start, ...jump, [lipX, H.road], ...valley.slice(1), ...cave, ...finish];

  // ---------------------------------------------------------- drawing
  const silhouette: GroundPoint[] = [
    ...start,
    ...jump,
    [lipX, H.road],
    [farX, H.road],
    ...arch.slice(1, 4),
    ...valley,
    ...slab.slice(0, 2),
    ...finish,
  ];
  const earth = [[...silhouette, [X.end, -40], [X.start, -40]] as GroundPoint[]];
  const caves: GroundPoint[][] = [
    [[farX, H.road], [archEnd, H.road], [archEnd, H.archCeiling], [farX, H.archCeiling]],
    [
      [X.caveLeft, H.caveCeiling],
      [X.hole[0], H.caveCeiling],
      [X.hole[0], H.road],
      [X.hole[1], H.road],
      [X.hole[1], H.caveCeiling],
      [X.slabEnd, H.caveCeiling],
      [X.slabEnd, H.road],
      exitRampTop,
      [X.exitRamp, H.exitPit],
      [X.shelf[1], H.exitPit],
      [X.shelf[1], H.shelf],
      [X.shelf[0] + STEP_BEVEL, H.shelf],
      [X.shelf[0], H.shelf - STEP_BEVEL],
      [X.shelf[0], H.caveFloor],
      [X.caveLeft, H.caveFloor],
    ],
  ];
  const strokes: LevelStroke[] = [
    { style: 'grass', points: [...start.slice(1), ...jump] },
    { style: 'grass', points: [[lipX, H.road], [farX, H.road]] },
    { style: 'grass', points: arch.slice(1, 4) },
    { style: 'grass', points: valley },
    { style: 'grass', points: slab.slice(0, 2) },
    { style: 'rock', points: cave.slice(1) },
    { style: 'grass', points: [exitRampTop, ...finish.slice(0, -1)] },
  ];

  // Two cracked rocks plug the hole as one smooth mound, 0.8 m high.
  const [h0, h1] = X.hole;
  const mid = (h0 + h1) / 2;
  const rocks: LevelRock[] = [
    {
      id: 'cave-rocks',
      // A quarter of a second of drilling: they smash "on contact".
      health: 10,
      parts: [
        [[h0, H.caveCeiling], [mid, H.caveCeiling], [mid, H.road + 0.8], [h0, H.road]],
        [[mid, H.caveCeiling], [h1, H.caveCeiling], [h1, H.road], [mid, H.road + 0.8]],
      ],
    },
  ];

  const chains: LevelChain[] = [
    { id: 'main', points: mainChain },
    { id: 'arch', points: arch, loop: true },
    { id: 'slab', points: slab, loop: true },
  ];

  return {
    chains,
    strokes,
    earth,
    caves,
    rocks,
    chests: [
      { id: 'hilltop', x: 52, y: H.hillTop },
      { id: 'over-the-gap', x: farX + 3.5, y: H.lip },
      { id: 'cave-step', x: (X.shelf[0] + X.shelf[1]) / 2, y: H.shelf },
    ],
    checkpoints: [
      { id: 'start', x: 0, y: 0 },
      { id: 'hilltop', x: 57, y: H.hillTop },
      { id: 'over-the-gap', x: X.archTopEnd - 1.5, y: H.lip },
      // On the flat after the exit ramp, clear of the Rumbleball on the ramp.
      { id: 'before-the-boss', x: exitRampTop[0] + 11, y: H.road },
    ],
    // From the Robot guide, small to large. Each sits further from every flag
    // than it can reach, so nobody respawns into a fight (checked by the tests).
    robots: [
      // A swarm on the flat after the start bumps: drive straight through them.
      { id: 'zipbug-1', kind: 'zipbug', x: 16, y: 0.3 },
      { id: 'zipbug-2', kind: 'zipbug', x: 17.3, y: 0.3 },
      { id: 'zipbug-3', kind: 'zipbug', x: 18.6, y: 0.3 },
      // Hovers over the climb to the hilltop chest.
      { id: 'buzzbolt-hill', kind: 'buzzbolt', x: 42, y: H.hillTop },
      // Behind its shield on the run-up to the booster ramp.
      { id: 'blockhead-run-up', kind: 'blockhead', x: 80, y: H.runUp + 0.5 },
      // A second swarm and a Boingo in the valley after the arch.
      { id: 'zipbug-4', kind: 'zipbug', x: 126, y: H.road + 0.5 },
      { id: 'zipbug-5', kind: 'zipbug', x: 127.3, y: H.road + 0.5 },
      { id: 'zipbug-6', kind: 'zipbug', x: 128.6, y: H.road + 0.5 },
      { id: 'boingo-valley', kind: 'boingo', x: 132, y: H.road + 0.5 },
      // Up the exit ramp: hop it, and it rolls down and crashes into the pit wall.
      { id: 'rumbleball-pit', kind: 'rumbleball', x: 170, y: H.exitPit + 5 },
      // Snapjaw guards the gate.
      { id: 'snapjaw-gate', kind: 'snapjaw', x: 198.5, y: H.road + 1 },
    ],
    gate: { x: X.end - 6, y: H.road + 0.6 },
    trees: [
      { x: -6, y: 0, scale: 1 },
      { x: 13, y: 0.25, scale: 0.8 },
      { x: 29, y: 0, scale: 1.1 },
      { x: 50, y: H.hillTop, scale: 0.9 },
      { x: 76, y: H.runUp, scale: 1 },
      { x: archEnd + 6, y: H.road + 0.5, scale: 0.8 },
      { x: 186, y: H.road + 0.5, scale: 1.1 },
    ],
    walls: wallSegments(chains),
    bounds: { left: X.start, right: X.end, bottom: -40 },
  };
}

function wallSegments(chains: LevelChain[]): [GroundPoint, GroundPoint][] {
  const walls: [GroundPoint, GroundPoint][] = [];
  for (const { points, loop } of chains) {
    const ring = loop ? [...points, points[0]!] : points;
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i]!;
      const b = ring[i + 1]!;
      const vertical = Math.abs(a[0] - b[0]) < 1e-6;
      const bevel = a[0] === HILLS.x.shelf[0] && b[0] === HILLS.x.shelf[0] + STEP_BEVEL;
      if (vertical || bevel) walls.push([a, b]);
    }
  }
  return walls;
}

export const GREEN_HILLS: LevelData = buildGreenHills();

/** Where a car starts at a checkpoint: just above the ground there. */
export function spawnAt(level: LevelData, checkpointIndex: number): { x: number; y: number } {
  const last = level.checkpoints.length - 1;
  const checkpoint = level.checkpoints[Math.max(0, Math.min(last, checkpointIndex))]!;
  return { x: checkpoint.x, y: checkpoint.y + 1.2 };
}
