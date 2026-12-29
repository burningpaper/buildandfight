/**
 * Train Yard's sections: stations, which are solid ground to fight on, and
 * the lines between them, which are trains to ride.
 *
 * A line is a ring of wagons. Each comes out from under one platform, runs
 * along at a steady speed, goes in under the next platform, and starts again.
 * Their tops are level with the platforms, so you drive on and drive off, and
 * there are so many of them that one is always about to come. Where a train
 * ends there's a gap to the next one; nobody has to cross it, because the
 * train you're on takes you all the way.
 *
 * Fall between them and you're back at the last flag, unharmed.
 *
 * Metres, x right, y up.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelMotion, LevelMover, LevelRailway } from '../types.ts';

type Look = LevelMover['look'];
/** What a train is made of, front to back. */
export type Train = readonly ('engine' | 'greenEngine' | 'wagon' | 'goodsWagon' | 'rampUp' | 'rampDown')[];

export const TRAIN = {
  length: { engine: 6.6, greenEngine: 6.6, wagon: 7.5, goodsWagon: 7.5, rampUp: 4.6, rampDown: 4.6 },
  /** Between two wagons: wheels roll right over it. */
  coupling: 0.2,
  /** How high the containers stand on their wagon. */
  containers: 1.3,
  /** Wagon tops are this far above the rails, and the rails this far above the gravel. */
  deck: 0.92,
  rails: 0.28,
  /** Under a platform, wagons run this far below its top, so they never drag at whoever is parked there. */
  under: 0.12,
  /** Middles of wagons come from, and go, this far inside the platforms: all of them, out of sight. */
  hidden: 4.4,
  /** The middle of a car this far below the wagon tops has fallen between them. */
  fallen: 0.25,
  canyon: 11,
} as const;

/** What stands up off its wagon. */
const TALL: readonly Look[] = ['goodsWagon', 'rampUp', 'rampDown'];
/** Drops are cut into pieces this long, so that they follow a line uphill. */
const DROP_PIECE_M = 5;
/**
 * The edge of a platform is worn down below the wagon tops, so wheels and
 * skids slide up onto it and nothing, however fast, runs into the corner.
 */
const WORN = { along: 3, down: 0.25 } as const;

const BED_PIECE_M = 4;

export interface LineOptions {
  id: string;
  /** Metres from platform to platform. */
  width: number;
  /** m/s. */
  speed: number;
  /** Front to back. Repeated for as long as there's room, with plain wagons to fill up. */
  train: Train;
  /** The least there is between two trains, metres. */
  gap?: number;
  /** How much higher the next station is. */
  rise?: number;
  bed?: 'gravel' | 'canyon';
  /** Metres from the start of the line, and seconds up, down and into its round at the start. */
  signals?: readonly { at: number; up?: number; down?: number; start?: number }[];
  /** Metres from the start of the line. */
  lowBridges?: readonly number[];
}

/** Flat platform. */
export function platform(b: LevelBuilder, length: number) {
  const [x0, y0] = b.end;
  b.road([[x0 + length, y0]]);
  return { start: x0, end: x0 + length };
}

/** A low stage in the middle of a platform, with a loading ramp up each side. */
export function stage(b: LevelBuilder, length: number, height = 1) {
  const [x, y] = b.end;
  const ramp = height / Math.tan((12 * Math.PI) / 180);
  b.road([[x + ramp, y + height], [x + ramp + length, y + height], [x + ramp * 2 + length, y]]);
  return { start: x + ramp, end: x + ramp + length };
}

/**
 * From the platform the road has got to, over to the next one. A line that
 * climbs has platforms that carry on its slope for as far as the wagons do.
 */
export function line(b: LevelBuilder, options: LineOptions) {
  const { id, width, speed, train, gap = 5, rise = 0, bed = 'gravel', signals = [], lowBridges = [] } = options;
  const grade = rise / width;
  if (grade !== 0) slopeOn(b, grade);
  const from = b.end;
  const to: GroundPoint = [from[0] + width, from[1] + rise];
  layBed(b, to, bed);
  if (grade !== 0) slopeOn(b, grade);
  const span = { from, to, grade };
  ring(b, { id, span, speed, train, gap });
  fallBetween(b, id, span);
  b.railway({ from, to, bed, sheds: true });
  const heightAt = (x: number) => from[1] + (x - from[0]) * grade;
  signals.forEach(({ at, up = 5.2, down = 1.8, start = 0 }, i) => {
    const x = from[0] + at;
    b.signal({ id: `${id}-signal-${i + 1}`, x, y: heightAt(x), up, down, start });
  });
  lowBridges.forEach((at, i) => {
    const x = from[0] + at;
    b.tunnel({ id: `${id}-low-bridge-${i + 1}`, from: x, to: x + 7, y: heightAt(x) });
  });
  return { id, from: from[0], to: to[0], y: from[1], width, speed };
}

/** The platform's own slope, over the wagons that are under it. */
function slopeOn(b: LevelBuilder, grade: number): void {
  const [x, y] = b.end;
  const long = TRAIN.hidden * 2 + 1;
  b.road([[x + long, y + long * grade]]);
}

/** Down off this platform, along the bottom, and up onto the next. */
function layBed(b: LevelBuilder, [toX, toY]: GroundPoint, bed: 'gravel' | 'canyon'): void {
  const [x, y] = b.end;
  const below = bed === 'canyon' ? TRAIN.canyon : TRAIN.deck + TRAIN.rails;
  const foot: GroundPoint = [x, y - below];
  const far: GroundPoint = [toX, toY - below];
  b.roadOnly([foot]).skyline([foot]);
  // In short pieces. The physics looks at everything in the box around a piece
  // of road, and the box around one long slope reaches up to the wagons, where
  // it gets its corners wrong and throws whoever is driving there.
  const pieces = far[1] === foot[1] ? 1 : Math.ceil((toX - x) / BED_PIECE_M);
  b.road(Array.from({ length: pieces + 1 }, (_, i): GroundPoint => [x + ((toX - x) * i) / pieces, foot[1] + ((far[1] - foot[1]) * i) / pieces]), { style: 'sand' });
  const worn: GroundPoint[] = [[toX, toY - WORN.down], [toX + WORN.along, toY + (WORN.along * (toY - y)) / (toX - x)]];
  b.roadOnly(worn).skyline(worn);
}

interface Span {
  from: GroundPoint;
  to: GroundPoint;
  grade: number;
}

/** A ring of trains along a span, each of them whole, with the same gap between them all. */
export function ring(b: LevelBuilder, { id, span, speed, train, gap }: { id: string; span: Span; speed: number; train: Train; gap: number }): void {
  const { from, to, grade } = span;
  const { hidden, under, coupling, length } = TRAIN;
  const loopFrom: GroundPoint = [from[0] - hidden, from[1] - hidden * grade - under];
  const loopTo: GroundPoint = [to[0] + hidden, to[1] + hidden * grade - under];
  const around = Math.hypot(loopTo[0] - loopFrom[0], loopTo[1] - loopFrom[1]);
  const along = Math.cos(Math.atan(grade));
  const trains = fillUp(train, around, gap);
  const used = trains.flat().reduce((sum, part) => sum + length[part] + coupling, 0);
  const between = (around - used) / trains.length;
  let front = 0;
  trains.forEach((parts, t) => {
    parts.forEach((part, i) => {
      const half = length[part] / 2;
      const motion: LevelMotion = { kind: 'loop', from: loopFrom, to: loopTo, speed, start: ((front - half) % around + around) % around };
      const name = `${id}-${t + 1}-${i + 1}`;
      // Whoever drives on beside the containers, instead of up the ramp, still has a wagon under them.
      if (TALL.includes(part)) b.mover({ id: `${name}-deck`, look: 'wagon', top: topOf('wagon', half * along, grade), motion });
      b.mover({ id: name, look: part, top: topOf(part, half * along, grade), motion });
      front -= length[part] + coupling;
    });
    front -= between;
  });
}

/** As many trains as fit in the ring, and then more plain wagons on the ends of them. */
function fillUp(train: Train, around: number, gap: number): Train[] {
  const { length, coupling } = TRAIN;
  const long = (parts: Train) => parts.reduce((sum, part) => sum + length[part] + coupling, 0);
  const count = Math.floor(around / (long(train) + gap));
  if (count < 1) throw new Error(`a train ${long(train)} m long doesn't fit on a line of ${around} m`);
  const trains = Array.from({ length: count }, () => [...train]);
  let room = around - count * (long(train) + gap);
  for (let i = 0; room >= length.wagon + coupling; i++) {
    trains[i % count]!.push('wagon');
    room -= length.wagon + coupling;
  }
  return trains;
}

/** A wagon's top, from its middle, leaning with the line. */
function topOf(part: Train[number], half: number, grade: number): GroundPoint[] {
  const up = TRAIN.containers;
  const [left, right] = { engine: [0, 0], greenEngine: [0, 0], wagon: [0, 0], goodsWagon: [up, up], rampUp: [0, up], rampDown: [up, 0] }[part] as [number, number];
  return [[-half, left - half * grade], [half, right + half * grade]];
}

function fallBetween(b: LevelBuilder, id: string, { from, to, grade }: Span): void {
  const width = to[0] - from[0];
  const pieces = grade === 0 ? 1 : Math.ceil(width / DROP_PIECE_M);
  for (let i = 0; i < pieces; i++) {
    const [left, right] = [from[0] + (width * i) / pieces, from[0] + (width * (i + 1)) / pieces];
    const lowest = Math.min(from[1] + (left - from[0]) * grade, from[1] + (right - from[0]) * grade);
    b.drop({ id: `${id}-drop-${i + 1}`, from: left, to: right, y: lowest - TRAIN.fallen });
  }
}

/** Something that never moves, but that anyone underneath can drive through: the high bridge. */
export function fixed(b: LevelBuilder, id: string, look: Look, points: readonly GroundPoint[]): void {
  const [x, y] = points[0]!;
  const still: LevelMotion = { kind: 'shuttle', stops: [[x, y], [x, y]], travel: 1, wait: 1 };
  b.mover({ id, look, top: points.map(([px, py]): GroundPoint => [px - x, py - y]), motion: still });
}

/** How high the high bridge is over the line below. */
export const HIGH_BRIDGE_M = 6;
/** Quick, so nobody waits more than about six seconds for it. */
const LIFT = { half: 4, travel: 2.4, wait: 1.3 } as const;
/** The goods line below stops for breath halfway, at a pier with a flag. */
const PIER = 14;
/** The bridge's last level stretch, long enough to hide the express under. */
const BRIDGE_END = 9.5;
/** The way up from the lift: gentle enough (12 degrees) for a starter car to climb from a standstill. */
const UP_RAMP = 10.5;
/** The bridge reaches this far past the line below, which leaves room for enough wagons that the gaps stay small. */
const BRIDGE_PAST = 4.5;
/** How far before the platform's edge the lift's right side is. */
const LIFT_BEFORE_EDGE = 11;

export interface HighBridgeOptions extends LineOptions {
  chest: { id: string; part: 'magnet' };
}

/**
 * A line with a high bridge over it. Drive on, and you're on the goods train
 * below. Wait on the lift, and it takes you up to a goods train standing on
 * the bridge, with the chest on one of its wagons; from there the express
 * runs on over the bridge, and a ramp comes down at the next station.
 * Whoever misses the express lands on the goods train underneath.
 */
export function highBridge(b: LevelBuilder, { chest, ...options }: HighBridgeOptions) {
  const [edge, y] = b.end;
  const top = y + HIGH_BRIDGE_M;
  const liftX = edge - LIFT_BEFORE_EDGE - LIFT.half;
  const low = y - TRAIN.under;
  b.mover({
    id: `${options.id}-lift`,
    look: 'goodsLift',
    top: [[-LIFT.half, 0], [LIFT.half, 0]],
    motion: { kind: 'shuttle', stops: [[liftX, low], [liftX, top]], travel: LIFT.travel, wait: LIFT.wait },
  });
  const under = line(b, options);
  platform(b, PIER);
  b.flag(`${options.id}-pier`, under.to + PIER / 2);
  const onwards = line(b, { ...options, id: `${options.id}-onwards` });
  const standing = standingTrain(b, options.id, liftX + LIFT.half, top, chest);
  const end = onwards.to + BRIDGE_PAST;
  fixed(b, `${options.id}-ramp`, 'steelRamp', [[end, top], [end + BRIDGE_END, top], [end + BRIDGE_END + HIGH_BRIDGE_M / Math.tan((24 * Math.PI) / 180), y]]);
  const span: Span = { from: [standing.end, top], to: [end, top], grade: 0 };
  ring(b, { id: `${options.id}-express`, span, speed: 8, train: ['greenEngine', 'wagon', 'wagon', 'wagon'], gap: 4 });
  b.railway({ from: span.from, to: span.to, bed: 'highBridge', sheds: true });
  return { ...under, to: onwards.to, parts: [under, onwards], liftX, top, chestX: standing.chestX, express: { from: standing.end, to: end } };
}

/** Up a ramp, over the containers, past the chest and the engine, and down again. */
function standingTrain(b: LevelBuilder, id: string, x0: number, y: number, chest: HighBridgeOptions['chest']) {
  const { deck, containers, length } = TRAIN;
  const tall = deck + containers;
  let x = x0;
  const part = (name: string, look: Look, long: number, from: number, to: number) => {
    fixed(b, `${id}-${name}`, look, [[x, y + from], [x + long, y + to]]);
    x += long;
  };
  part('landing', 'steelBridge', 3, 0, 0);
  part('up', 'steelRamp', UP_RAMP, 0, tall);
  part('containers', 'goodsWagon', length.goodsWagon, tall, tall);
  part('down', 'rampDown', length.rampDown, tall, deck);
  const wagon = x;
  part('chest-wagon', 'wagon', length.wagon, deck, deck);
  part('engine', 'greenEngine', length.greenEngine, deck, deck);
  part('off', 'steelRamp', 4, deck, 0);
  part('shed', 'steelBridge', TRAIN.hidden * 2 + 1, 0, 0);
  const chestX = wagon + length.wagon / 2;
  // Chests stand on solid ground, everywhere: a plate just under the wagon's planks.
  const plate = y + deck - 0.02;
  b.solid(`${id}-chest-plate`, [[chestX - 1.5, plate], [chestX + 1.5, plate], [chestX + 1.5, plate - 0.2], [chestX - 1.5, plate - 0.2]]);
  b.chest({ ...chest, x: chestX, y: plate });
  return { chestX, end: x };
}

/** The last platform, the gate, and the end wall. */
export function lastPlatform(b: LevelBuilder, { length, flag }: { length: number; flag: string }) {
  const { start, end } = platform(b, length);
  b.flag(flag, start + 12);
  b.finish(6);
  return { start, end };
}

export type { LevelRailway };
