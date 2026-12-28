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
 * The sections themselves are in `sections/desert.ts`.
 */
import { LevelBuilder } from './builder.ts';
import { rock, rockShelf, sand, sinkingPit } from './sections/desert.ts';
import type { LevelData } from './types.ts';

function buildDustyDunes() {
  const b = new LevelBuilder('dusty-dunes', -12, 0, 'rock');
  // Robots are placed out of reach of every flag (checked by the tests), small to large.

  rock(b, 20);
  b.flag('start', 0, 0);
  b.scenery('cactus', -6, 0, 1).scenery('cactus', 11, 0, 0.7);

  const flat = sand(b, { flat: 14, count: 2 });
  // A swarm on the flat sand: drive straight through them.
  for (const x of [7.5, 8.8, 10.1]) b.robot('zipbug', flat.start + x);

  const shelf = rockShelf(b, { height: 1.2, length: 18 });
  b.flag('rock-shelf', shelf.start + 6, shelf.top);
  b.scenery('cactus', shelf.start + 8.5, shelf.top, 0.8);

  const pit1 = sinkingPit(b, { width: 8, depth: 0.8 });

  const dunes2 = sand(b, { flat: 6, count: 2 });
  // Over the second pair of dunes.
  b.robot('buzzbolt', dunes2.start + 14).robot('buzzbolt', dunes2.start + 26);

  const skeleton = rock(b, 22);
  b.flag('skeleton', skeleton.start + 3, 0);
  b.chest({ id: 'skeleton', x: skeleton.start + 10, y: 0, part: 'paddle' });
  b.scenery('skeleton', skeleton.start + 10, 0, 1);

  const ridge = sand(b, { count: 1, height: 2.4, flatAfter: 2 });
  // On top of the ridge, ready to roll down at you.
  b.robot('rumbleball', ridge.start + 8, 0, 'rumbleball-ridge');

  sinkingPit(b, { width: 8, depth: 0.8 });
  sand(b, { flat: 4 });

  const last = rock(b, 56);
  // Behind its shield on the rock after the last pit.
  b.robot('blockhead', last.start + 10, 0, 'blockhead-rock');
  b.flag('before-the-boss', last.start + 28, 0);
  // Snapjaw guards the gate.
  b.robot('snapjaw', last.start + 44.5, 0, 'snapjaw-gate');
  b.scenery('cactus', last.start + 2, 0, 0.9).scenery('cactus', last.start + 22, 0, 0.6);
  b.finish(6);

  return { level: b.build(), places: { pitDepth: 0.8, x: { pit1: pit1.pit, chest: skeleton.start + 10, end: last.end } } };
}

const built = buildDustyDunes();

export const DUSTY_DUNES: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const DUNES = built.places;
