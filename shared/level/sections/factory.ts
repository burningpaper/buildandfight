/**
 * Robot Factory's sections: conveyor belts, and presses over them.
 *
 * - `floorBelt`: a belt lying along road that's already there, flat or on an
 *   even slope.
 * - `pitBelts`: belts on legs instead of a bridge, over a scrap pit, with a
 *   gap to hop before each. Fall in and you're back at the flag.
 * - `press`: a press over the road, or over a belt lying on it.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import { PRESS } from '../../sim/twists/factory/presses.ts';
import { edgeOf } from './volcano.ts';

/** A conveyor belt. Its top is a level line or an even slope, but for its ends. */
export interface LevelBelt {
  id: string;
  /** Left to right. */
  top: GroundPoint[];
  /** To the right when positive, m/s. */
  speed: number;
  /** It runs the other way for half of every so many seconds; `start` is how far into that it is at the beginning. */
  switches?: { every: number; start: number };
  /** About this many metres from one crate on it to the next. None when left out. */
  cratesEvery?: number;
  /** Over a pit: how deep the belt is. Left out, it lies on the ground. */
  thick?: number;
}

/** A press standing over (x, y), a spot on the road. */
export interface LevelPress {
  id: string;
  x: number;
  y: number;
  /** Seconds from one thump to the next, and how far into that it is at the beginning. */
  every: number;
  start: number;
}

/** A pit full of scrap, from rim to rim. `y` is the top of the scrap. */
export interface LevelPit {
  from: number;
  to: number;
  y: number;
}

export interface LevelFactory {
  belts: LevelBelt[];
  presses: LevelPress[];
  pits: LevelPit[];
}

/** How far a belt stands out of the floor: nothing that a wheel notices. */
const OVER_FLOOR = 0.08;
/** At each end its top goes down into the floor over this much, metres. */
const TUCK = 0.5;
/** A belt on legs: this deep, and its pit goes down this far to the scrap, and on to the bottom, metres. */
const SLAB = 0.5;
const SCRAP_BELOW = 2.4;
const PIT_DEPTH = 9;
/** A car whose middle is this low over the next belt, in the gap before it, won't get up there. */
const FALLEN_M = 0.1;
/** The same hop as between Pirate Cove's ships, where it was measured: metres across, and down. */
const HOP = { gap: 2, step: 0.5 } as const;

export function factoryOf(b: LevelBuilder): LevelFactory {
  b.factory ??= { belts: [], presses: [], pits: [] };
  return b.factory;
}

type Run = Pick<LevelBelt, 'speed' | 'cratesEvery' | 'switches'>;

/** A belt along the road from one x to another. The road between must be one straight line. */
export function floorBelt(b: LevelBuilder, id: string, from: number, to: number, run: Run): LevelBelt {
  const at = (x: number, over: number): GroundPoint => [x, b.heightAt(x) + over];
  const belt: LevelBelt = { id, top: [at(from, -0.02), at(from + TUCK, OVER_FLOOR), at(to - TUCK, OVER_FLOOR), at(to, -0.02)], ...run };
  factoryOf(b).belts.push(belt);
  return belt;
}

/** Belts on legs over a scrap pit, each a hop from the last and a little lower. Ends on the far side, as high as the last belt. */
export function pitBelts(b: LevelBuilder, id: string, widths: readonly (Run & { width: number })[]) {
  const [rim, rimY] = b.end;
  const factory = factoryOf(b);
  let [x, y] = b.end;
  const gaps: { from: number; to: number; y: number }[] = [];
  const hop = () => {
    gaps.push({ from: x, to: x + HOP.gap, y: y - HOP.step + FALLEN_M });
    x += HOP.gap;
    y -= HOP.step;
  };
  const belts = widths.map(({ width, ...run }, i) => {
    hop();
    const belt: LevelBelt = { id: `${id}-${i + 1}`, top: [...edgeOf(x, y), [x + width, y]], thick: SLAB, ...run };
    factory.belts.push(belt);
    x += width;
    return belt;
  });
  hop();
  const [edge, ...rest] = edgeOf(x, y);
  b.valley(edge![0] - rim, edge![1] - rimY, PIT_DEPTH);
  b.road(rest);
  gaps.forEach((gap, i) => b.drop({ id: `${id}-gap-${i + 1}`, ...gap }));
  // Anyone who gets down there some other way isn't left there.
  b.drop({ id: `${id}-pit`, from: rim, to: x, y: y - SLAB - 1 });
  factory.pits.push({ from: rim, to: x, y: Math.min(rimY, y) - SCRAP_BELOW });
  return { rim, belts, farRim: x, far: b.x };
}

/** A press over the road at `x`, thumping `start` seconds into its beat. */
export function press(b: LevelBuilder, x: number, start = 0, every: number = PRESS.every): LevelPress {
  const { presses } = factoryOf(b);
  const one: LevelPress = { id: `press-${presses.length + 1}`, x, y: b.heightAt(x), every, start };
  presses.push(one);
  return one;
}
