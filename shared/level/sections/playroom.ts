/**
 * Giant's Playroom's sections. You are the size of a toy, so the ground is
 * flat floorboards, and everything you climb is a toy standing on them:
 * pencils lean on things and make ramps, books pile up into cliffs, and
 * alphabet blocks make platforms.
 *
 * The wheels touch one line, as everywhere: up the pencil, along the top of
 * the toys, and off their far side. The toys drawn there are cut to that same
 * line, so what you see is what you drive on. Everything under it is packed
 * with toys, so there is no way in underneath and nothing to get stuck in.
 *
 * Each section starts and ends on the floor and returns its places; the
 * level puts the robots on top.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';

const DEG = Math.PI / 180;
/** How steeply a pencil leans unless told otherwise, degrees. */
const PENCIL_DEGREES = 15;
/**
 * Every cliff has a pencil propped against its far side, this steep (any
 * steeper and heavy cars still hang on it). At speed
 * you sail off the edge and never touch it. Creeping over, you slide down it:
 * off a sheer edge a slow car hung there by its belly, and had to press "Stuck?".
 */
const SLIDE_DEGREES = 30;
/** Books in a pile are about this thick, one after another, metres. */
const THICKNESS = [1.1, 0.7, 0.9, 1.3, 0.8];
/** A long shelf is made of piles side by side, each about this wide. */
const PILE_WIDTH = 11;
/** Books under a pencil stop this far short of it, so they never poke through. */
const UNDER_PENCIL = 0.35;
/** A book any thinner than this looks like a sheet of paper. */
const THINNEST = 0.45;

/** Flat floorboards. */
export function floor(b: LevelBuilder, length: number) {
  const [x0, y0] = b.end;
  b.road([[x0 + length, y0]]);
  return { start: x0, end: x0 + length };
}

/** Lays the wheels' line over some toys, while the floor carries on underneath. */
function overToys(b: LevelBuilder, points: GroundPoint[]): void {
  const [x0, y0] = b.end;
  b.roadOnly(points);
  b.skyline([[b.x, y0]]);
  b.stroke(b.edgeStyle, [[x0, y0], [b.x, y0]]);
}

/** One level top of a stack: how long, and how high above the floor. */
export interface Shelf {
  length: number;
  height: number;
}

export interface BooksOptions {
  /** The tops, left to right, each lower than the one before. */
  shelves: Shelf[];
  degrees?: number;
  /** A gentle pencil at the far end, that can be driven both ways, instead of a cliff. */
  pencilDown?: boolean;
}

/** Up a pencil onto stacked books, along the top, and off the other end. */
export function books(b: LevelBuilder, { shelves, degrees = PENCIL_DEGREES, pencilDown = false }: BooksOptions) {
  const y0 = b.y;
  const tops = overShelves(b, shelves, degrees, pencilDown ? degrees : SLIDE_DEGREES);
  tops.forEach((top, i) => {
    const next = tops[i + 1]?.y ?? y0;
    const steepness = i === tops.length - 1 && pencilDown ? degrees : SLIDE_DEGREES;
    pile(b, top, y0, {
      left: (y) => (i === 0 ? under(top.y - y, degrees) : 0),
      right: (y) => (y > next ? under(top.y - y, steepness) : 0),
    });
  });
  return { tops, end: b.x };
}

/** Up a pencil onto a row of alphabet blocks, all one size, and off the other end. */
export function blocks(b: LevelBuilder, { letters, size, degrees = PENCIL_DEGREES }: { letters: string; size: number; degrees?: number }) {
  const y0 = b.y;
  const [top] = overShelves(b, [{ length: letters.length * size, height: size }], degrees, SLIDE_DEGREES);
  [...letters].forEach((letter, i) => b.toy({ kind: 'block', left: top!.start + i * size, bottom: y0, size, letter }));
  return { top: top!, end: b.x };
}

interface Top {
  start: number;
  end: number;
  y: number;
}

/**
 * The wheels' line over some level tops: a pencil up to the first, a steep
 * one down from each to the next, and one at `lastDegrees` down to the floor.
 * Lays the pencils too; what holds them up is for the caller.
 */
function overShelves(b: LevelBuilder, shelves: readonly Shelf[], degrees: number, lastDegrees: number): Top[] {
  const [x0, y0] = b.end;
  const points: GroundPoint[] = [[x0, y0]];
  const pencil = (toX: number, toY: number) => {
    const from = points[points.length - 1]!;
    const to: GroundPoint = [toX, toY];
    points.push(to);
    b.toy({ kind: 'pencil', from, to });
    b.allowSteep(from, to);
  };
  const tops: Top[] = [];
  let x = x0 + along(shelves[0]!.height, degrees);
  shelves.forEach(({ length, height }, i) => {
    const [, lastY] = points[points.length - 1]!;
    const y = y0 + height;
    pencil(i === 0 ? x : x + along(lastY - y, SLIDE_DEGREES), y);
    points.push([x + length, y]);
    tops.push({ start: x, end: x + length, y });
    x += length;
  });
  pencil(x + along(tops[tops.length - 1]!.y - y0, lastDegrees), y0);
  overToys(b, points.slice(1));
  return tops;
}

/** How far a pencil reaches along the floor to rise this high. */
const along = (height: number, degrees: number) => height / Math.tan(degrees * DEG);

/** How far a book may stick out under a pencil, with its top this far below the pencil's top end. */
const under = (down: number, degrees: number) => Math.max(0, along(down, degrees) - UNDER_PENCIL);

/** Piles of books side by side, filling one shelf from the floor to its top. The outer ones may stick out under a pencil. */
function pile(b: LevelBuilder, top: Top, floorY: number, stickOut: { left: (y: number) => number; right: (y: number) => number }): void {
  const count = Math.max(1, Math.round((top.end - top.start) / PILE_WIDTH));
  const width = (top.end - top.start) / count;
  for (let i = 0; i < count; i++) {
    const left = top.start + i * width;
    let bottom = floorY;
    thicknesses(top.y - floorY, i).forEach((thick, layer, all) => {
      const y = layer === all.length - 1 ? top.y : bottom + thick;
      b.toy({
        kind: 'book',
        left: left - (i === 0 ? stickOut.left(y) : 0),
        right: left + width + (i === count - 1 ? stickOut.right(y) : 0),
        bottom,
        top: y,
      });
      bottom = y;
    });
  }
}

/** Shares a height out into books of different thicknesses, starting somewhere new in each pile. */
function thicknesses(height: number, from: number): number[] {
  const parts: number[] = [];
  let left = height;
  for (let i = from * 2; left > 0.001; i++) {
    const thick = THICKNESS[i % THICKNESS.length]!;
    // The last book takes up what's left, rather than leaving a sliver.
    const next = left - thick < THINNEST ? left : thick;
    parts.push(next);
    left -= next;
  }
  return parts;
}

export interface RunOptions {
  id: string;
  /** Marbles set off while a car is between these. */
  trigger: number;
  until: number;
  /** Where the track ends and marbles drop. */
  at: number;
  every: number;
  leftEnd: number;
  rightEnd: number;
  withSwitch?: boolean;
  /** Drawing only: it changes nothing about when or where marbles drop. */
  shape?: TrackShape;
}

/** How a track gets to its open end: straight down, round one bend, or round two, like an S. */
export type TrackShape = 'plain' | 'bend' | 'S';

/** Every track is this long, so every marble gives the same warning whatever its track's shape, metres. */
const TRACK_LENGTH = 17.5;
/** The last bit of a track dips to its open end. Metres from the end, right and up. */
const DIP: GroundPoint[] = [[0, 0], [0.5, 0.17], [1, 0.29], [1.6, 0.35]];
/** From one level of a track to the next: a marble only just fits between them. */
const LEVEL_UP = 1.65;
const BEND_STEPS = 12;
/** Where the bends are, metres right of the open end. */
const RIGHT_BEND = 6.5;
const LEFT_BEND = 4.2;
/** The plain track comes down in a gentle curve. */
const PLAIN: GroundPoint[] = [[3, 0.5], [6, 1.2], [10, 1.7], [14, 2.5]];

/** A half circle from `from` up to the next level, bulging right (1) or left (-1). */
function bend([x, y]: GroundPoint, bulge: 1 | -1): GroundPoint[] {
  const r = LEVEL_UP / 2;
  return Array.from({ length: BEND_STEPS + 1 }, (_, i): GroundPoint => {
    const angle = (Math.PI * i) / BEND_STEPS;
    return [x + bulge * r * Math.sin(angle), y + r - r * Math.cos(angle)];
  });
}

/**
 * A track's middle line, from where marbles come into view down to its open
 * end at (0, 0). It's worked out from the open end up, and its far end is as
 * long as it takes to make the whole thing TRACK_LENGTH.
 */
export function trackLine(shape: TrackShape): GroundPoint[] {
  const low = DIP[DIP.length - 1]![1];
  const points: GroundPoint[] = shape === 'plain' ? [[0, 0], ...PLAIN] : [...DIP, ...bend([RIGHT_BEND, low], 1)];
  if (shape === 'S') points.push(...bend([LEFT_BEND, low + LEVEL_UP], -1));
  const [x, y] = points[points.length - 1]!;
  const left = TRACK_LENGTH - lengthOf(points);
  // The plain track's last stretch goes on climbing; one bend leaves a track coming from the left, two from the right.
  const last: GroundPoint = shape === 'plain' ? [x + left * 0.94, y + left * 0.34] : [x + (shape === 'bend' ? -left : left), y];
  return [...points, last].reverse();
}

export function lengthOf(line: readonly GroundPoint[]): number {
  return line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i]![0], y - line[i]![1]), 0);
}

/** How high the open end hangs over the road: clear of any hop. */
const TRACK_END_UP = 5;
/**
 * The switch hangs this far before the open end, where a hop just reaches it.
 * On this side of the drop, whoever flips it isn't in the way of what comes next.
 */
const SWITCH_AT = { left: 3, up: 3 };

/** A marble run overhead. Add it once the road under it is there. */
export function marbleRun(b: LevelBuilder, { at, withSwitch, shape = 'plain', ...run }: RunOptions) {
  const road = b.heightAt(at);
  const def = {
    ...run,
    track: trackLine(shape).map(([x, y]): GroundPoint => [at + x, road + TRACK_END_UP + y]),
    ...(withSwitch ? { switch: { x: at - SWITCH_AT.left, y: road + SWITCH_AT.up } } : {}),
  };
  b.marbleRun(def);
  return { ...def, at };
}

/** A last stretch of floor, the gate, and the end wall. */
export function gateFloor(b: LevelBuilder, options: { length: number; flag: string }) {
  const { start, end } = floor(b, options.length);
  b.flag(options.flag, start + 11);
  b.finish(6);
  return { start, end };
}
