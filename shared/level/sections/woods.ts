/**
 * Whispering Woods' own sections: rivers, and hills with logs at the top.
 * The rest of the road is Green Hills' (`hills.ts`).
 *
 * A river is crossed on a rope bridge, or by leaping it. Leaping is where you
 * can fall in: the far bank slopes up at its edge, as Dino Volcano's stones
 * do, so a car that drops a little still lands on its wheels. The drop also
 * means a slow car falls right in, and never gets wedged from bank to bank.
 */
import type { LevelBuilder } from '../builder.ts';
import { LOWEST_DECK } from '../../sim/bridges.ts';
import { climb, descend } from './hills.ts';
import { EDGE, edgeOf } from './volcano.ts';

/** The water is this far below the lower bank: clear of the lowest a bridge ever dips. */
const WATER_BELOW = LOWEST_DECK + 0.8;
/** The river bed. */
const RIVER_DEPTH = 7;

/** A rope bridge over a river. Ends on the far bank, `rise` higher. */
export function bridge(b: LevelBuilder, options: { id: string; width: number; rise?: number }) {
  const { id, width, rise = 0 } = options;
  const from = b.end;
  b.valley(width, rise, RIVER_DEPTH);
  const to = b.end;
  b.bridge({ id, from, to });
  b.water({ id: `${id}-river`, from: from[0], to: to[0], y: Math.min(from[1], to[1]) - WATER_BELOW });
  return { from: from[0], to: to[0], middle: (from[0] + to[0]) / 2, bank: from[1] };
}

/** A river to leap: `width` metres of nothing, then a bank `step` lower. */
export function leap(b: LevelBuilder, options: { id: string; width: number; step?: number }) {
  const { id, width, step = 0.8 } = options;
  const [from, y] = b.end;
  const farY = y - step;
  b.valley(width, farY - EDGE.height - y, RIVER_DEPTH);
  const to = b.x;
  b.road(edgeOf(to, farY));
  b.water({ id, from, to, y: farY - EDGE.height - WATER_BELOW });
  return { from, to, bank: farY };
}

/**
 * A hill with logs waiting on top. The first rumbles while you're still on
 * the flat, so that you meet it on the slope, and each of the others a little later. They roll down to the flat before
 * the slope, and no further.
 */
export function logHill(b: LevelBuilder, options: { height: number; top: number; flat: number; logs: number }) {
  const { height, top, flat, logs } = options;
  const up = climb(b, { height, top, flat });
  const foot = up.start + flat;
  for (let i = 0; i < logs; i++) b.log({ trigger: foot - 24, from: up.topStart + 1.5 + i * 1.4, to: foot - 5, wait: i * 1.7 });
  const down = descend(b, { drop: height, flat: 6 });
  return { ...up, foot, end: down.end };
}
