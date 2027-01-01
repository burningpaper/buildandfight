/**
 * Funfair Frenzy's own sections: bumper cars, strong-man hammers, and big
 * wheels that lift you up a wall. Its loops are in `loops.ts`.
 *
 * Everything here keeps to the shared clock, and none of it is solid except
 * the floor of a cabin, so nothing can wedge, squash or trap anybody.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelMarker, LevelMotion } from '../types.ts';

export type FairColour = 'red' | 'blue' | 'yellow' | 'green' | 'pink';

/** A bumper car driving to and fro. Its motion is of the floor under its middle. */
export interface LevelBumperCar {
  id: string;
  colour: FairColour;
  motion: Extract<LevelMotion, { kind: 'shuttle' }>;
}

/**
 * A strong-man machine, standing on flat road at (x, y). The hammer comes down
 * at `x`. Whoever stands on the far end of its see-saw, at `pad`, as it lands
 * is thrown up to the bell.
 */
export interface LevelHammer extends LevelMarker {
  pad: number;
  /** How far into its beat it is at the beginning, seconds. */
  start?: number;
}

/** A big wheel, for drawing: its cabins are `movers`. `road` is what it stands half under, `bank` where it takes you. */
export interface LevelBigWheel extends LevelMarker {
  radius: number;
  road: number;
  bank: number;
  /** The wall it lifts you up. */
  wall: number;
}

/** A striped stall beside the road, to look at. */
export interface LevelStall {
  x: number;
  y: number;
  kind: 'tickets' | 'candyFloss' | 'popcorn' | 'prizes';
}

export interface LevelFunfair {
  bumperCars: LevelBumperCar[];
  hammers: LevelHammer[];
  wheels: LevelBigWheel[];
  /** The bumper cars' floors, from x to x. */
  rinks: { from: number; to: number; y: number }[];
  stalls: LevelStall[];
}

export const noFunfair = (): LevelFunfair => ({ bumperCars: [], hammers: [], wheels: [], rinks: [], stalls: [] });

// ---------------------------------------------------------------- bumper cars

const RINK = {
  /** Floor for each car to drive up and down on, metres. */
  each: 11,
  /** Seconds from one end to the other, and waiting there. */
  travel: 1.9,
  wait: 0.5,
  /** The next one sets off this much later, so there's always a gap somewhere. */
  apart: 1.1,
} as const;

/** A flat floor with a bumper car for each colour, each driving up and down its own part of it. */
export function bumperCars(b: LevelBuilder, fair: LevelFunfair, id: string, colours: readonly FairColour[]) {
  const [from, y] = b.end;
  const to = from + colours.length * RINK.each;
  b.road([[to, y]]);
  colours.forEach((colour, i) => {
    const left = from + i * RINK.each;
    const stops: GroundPoint[] = [[left + 2, y], [left + RINK.each - 2, y]];
    fair.bumperCars.push({ id: `${id}-${i + 1}`, colour, motion: { kind: 'shuttle', stops, travel: RINK.travel, wait: RINK.wait, start: i * RINK.apart } });
  });
  fair.rinks.push({ from, to, y });
  return { from, to };
}

export function stalls(b: LevelBuilder, fair: LevelFunfair, ...list: [LevelStall['kind'], number][]): void {
  for (const [kind, x] of list) fair.stalls.push({ kind, x, y: b.heightAt(x) });
}

// ---------------------------------------------------------------- hammers

/** From under the hammer to the other end of its see-saw, metres. */
export const SEESAW_M = 5;

/** A strong-man hammer on road that's already flat there. `side` is which side of the hammer the see-saw throws you up on. */
export function hammer(b: LevelBuilder, fair: LevelFunfair, id: string, x: number, { side = -1, start }: { side?: 1 | -1; start?: number } = {}): LevelHammer {
  const made: LevelHammer = { id, x, y: b.heightAt(x), pad: x + side * SEESAW_M, ...(start === undefined ? {} : { start }) };
  fair.hammers.push(made);
  return made;
}

// ---------------------------------------------------------------- the big wheel

const WHEEL = {
  radius: 6,
  /** It turns one cabin on at a time. At each stop one cabin is level with the road and the next with the bank. */
  cabins: 8,
  /**
   * Seconds to turn one cabin on, and to let people on and off. Waiting for a
   * cabin and riding it up is never as long as being stuck (exploreRun.ts),
   * and it still sets off gently enough to keep everybody's wheels on its floor.
   */
  travel: 1.8,
  wait: 1.2,
  /** Half a cabin's floor: room for the longest car. */
  halfCabin: 2.25,
  /** Between a cabin that has stopped and the wall. */
  clear: 0.05,
  /** Flat road before the first cabin comes down through it. */
  approach: 5,
} as const;

/** Where the cabin at the bank stops, over the wheel's middle. The one at the road stops as far under it. */
const STOP_DEGREES = 180 / WHEEL.cabins;

/**
 * A big wheel, half under the road, at the foot of a wall. A cabin stops level
 * with the road there, and its next stop is the bank on top. Just keep driving
 * at the wall: a cabin scoops you up. Between the two it swings out a little,
 * in front of the earth, but the wall keeps whoever is in it where they are.
 */
export function bigWheel(b: LevelBuilder, fair: LevelFunfair, id: string): LevelBigWheel {
  const { radius, cabins, travel, wait, halfCabin, clear, approach } = WHEEL;
  const [x0, road] = b.end;
  const up = Math.sin((STOP_DEGREES * Math.PI) / 180) * radius;
  const middle: GroundPoint = [x0 + approach + halfCabin + radius, road + up];
  const wall = middle[0] + Math.cos((STOP_DEGREES * Math.PI) / 180) * radius + halfCabin + clear;
  const bank = middle[1] + up;
  b.road([[wall, road], [wall, bank]]);
  for (let i = 0; i < cabins; i++) {
    b.mover({
      id: `${id}-cabin-${i + 1}`,
      look: 'cabin',
      top: [[-halfCabin, 0], [halfCabin, 0]],
      motion: { kind: 'circle', middle, radius, stops: cabins, degrees: STOP_DEGREES, travel, wait, start: i * (travel + wait) },
    });
  }
  const wheel: LevelBigWheel = { id, x: middle[0], y: middle[1], radius, road, bank, wall };
  fair.wheels.push(wheel);
  return wheel;
}
