/**
 * What Train Yard's trains run on, none of which moves: rails and sleepers,
 * the steel trestles over the canyon, the high bridge, its ramps, and the
 * frame the goods lift slides up and down in. Each piece is drawn once.
 *
 * Artboard px, 67 to the metre, y down.
 */
import { Container, FillGradient, Graphics } from 'pixi.js';
import { HIGH_BRIDGE_M, TRAIN } from '../../../shared/level/sections/trains.ts';
import type { LevelData, LevelMover, LevelRailway } from '../../../shared/level/types.ts';
import { PX_PER_M as PX } from './ground/textures.ts';
import { RAIL_PX } from './trainParts.ts';

const vertical = (...colours: string[]) => new FillGradient({
  start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
  colorStops: colours.map((color, i) => ({ offset: i / (colours.length - 1), color })),
});
const GIRDER = vertical('#7f8bab', '#3f4967');
const PIER = vertical('#8b97b4', '#4a5470');

const COLOURS = { rail: 0xe8edf6, railSide: 0x8a94a9, sleeper: 0x4b3022, rivet: 0x2e3650, brace: 0x5f6a88, edge: 0xb9c4dc, safety: 0xffc928 } as const;
const GIRDER_PX = 34;
const PIER_EVERY_PX = 5 * PX;
/** The girders that hide the express on its way in and out are deep enough for a whole wagon. */
const DEEP_PX = RAIL_PX + GIRDER_PX;

/** Something still, and where it is, so that it's only drawn when it can be seen. Metres. */
export interface Fixture {
  root: Container;
  from: number;
  to: number;
}

const toPx = ([x, y]: readonly [number, number]): [number, number] => [x * PX, -y * PX];

/** Rail and sleepers along a line of any slope. `(x, y)` is the rail's top. */
function rails(g: Graphics, [ax, ay]: [number, number], [bx, by]: [number, number]): void {
  const slope = (by - ay) / (bx - ax);
  for (let x = ax + 8; x < bx - 20; x += 42) {
    const y = ay + (x - ax) * slope;
    g.poly([x, y + 6, x + 26, y + 6 + 26 * slope, x + 26, y + 15 + 26 * slope, x, y + 15]);
  }
  g.fill(COLOURS.sleeper);
  g.poly([ax, ay, bx, by, bx, by + 7, ax, ay + 7]).fill(COLOURS.railSide);
  g.poly([ax, ay, bx, by, bx, by + 3, ax, ay + 3]).fill(COLOURS.rail);
}

/** A long steel beam with rivets, its top at y. */
function girder(g: Graphics, x: number, y: number, width: number, deep = GIRDER_PX): void {
  g.rect(x, y, width, deep).fill(GIRDER);
  g.rect(x, y, width, 4).fill(COLOURS.edge);
  g.rect(x, y + deep - 5, width, 5).fill({ color: 0x1d2231, alpha: 0.45 });
  for (let rivet = x + 12; rivet < x + width - 4; rivet += 24) g.circle(rivet, y + 13, 2.4).circle(rivet, y + deep - 11, 2.4);
  g.fill(COLOURS.rivet);
}

function pier(g: Graphics, x: number, top: number, foot: number): void {
  g.rect(x - 15, top, 30, foot - top).fill(PIER);
  g.rect(x - 15, top, 6, foot - top).fill({ color: COLOURS.edge, alpha: 0.6 });
  for (const way of [-1, 1]) g.moveTo(x + way * 12, top + 74).lineTo(x + way * 74, top + 2);
  g.stroke({ color: COLOURS.brace, width: 9 });
}

function piers(g: Graphics, from: number, to: number, top: number, foot: number): void {
  const count = Math.max(1, Math.round((to - from) / PIER_EVERY_PX));
  for (let i = 0; i < count; i++) pier(g, from + ((i + 0.5) * (to - from)) / count, top, foot);
}

/** What one railway runs on. */
function track({ from, to, bed }: LevelRailway): Fixture {
  const g = new Graphics();
  const [[ax, ay], [bx, by]] = [toPx(from), toPx(to)];
  if (bed === 'gravel') rails(g, [ax, ay + RAIL_PX], [bx, by + RAIL_PX]);
  else {
    const top = ay + RAIL_PX + 12;
    const foot = ay + (bed === 'canyon' ? TRAIN.canyon : HIGH_BRIDGE_M + TRAIN.deck + TRAIN.rails) * PX;
    piers(g, ax, bx, top + GIRDER_PX, foot);
    girder(g, ax, top, bx - ax);
    rails(g, [ax, ay + RAIL_PX], [bx, by + RAIL_PX]);
  }
  return { root: g, from: from[0], to: to[0] };
}

/** Stands still, for ever: a piece of the high bridge. */
const isStill = ({ motion }: LevelMover) => motion.kind === 'shuttle' && motion.stops.every(([x, y]) => x === motion.stops[0]![0] && y === motion.stops[0]![1]);

export const stillPieces = (level: LevelData): LevelMover[] => (level.movers ?? []).filter(isStill);

/** Where a still piece's top runs, in px. */
const topOf = ({ top, motion }: LevelMover): [number, number][] => {
  const [ox, oy] = motion.kind === 'shuttle' ? motion.stops[0]! : [0, 0];
  return top.map(([x, y]) => toPx([ox + x, oy + y]));
};

/** Under the train that stands on the high bridge: one long girder with rails on it. */
function standingTrack(level: LevelData): Fixture[] {
  const pieces = stillPieces(level).filter((m) => m.look === 'steelBridge').map(topOf);
  if (pieces.length < 2) return [];
  const [ax, y] = pieces[0]![0]!;
  const bx = pieces.at(-1)!.at(-1)![0];
  const g = new Graphics();
  piers(g, ax, bx, y + GIRDER_PX, y + (HIGH_BRIDGE_M + 0.4) * PX);
  girder(g, ax, y, bx - ax);
  rails(g, [ax, y], [bx, y]);
  return [{ root: g, from: ax / PX, to: bx / PX }];
}

/** A steel deck you drive on: a pale top with a yellow edge, and lattice under a slope. */
function steelDeck(mover: LevelMover): Fixture {
  const g = new Graphics();
  const points = topOf(mover);
  const [first, last] = [points[0]!, points.at(-1)!];
  const lowest = Math.max(...points.map(([, y]) => y));
  points.slice(1).forEach(([bx, by], i) => {
    const [ax, ay] = points[i]!;
    if (ay === by) {
      girder(g, ax, ay, bx - ax, DEEP_PX);
      return;
    }
    const at = (x: number) => ay + ((x - ax) / (bx - ax)) * (by - ay);
    for (let x = ax + 30; x < bx - 20; x += 68) if (lowest - at(x) > 30) g.moveTo(x, at(x) + 8).lineTo(x, lowest);
    g.stroke({ color: 0x6b7695, width: 11 });
    for (let x = ax + 30; x < bx - 90; x += 68) if (lowest - at(x) > 50 || lowest - at(x + 68) > 50) g.moveTo(x, Math.min(lowest, at(x) + 12)).lineTo(x + 68, Math.min(lowest, at(x + 68) + (ay > by ? 60 : 40)));
    g.stroke({ color: COLOURS.brace, width: 6 });
    g.poly([ax, ay, bx, by, bx, by + 17, ax, ay + 17]).fill(0x55607e);
  });
  g.poly([...points.flat(), ...[...points].reverse().flatMap(([x, y]) => [x, y + 6])]).fill(COLOURS.safety);
  return { root: g, from: first[0] / PX, to: last[0] / PX };
}

/** The frame of the goods lift, with a sign of what's up there. */
function liftFrame({ top, motion }: LevelMover): Fixture[] {
  if (motion.kind !== 'shuttle') return [];
  const [x, low] = toPx(motion.stops[0]!);
  const high = -motion.stops.at(-1)![1] * PX;
  const half = top.at(-1)![0] * PX;
  const g = new Graphics();
  for (const side of [-1, 1]) {
    const at = x + side * (half - 14);
    g.rect(at - 9, high - 150, 18, low - high + 190).fill(PIER);
  }
  girder(g, x - half - 8, high - 168, half * 2 + 16, 26);
  g.moveTo(x, high - 142).lineTo(x, low).stroke({ color: 0x3f4967, width: 5, alpha: 0.7 });
  return [{ root: g, from: x / PX - 5, to: x / PX + 5 }];
}

/** Behind the trains. */
export function layTracks(level: LevelData): Fixture[] {
  const lifts = (level.movers ?? []).filter((m) => m.look === 'goodsLift');
  return [...standingTrack(level), ...(level.railways ?? []).map(track), ...lifts.flatMap(liftFrame)];
}

/** In front of the trains, and behind the cars: the steel they pass under. */
export const steelDecks = (level: LevelData): Fixture[] => stillPieces(level).filter((m) => m.look === 'steelBridge' || m.look === 'steelRamp').map(steelDeck);
