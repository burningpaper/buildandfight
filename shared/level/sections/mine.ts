/**
 * Crystal Caverns' own sections: mine carts on rails over the chasms, and
 * crystal spikes that fall from the roof. The hills between are Green Hills'
 * (`hills.ts`).
 *
 * A cart is a big flat truck. Its deck stays level however steep the rails
 * are, so nobody slides about on it. Carts creep out from under one platform,
 * nose to tail, so there's nearly always one to drive on to. Then the brakes
 * come off: each line has its own way of getting to the far side, and there
 * every cart creeps in again, level with the platform, to let you off.
 *
 * Miss one, or fall off, and you're back at the last flag, unharmed.
 *
 * Metres, x right, y up. Seconds.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelMotion, LevelRailMark } from '../types.ts';
import { motionAt } from '../../sim/movers.ts';
import type { LevelDark } from './manor.ts';

export const CART = {
  /** Its deck: room for the longest vehicle, and a robot that jumps on. */
  length: 10,
  /** The deck's middle is this far over the rails, so its ends clear them on a steep run. */
  deck: 1.9,
  /** Under a platform it runs this far below the top, so it never drags at whoever is parked there. */
  under: 0.12,
  /** How fast it creeps past a platform's edge, m/s. */
  creep: 2.6,
  /** At least this long from one cart to the next: at a creep they're nearly touching, seconds. */
  apart: 4.1,
  /** Its middle starts, and ends, this far inside a platform: all of it out of sight. */
  hidden: 5.7,
  /** The middle of a vehicle this far below the lowest part of a deck near it has fallen. */
  fallen: 0.5,
} as const;

/** The roof, where spikes and crystals hang, is this high over the road, or over the decks: as high as it can be and still be on the screen, metres. */
export const ROOF_M = 8;
/** How far the chasm goes down below the lowest rails, metres. Further than any Boingo dares to hop. */
const CHASM_M = 10;
/** An isle's top is this far below the decks that go over it: room for a robot under the rails. */
export const ISLE_BELOW_M = 3.1;
/** The edge you drive off on to is worn down, so no wheel runs into its corner (as Train Yard's are). */
const WORN = { along: 3, down: 0.25 } as const;
/** Falls are looked for in pieces this long, so that they follow the rails down. */
const DROP_PIECE_M = 2;

/** One stretch of rails, from where the last one ended. */
export interface Leg {
  along: number;
  up: number;
  /** How fast the cart goes by the end of it, m/s... */
  speed: number;
  /** ...and how steep the rails are there, degrees. Downhill is negative. */
  slope?: number;
  /** The rails are broken here, and the cart jumps it. */
  jump?: boolean;
}

export interface LevelCartLine {
  id: string;
  /** The edges of the two platforms. */
  from: GroundPoint;
  to: GroundPoint;
  marks: readonly LevelRailMark[];
  /** Where there are no rails, from one x to another. */
  broken: readonly (readonly [number, number])[];
}

/** A crystal spike in the roof with its root at (x, y). Every so often it glows and shakes, falls, and grows back. */
export interface LevelSpike {
  id: string;
  x: number;
  y: number;
  /** Where it breaks. */
  bottom: number;
  /** From one fall to the next, and how far into that it is at the beginning, seconds. */
  every: number;
  start: number;
}

/** A bunch of crystals that shines, growing up from (x, y) or hanging down. */
export interface LevelGlow {
  x: number;
  y: number;
  scale: number;
  colour: 0 | 1 | 2 | 3;
  hangs?: boolean;
}

export interface LevelMine {
  lines: LevelCartLine[];
  spikes: LevelSpike[];
  glows: LevelGlow[];
  dark: LevelDark[];
}

export interface CartLineOptions {
  id: string;
  legs: readonly Leg[];
  /** Rock standing in the chasm under the rails, from one distance along the line to another: somewhere for robots to wait. */
  isles?: readonly (readonly [number, number])[];
}

/** From the platform the road has got to, over to the next one. */
export function cartLine(b: LevelBuilder, { id, legs, isles = [] }: CartLineOptions) {
  const from = b.end;
  const { marks, broken } = layRails(from, legs);
  const last = marks.at(-2)!;
  const to: GroundPoint = [last.x, last.y + CART.under];
  const decks = sampleRails(marks);
  const deckAt = (x: number) => heightOn(decks, x);
  layChasm(b, to, Math.min(...decks.map(([, y]) => y)) - CART.deck - CHASM_M, isles.map(([a, z]) => [from[0] + a, from[0] + z] as const), deckAt);
  const seconds = marks.at(-1)!.t;
  const carts = Math.floor(seconds / CART.apart);
  for (let i = 0; i < carts; i++) {
    const motion: LevelMotion = { kind: 'rails', marks, start: (seconds * i) / carts };
    b.mover({ id: `${id}-${i + 1}`, look: 'mineCart', top: [[-CART.length / 2, 0], [CART.length / 2, 0]], motion });
  }
  catchFalls(b, id, from, to, decks);
  // Only so that a wheel left hanging off a cart counts as a fall.
  b.railway({ from, to, bed: 'canyon', sheds: false });
  const line: LevelCartLine = { id, from, to, marks, broken };
  return { line, id, from: from[0], to: to[0], y: from[1], toY: to[1], deckAt, isleY: (at: number) => deckAt(from[0] + at) - ISLE_BELOW_M };
}

/** When a cart is where, and how fast it's going. It starts and ends at a creep, out of sight. */
function layRails([x0, y0]: GroundPoint, legs: readonly Leg[]): { marks: LevelRailMark[]; broken: [number, number][] } {
  const { creep, hidden, under } = CART;
  const y = y0 - under;
  const marks: LevelRailMark[] = [{ t: 0, x: x0 - hidden, y, vx: creep, vy: 0 }];
  const broken: [number, number][] = [];
  const all: Leg[] = [{ along: hidden, up: 0, speed: creep }, ...legs, { along: hidden, up: 0, speed: creep }];
  let speed: number = creep;
  for (const { along, up, speed: next, slope = 0, jump } of all) {
    const last = marks.at(-1)!;
    const turn = (slope * Math.PI) / 180;
    const t = last.t + (2 * Math.hypot(along, up)) / (speed + next);
    marks.push({ t, x: last.x + along, y: last.y + up, vx: next * Math.cos(turn), vy: next * Math.sin(turn) });
    if (jump) broken.push([last.x, last.x + along]);
    speed = next;
  }
  return { marks, broken };
}

/** The way a deck's middle goes, every twentieth of a second. */
export function sampleRails(marks: readonly LevelRailMark[]): GroundPoint[] {
  const motion: LevelMotion = { kind: 'rails', marks };
  const steps = Math.ceil(marks.at(-1)!.t * 20);
  return Array.from({ length: steps }, (_, i): GroundPoint => {
    const { x, y } = motionAt(motion, (marks.at(-1)!.t * i) / steps);
    return [x, y];
  });
}

/** How high a line like that is at `x`. */
export function heightOn(line: readonly GroundPoint[], x: number): number {
  const next = Math.max(1, Math.min(line.length - 1, line.findIndex(([px]) => px >= x)));
  const [[ax, ay], [bx, by]] = [line[next - 1]!, line[next]!];
  return ay + ((x - ax) / (bx - ax)) * (by - ay);
}

/** Down off this platform, along the bottom, over the isles, and up on to the next. */
function layChasm(b: LevelBuilder, to: GroundPoint, floor: number, isles: readonly (readonly [number, number])[], deckAt: (x: number) => number): void {
  const [x, y] = b.end;
  const ground = (points: GroundPoint[]) => b.roadOnly(points).skyline(points);
  ground([[x, floor]]);
  for (const [left, right] of isles) {
    const top = Math.min(deckAt(left), deckAt(right)) - ISLE_BELOW_M;
    ground([[left, floor], [left, top], [right, top], [right, floor]]);
    b.stroke(b.edgeStyle, [[left, top], [right, top]]);
  }
  ground([[to[0], floor], [to[0], to[1] - WORN.down], [to[0] + WORN.along, to[1]]]);
  b.stroke(b.edgeStyle, [[to[0], to[1] - WORN.down], [to[0] + WORN.along, to[1]]]);
  // Each platform is flat for as far as there are carts under it.
  const level = CART.hidden + CART.length / 2 + 1;
  b.road([[to[0] + level, to[1]]]);
  // And a dark way in under both, where the carts come out and go in.
  for (const [edge, top, way] of [[x, y, -1], [to[0], to[1], 1]] as const) {
    b.cave([[edge, top - 0.5], [edge, top - MOUTH.tall], [edge + way * MOUTH.deep, top - MOUTH.tall], [edge + way * (MOUTH.deep + 1.2), top - 1.8], [edge + way * MOUTH.deep, top - 0.5]]);
  }
}

const MOUTH = { tall: 3.1, deep: 3 } as const;

/** Below every deck there could be at this x. A deck is level, so on a slope one end of it is well below the rails' middle line. */
function catchFalls(b: LevelBuilder, id: string, from: GroundPoint, to: GroundPoint, decks: readonly GroundPoint[]): void {
  const pieces = Math.ceil((to[0] - from[0]) / DROP_PIECE_M);
  const reach = CART.length / 2;
  for (let i = 0; i < pieces; i++) {
    const [left, right] = [i, i + 1].map((n) => from[0] + ((to[0] - from[0]) * n) / pieces) as [number, number];
    const near = decks.filter(([x]) => x > left - reach && x < right + reach).map(([, y]) => y);
    b.drop({ id: `${id}-drop-${i + 1}`, from: left, to: right, y: Math.min(...near) - CART.fallen });
  }
}
