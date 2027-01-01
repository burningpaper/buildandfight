/**
 * Sugar Rush's own sections: chocolate rivers crossed on blocks of jelly,
 * jelly set into the road, and puddles of toffee.
 *
 * Every block of jelly knows where it throws you: on to the middle of the
 * next one, or well onto the bank. So a river can be crossed by anything that
 * can get to its first block, at any speed (sim/twists/sugarRush.ts).
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelJellyBlock, LevelSweets } from '../types.ts';

/** How far the river banks go down. */
const RIVER_DEPTH = 26;
/** The chocolate lies this far below the lowest block's top, so a miss is a real fall, but a short one. */
const CHOCOLATE_BELOW = 2.2;
/** A throw that ends on a bank comes down this far in from its edge, metres. */
const ONTO_THE_BANK_M = 5;
/** ...and one from jelly in the road comes down this far past the jelly. */
const PAST_THE_PATCH_M = 9;
/** Doughnuts over a river hang this far above the higher of the blocks either side: where the middle of a car goes by. */
const DOUGHNUT_UP_M = 3;

const COLOURS: readonly LevelJellyBlock['colour'][] = ['green', 'pink', 'yellow', 'purple', 'blue'];

export const noSweets = (): LevelSweets => ({ jellies: [], toffee: [], doughnuts: [] });

function addJelly(sweets: LevelSweets, jelly: Omit<LevelJellyBlock, 'colour'>): void {
  sweets.jellies.push({ ...jelly, colour: COLOURS[sweets.jellies.length % COLOURS.length]! });
}

export function doughnut(sweets: LevelSweets, x: number, y: number): void {
  sweets.doughnuts.push({ id: `doughnut-${sweets.doughnuts.length + 1}`, x, y });
}

export interface Block {
  /** Metres of chocolate before it. None before the first: you drive straight on. */
  gap: number;
  width: number;
  /** Its top's height over the last one's, or the bank's. */
  step: number;
}

export interface RiverOptions {
  id: string;
  blocks: readonly Block[];
  /** The chocolate after the last block, and the far bank's height over it. */
  last: { gap: number; step: number };
}

/** A chocolate river with blocks of jelly standing in it. Ends on the far bank's edge. */
export function jellyRiver(b: LevelBuilder, sweets: LevelSweets, { id, blocks, last }: RiverOptions) {
  const [bank, bankY] = b.end;
  let [x, y] = b.end;
  const placed = blocks.map(({ gap, width, step }) => {
    const from = x + gap;
    x = from + width;
    y += step;
    return { from, to: x, middle: (from + x) / 2, y };
  });
  const farBank = x + last.gap;
  const farY = y + last.step;
  const chocolate = Math.min(farY, ...placed.map((block) => block.y)) - CHOCOLATE_BELOW;
  const bottom = Math.min(bankY, farY) - RIVER_DEPTH;
  const landings: GroundPoint[] = [
    [bank - ONTO_THE_BANK_M, bankY],
    ...placed.map((block): GroundPoint => [block.middle, block.y]),
    [farBank + ONTO_THE_BANK_M, farY],
  ];
  placed.forEach((block, i) => {
    const name = `${id}-${i + 1}`;
    b.solid(`jelly-${name}`, [[block.from, bottom], [block.from, block.y], [block.to, block.y], [block.to, bottom]], 'jelly');
    addJelly(sweets, { id: name, from: block.from, to: block.to, y: block.y, standing: true, left: landings[i]!, right: landings[i + 2]! });
    const next = landings[i + 2]!;
    // Every other throw, and never the first: that one is often straight after a fight.
    if (i % 2) doughnut(sweets, (block.middle + next[0]) / 2, Math.max(block.y, next[1]) + DOUGHNUT_UP_M);
  });
  b.valley(farBank - bank, farY - bankY, RIVER_DEPTH);
  b.water({ id, from: bank, to: farBank, y: chocolate });
  return { id, bank, bankY, farBank, farY, chocolate, blocks: placed };
}

/** Jelly set into flat road: it throws you over whatever comes next. */
export function jellyPatch(b: LevelBuilder, sweets: LevelSweets, id: string, width: number) {
  const [from, y] = b.end;
  const to = from + width;
  b.road([[to, y]], { surface: 'jelly' });
  addJelly(sweets, { id, from, to, y, standing: false, left: [from - PAST_THE_PATCH_M, y], right: [to + PAST_THE_PATCH_M, y] });
  doughnut(sweets, to + PAST_THE_PATCH_M / 2 - 1, y + DOUGHNUT_UP_M);
  return { from, to, y };
}

/** A puddle of toffee on flat road. */
export function toffeePuddle(b: LevelBuilder, sweets: LevelSweets, width: number) {
  const [from, y] = b.end;
  const to = from + width;
  b.road([[to, y]], { surface: 'toffee' });
  sweets.toffee.push([[from, y], [to, y]]);
  return { from, to, y };
}

/** Plain flat road. */
export function flat(b: LevelBuilder, length: number): void {
  b.road([[b.x + length, b.y]]);
}
