/**
 * Dusty Dunes (LEVELS.md, level 3), stored as data. Metres, x right, y up.
 *
 * The desert is about the ground under your wheels. Sand grips less and holds
 * plain wheels back; flat rock is fast. Two sinking pits sit in hollows in the
 * sand: they hold every car to a crawl, and a car that stops in one sinks and
 * comes back at the last flag. The paddle-wheel chest is inside the dinosaur
 * skeleton, on a rock floor halfway along.
 *
 * The road, left to right:
 *
 *   start rock · flat sand (Zipbugs) · two dunes · rock shelf (flag)
 *   · pit 1 · two dunes (Buzzbolts) · skeleton rock (flag, chest)
 *   · a ridge (Rumbleball) · pit 2 · rock (Blockhead) · rock (flag)
 *   · Snapjaw · the gate
 *
 * Every hill here is a smooth hump of sand, no steeper than about 20°, which
 * a car with the starter parts climbs on plain wheels (LEVELS.md §4 says sand
 * is fine up to 25°).
 */
import type { Surface } from '../sim/physicsWorld.ts';
import type { GroundPoint } from './features.ts';
import type { LevelChain, LevelData, LevelStroke } from './types.ts';

const DEG = Math.PI / 180;

/** One stretch of the road and what it's made of; `null` is rock. */
interface Stretch {
  surface: Surface | null;
  points: GroundPoint[];
}

/** Smooth humps of sand: `count` of them, each `width` long and `height` tall. */
function dunes(fromX: number, y: number, count: number, width: number, height: number): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (let i = 0; i < count; i++) {
    for (let s = 1; s <= 12; s++) {
      const t = s / 12;
      points.push([fromX + (i + t) * width, y + (height * (1 - Math.cos(2 * Math.PI * t))) / 2]);
    }
  }
  return points;
}

/** A hollow: the same shape as a dune, upside down. */
function hollow(fromX: number, y: number, width: number, depth: number): GroundPoint[] {
  return dunes(fromX, y, 1, width, -depth);
}

/** A straight slope from `from` to height `toY` at `degrees`. */
function slopeTo(from: GroundPoint, toY: number, degrees: number): GroundPoint {
  return [from[0] + Math.abs(toY - from[1]) / Math.tan(degrees * DEG), toY];
}

/** Key heights and places, named so tests can talk about them. */
export const DUNES = {
  shelf: 1.2,
  duneHeight: 1.8,
  ridge: 2.4,
  pitDepth: 0.8,
  x: {
    start: -12,
    sandStart: 8,
    dunesStart: 22,
    shelfFoot: 54,
    pit1: [72, 80] as const,
    dunes2Start: 86,
    skeletonRock: 118,
    chest: 128,
    ridgeStart: 140,
    pit2: [158, 166] as const,
    rockStart: 170,
    end: 226,
  },
} as const;

function stretches(): Stretch[] {
  const H = DUNES;
  const X = H.x;
  const shelfTop = slopeTo([X.shelfFoot, 0], H.shelf, 15);
  const shelfEnd = X.pit1[0] - (H.shelf / Math.tan(15 * DEG)) - 2;
  const shelfDown = slopeTo([shelfEnd, H.shelf], 0, 15);
  return [
    { surface: null, points: [[X.start, 12], [X.start, 0], [X.sandStart, 0]] },
    { surface: 'sand', points: [[X.sandStart, 0], [X.dunesStart, 0], ...dunes(X.dunesStart, 0, 2, 16, H.duneHeight)] },
    { surface: null, points: [[X.shelfFoot, 0], shelfTop, [shelfEnd, H.shelf], shelfDown, [X.pit1[0], 0]] },
    { surface: 'sinking', points: [[X.pit1[0], 0], ...hollow(X.pit1[0], 0, X.pit1[1] - X.pit1[0], H.pitDepth)] },
    { surface: 'sand', points: [[X.pit1[1], 0], [X.dunes2Start, 0], ...dunes(X.dunes2Start, 0, 2, 16, H.duneHeight)] },
    { surface: null, points: [[X.skeletonRock, 0], [X.ridgeStart, 0]] },
    { surface: 'sand', points: [[X.ridgeStart, 0], ...dunes(X.ridgeStart, 0, 1, 16, H.ridge), [X.pit2[0], 0]] },
    { surface: 'sinking', points: [[X.pit2[0], 0], ...hollow(X.pit2[0], 0, X.pit2[1] - X.pit2[0], H.pitDepth)] },
    { surface: 'sand', points: [[X.pit2[1], 0], [X.rockStart, 0]] },
    { surface: null, points: [[X.rockStart, 0], [X.end, 0], [X.end, 14]] },
  ];
}

/** The ground's height at `x`, along the road: for standing robots and chests on it. */
export function roadHeightAt(x: number): number {
  const points = roadPoints();
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    if (x >= ax && x <= bx && bx > ax) return ay + ((x - ax) / (bx - ax)) * (by - ay);
  }
  throw new Error(`no road at x = ${x}`);
}

/** The whole road as one line, each stretch's shared end point once. */
function roadPoints(): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (const { points: stretch } of stretches()) {
    for (const point of stretch) {
      const last = points[points.length - 1];
      if (!last || last[0] !== point[0] || last[1] !== point[1]) points.push(point);
    }
  }
  return points;
}

/** Neighbouring stretches of the same ground become one physics chain, so wheels roll smoothly along it. */
function chainsOf(road: Stretch[]): LevelChain[] {
  const chains: LevelChain[] = [];
  for (const { surface, points } of road) {
    const last = chains[chains.length - 1];
    if (last && (last.surface ?? null) === surface) {
      last.points.push(...points.slice(1));
      continue;
    }
    chains.push({ id: `ground-${chains.length + 1}`, points: [...points], ...(surface ? { surface } : {}) });
  }
  return chains;
}

function strokesOf(road: Stretch[]): LevelStroke[] {
  return road.map(({ surface, points }) => ({
    style: surface === null ? 'rock' : surface,
    // The start's back wall and the end wall aren't drawn as ground.
    points: points.filter(([, y]) => y < 12),
  }));
}

function buildDustyDunes(): LevelData {
  const H = DUNES;
  const X = H.x;
  const road = stretches();
  const chains = chainsOf(road);
  const at = (x: number) => roadHeightAt(x);
  return {
    id: 'dusty-dunes',
    chains,
    strokes: strokesOf(road),
    earth: [[...roadPoints(), [X.end, -40], [X.start, -40]]],
    caves: [],
    rocks: [],
    chests: [{ id: 'skeleton', x: X.chest, y: 0, part: 'paddle' }],
    checkpoints: [
      { id: 'start', x: 0, y: 0 },
      { id: 'rock-shelf', x: 60, y: H.shelf },
      { id: 'skeleton', x: 121, y: 0 },
      { id: 'before-the-boss', x: 198, y: 0 },
    ],
    // Out of reach of every flag (checked by the tests), small to large.
    robots: [
      // A swarm on the flat sand: drive straight through them.
      { id: 'zipbug-1', kind: 'zipbug', x: 15.5, y: 0 },
      { id: 'zipbug-2', kind: 'zipbug', x: 16.8, y: 0 },
      { id: 'zipbug-3', kind: 'zipbug', x: 18.1, y: 0 },
      // Over the second pair of dunes.
      { id: 'buzzbolt-1', kind: 'buzzbolt', x: 94, y: at(94) },
      { id: 'buzzbolt-2', kind: 'buzzbolt', x: 106, y: at(106) },
      // On top of the ridge, ready to roll down at you.
      { id: 'rumbleball-ridge', kind: 'rumbleball', x: 148, y: at(148) },
      // Behind its shield on the rock after the last pit.
      { id: 'blockhead-rock', kind: 'blockhead', x: 180, y: 0 },
      // Snapjaw guards the gate.
      { id: 'snapjaw-gate', kind: 'snapjaw', x: 214.5, y: 0 },
    ],
    gate: { x: X.end - 6, y: 0 },
    trees: [],
    scenery: [
      { kind: 'cactus', x: -6, y: 0, scale: 1 },
      { kind: 'cactus', x: 11, y: 0, scale: 0.7 },
      { kind: 'cactus', x: 62.5, y: H.shelf, scale: 0.8 },
      { kind: 'skeleton', x: X.chest, y: 0, scale: 1 },
      { kind: 'cactus', x: 172, y: 0, scale: 0.9 },
      { kind: 'cactus', x: 192, y: 0, scale: 0.6 },
    ],
    walls: verticalSegments(chains),
    bounds: { left: X.start, right: X.end, bottom: -40 },
  };
}

/** The only steep faces are the walls at each end. */
function verticalSegments(chains: LevelChain[]): [GroundPoint, GroundPoint][] {
  return chains.flatMap(({ points }) =>
    points.slice(1).flatMap((b, i) => {
      const a = points[i]!;
      return Math.abs(a[0] - b[0]) < 1e-6 ? [[a, b] as [GroundPoint, GroundPoint]] : [];
    }),
  );
}

export const DUSTY_DUNES: LevelData = buildDustyDunes();
