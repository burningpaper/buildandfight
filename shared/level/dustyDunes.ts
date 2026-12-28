/**
 * Dusty Dunes (LEVELS.md, level 3), laid out one section at a time.
 * Metres, x right, y up. About 1,100 m.
 *
 * The desert is about the ground under your wheels. Sand grips less and holds
 * plain wheels back; flat rock is fast. Sinking pits sit in hollows in the
 * sand: they hold every car to a crawl, and a car that stays in one for 4 s
 * sinks and comes back at the last flag. So no pit is wider than 8 m (a car
 * crawling through at 3 m/s gets out in time), none is steeper than about
 * 18° (or a crawling car can't climb out), and pits are always at least
 * 18 m apart, so the sand lets go of you before the next one.
 *
 * The road, left to right:
 *
 *   start rock · flat sand (Zipbugs) · two dunes · rock shelf · pit
 *   · two dunes (Buzzbolts)                         ← the first 120 m, as before
 *   · soft dunes · a run of pits, short and long, with rock between
 *   · the long sandy climb (paddle wheels romp up it) to the skeleton,
 *     on its rock floor halfway along, with the paddle-wheel chest
 *   · down again, and rolling dunes under Buzzbolts
 *   · a field of rock shelves with pits between them
 *   · the Rumbleball ridges · Blockhead rock · Snapjaw and the gate
 *
 * The sections are in `sections/desert.ts`.
 */
import { LevelBuilder } from './builder.ts';
import { rock, rockShelf, sand, sandSlope, sinkingPit } from './sections/desert.ts';
import type { LevelData } from './types.ts';

/**
 * Zipbugs in a row, 1.3 m apart: drive straight through them. Three early
 * on; the later swarm is bigger.
 */
function swarm(b: LevelBuilder, x: number, count = 3): void {
  for (let i = 0; i < count; i++) b.robot('zipbug', x + i * 1.3);
}

function buildDustyDunes() {
  const b = new LevelBuilder('dusty-dunes', -12, 0, 'rock');
  // Robots are placed out of reach of every flag (checked by the tests), small to large.
  const pits: (readonly [number, number])[] = [];
  // A pit's sides are steepest at depth × π / width. Past about 18° a car held
  // to a crawl can't climb out of the sinking sand, so short pits are shallower.
  const pit = (width: 7 | 8) => pits.push(sinkingPit(b, { width, depth: width === 8 ? 0.8 : 0.7 }).pit);

  // ------------------------------------------------ the first 120 m, as before
  rock(b, 20);
  b.flag('start', 0);
  b.scenery('cactus', -6, 0, 1).scenery('cactus', 11, 0, 0.7);
  const flat = sand(b, { flat: 14, count: 2 });
  swarm(b, flat.start + 7.5);
  const shelf = rockShelf(b, { height: 1.2, length: 18 });
  b.flag('rock-shelf', shelf.start + 6, shelf.top);
  b.scenery('cactus', shelf.start + 8.5, shelf.top, 0.8);
  pit(8);
  const dunes2 = sand(b, { flat: 6, count: 2 });
  b.robot('buzzbolt', dunes2.start + 14).robot('buzzbolt', dunes2.start + 26);
  // Packs (Stage 33b): most robots come in mixed groups now.
  swarm(b, dunes2.start + 20);

  // ------------------------------------------------ soft dunes
  const soft = sand(b, { flat: 10, count: 3, width: 18, height: 1.5 });
  b.flag('soft-dunes', soft.start + 4);
  swarm(b, soft.dunesStart + 26);
  b.robot('buzzbolt', soft.dunesStart + 32);
  b.scenery('cactus', soft.dunesStart + 18, b.heightAt(soft.dunesStart + 18), 0.8);

  // ------------------------------------------------ a run of pits, short and long
  const pitRock = rock(b, 14);
  b.flag('pits', pitRock.start + 7);
  pit(7);
  sand(b, { flat: 20 });
  pit(8);
  const between = rock(b, 20);
  b.robot('blockhead', between.start + 12).robot('buzzbolt', between.start + 6);
  pit(7);
  const afterPits = sand(b, { flat: 18, count: 2, width: 16, height: 1.6 });
  b.robot('buzzbolt', afterPits.dunesStart + 8);
  swarm(b, afterPits.dunesStart + 20);
  b.flag('before-the-climb', afterPits.start + 10);

  // ------------------------------------------------ the long sandy climb to the skeleton
  const up = sandSlope(b, { rise: 5, length: 46 });
  b.robot('buzzbolt', up.start + 30);
  swarm(b, up.start + 20, 2);
  sand(b, { flat: 8 });
  const skeleton = rock(b, 22);
  b.flag('skeleton', skeleton.start + 3);
  b.chest({ id: 'skeleton', x: skeleton.start + 10, y: b.y, part: 'paddle' });
  b.scenery('skeleton', skeleton.start + 10, b.y, 1);
  sand(b, { flat: 6 });
  const down = sandSlope(b, { rise: -5, length: 40 });
  b.scenery('cactus', down.end - 4, b.y, 0.9);
  b.flag('after-the-skeleton', down.end - 2);

  // ------------------------------------------------ rolling dunes under Buzzbolts
  const rolling = sand(b, { flat: 14, count: 4, width: 16, height: 2 });
  b.robot('buzzbolt', rolling.dunesStart + 12).robot('buzzbolt', rolling.dunesStart + 46);
  swarm(b, rolling.dunesStart + 38, 5);
  b.robot('blockhead', rolling.dunesStart + 30).robot('rumbleball', rolling.dunesStart + 54);
  const restRock = rock(b, 16);
  b.flag('rolling-dunes', restRock.start + 8);

  // ------------------------------------------------ rock shelves with pits between
  sand(b, { flat: 12 });
  // Sand after each pit: climbing a shelf straight out of a pit, still held
  // to a crawl, the starter car sank every time.
  rockShelf(b, { height: 1.2, length: 20 });
  pit(7);
  sand(b, { flat: 6 });
  const shelf2 = rockShelf(b, { height: 1.6, length: 22 });
  b.flag('shelves', shelf2.topStart + 3, shelf2.top);
  pit(7);
  sand(b, { flat: 6 });
  const shelf3 = rockShelf(b, { height: 1.2, length: 20 });
  b.robot('blockhead', shelf3.topEnd - 1, 0).robot('buzzbolt', shelf3.topEnd - 8);
  sand(b, { flat: 20 });

  // ------------------------------------------------ the dune sea, and a mesa to rest on
  const sea = sand(b, { count: 3, width: 18, height: 2.2 });
  b.robot('buzzbolt', sea.start + 27).robot('blockhead', sea.start + 36);
  swarm(b, sea.start + 12, 2);
  swarm(b, sea.start + 44);
  const seaRock = rock(b, 16);
  b.flag('dune-sea', seaRock.start + 10);
  pit(8);
  sand(b, { flat: 20 });
  const mesaUp = sandSlope(b, { rise: 3, length: 28 });
  const mesa = rock(b, 24);
  b.flag('mesa', mesa.start + 4);
  b.robot('blockhead', mesa.end - 2, 0, 'blockhead-mesa');
  b.scenery('cactus', mesa.start + 12, b.y, 1);
  sandSlope(b, { rise: -3, length: 28 });
  sand(b, { flat: 16, count: 2, width: 16, height: 1.6 });
  b.robot('buzzbolt', mesaUp.start + 14);

  // ------------------------------------------------ the Rumbleball ridges
  const ridge = sand(b, { count: 1, height: 2.4, flatAfter: 2 });
  b.robot('rumbleball', ridge.start + 8, 0, 'rumbleball-ridge').robot('buzzbolt', ridge.start + 4);
  pit(8);
  const gap = sand(b, { flat: 22 });
  b.flag('ridges', gap.start + 14);
  const ridge2 = sand(b, { count: 1, width: 20, height: 2.6, flatAfter: 10 });
  b.robot('rumbleball', ridge2.start + 10, 0, 'rumbleball-ridge-2').robot('buzzbolt', ridge2.start + 16);

  // ------------------------------------------------ Blockhead rock, a last pit, and the gate
  const blockRock = rock(b, 40);
  b.flag('blockhead-rock', blockRock.start + 4);
  b.robot('blockhead', blockRock.start + 26, 0, 'blockhead-rock').robot('rumbleball', blockRock.start + 34);
  swarm(b, blockRock.start + 19);
  b.scenery('cactus', blockRock.start + 34, b.y, 0.7);
  const lastDunes = sand(b, { flat: 8, count: 2, width: 16, height: 1.8, flatAfter: 4 });
  b.robot('buzzbolt', lastDunes.dunesStart + 10).robot('buzzbolt', lastDunes.dunesStart + 24);
  pit(7);
  sand(b, { flat: 20 });
  const last = rock(b, 56);
  b.flag('before-the-boss', last.start + 28);
  // Snapjaw guards the gate.
  b.robot('snapjaw', last.start + 44.5, 0, 'snapjaw-gate');
  b.scenery('cactus', last.start + 2, b.y, 0.9).scenery('cactus', last.start + 22, b.y, 0.6);
  b.finish(6);

  return {
    level: b.build(),
    places: { pitDepth: 0.8, pits, climb: { start: up.start, end: up.end, steepest: up.steepest }, x: { pit1: pits[0]!, chest: skeleton.start + 10, end: last.end } },
  };
}

const built = buildDustyDunes();

export const DUSTY_DUNES: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const DUNES = built.places;
