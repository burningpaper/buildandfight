/**
 * Castle Siege (level 20), laid out one section at a time. Metres, x right,
 * y up. About 1,150 m.
 *
 * A castle in the rain, ring within ring, with a moat round every one. Each
 * moat has a drawbridge that goes up and down. Hinged on the far bank, under
 * a gatehouse, it comes down to let you in, and you wait for it. Hinged on
 * the near bank it lets you out: as it goes up it's a ramp, and whoever is
 * quick flies off the end.
 *
 * Catapults throw fireballs at marked places. The first does it where there's
 * nobody else to mind. Later they throw into the fights, and at the very spot
 * where you'd stand and wait for a bridge.
 *
 * Fights hold the road as everywhere else, never on a bridge or beside one.
 * Each moat has a flag not far before it, and the islands have flags of their
 * own, so a splash costs a few seconds.
 *
 * The road, left to right:
 *
 *   the village road, and a small fight · the first drawbridge · a catapult to
 *   dodge, and a fight in the outer yard · out over a bridge that's a ramp
 *   · a fight on the hill, under fire · in and out of the gate tower
 *   · over the old wall, past two catapults · fights in the archers' yard,
 *   in the courtyard and up on the ramparts · a bridge, and the treasury with its
 *   battering ram · a fight in the great hall · three moats in a row, under
 *   fire · the last fight, in the throne yard · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { Castle } from '../sections/castle.ts';
import { climb, descend, gateRun, hill, meadow } from '../sections/hills.ts';
import type { LevelData } from '../types.ts';

function buildCastleSiege() {
  const b = new LevelBuilder('castle-siege', -12, 0, 'grass');
  const castle = new Castle(b);
  const level = (length: number) => meadow(b, { length, humps: 0, humpWidth: 10, humpHeight: 0 });

  // ------------------------------------------------ the village road, and the first drawbridge
  const village = meadow(b, { length: 96, humps: 2, humpWidth: 16, humpHeight: 0.6 });
  b.flag('start', 0);
  b.swarm(village.start + 34);
  b.robot('rivetron', village.start + 44);
  b.fight('village-fence', village.start + 20, village.start + 54);
  b.ammoBox('end-of-the-village', village.start + 64);
  b.flag('first-drawbridge', village.start + 70);
  const first = castle.moat({ id: 'first', hinged: 'far' });

  // ------------------------------------------------ the outer yard: a fireball to dodge, then a fight
  const yard = meadow(b, { length: 126, humps: 2, humpWidth: 18, humpHeight: 0.5 });
  b.flag('outer-yard', yard.start + 8);
  castle.catapult(yard.start + 43, yard.start + 23);
  b.robot('blockhead', yard.start + 54);
  b.swarm(yard.start + 61);
  b.robot('rivetron', yard.start + 76);
  b.fight('yard-fence', yard.start + 40, yard.start + 80);
  b.ammoBox('past-the-outer-yard', yard.start + 90);
  b.flag('ramp-bridge', yard.start + 97);
  const ramp = castle.moat({ id: 'ramp', hinged: 'near', start: 6 });

  // ------------------------------------------------ the hill outside, under fire
  const knoll = hill(b, { height: 5, top: 46, flat: 16 });
  b.flag('siege-hill', knoll.start + 6);
  b.robot('rivetron', knoll.topStart + 9).robot('buzzbolt', knoll.topStart + 15);
  b.swarm(knoll.topStart + 20, 2);
  b.robot('rivetron', knoll.topStart + 31);
  b.fight('hill-fence', knoll.topStart, knoll.topStart + 42, knoll.top);
  castle.catapult(knoll.topStart + 45.5, knoll.topStart + 22, 2);

  // ------------------------------------------------ in and out of the gate tower
  const approach = level(26);
  b.flag('gate-tower', approach.start + 4);
  b.ammoBox('below-siege-hill', approach.start - 9);
  const inward = castle.moat({ id: 'tower-in', hinged: 'far', start: 3 });
  const tower = level(24);
  castle.catapultAtTheBank(inward, tower.start + 12);
  b.flag('inside-the-tower', tower.start + 8);
  const outward = castle.moat({ id: 'tower-out', hinged: 'near', start: 9 });

  // ------------------------------------------------ over the old wall, with two catapults to dodge
  const wall = hill(b, { height: 4, top: 40, flat: 8 });
  b.flag('old-wall', wall.start + 4);
  castle.catapult(wall.topStart + 20, wall.topStart + 5);
  castle.catapult(wall.topStart + 38, wall.topStart + 22, 3);

  // ------------------------------------------------ the archers' yard
  const butts = meadow(b, { length: 68, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('archers-yard', butts.start + 6);
  b.robot('rivetron', butts.start + 28).robot('zipbug', butts.start + 32);
  b.robot('rivetron', butts.start + 35).robot('boingo', butts.start + 42, 0.5);
  b.fight('archers-fence', butts.start + 8, butts.start + 54);
  b.ammoBox('past-the-archers', butts.start + 64);

  // ------------------------------------------------ the courtyard
  const court = meadow(b, { length: 84, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('courtyard', court.start + 8);
  b.robot('boingo', court.start + 29, 0.5);
  b.swarm(court.start + 34, 2);
  b.robot('rivetron', court.start + 38).robot('rivetron', court.start + 46);
  b.fight('court-fence', court.start + 10, court.start + 60);
  b.cacheOnLedge('court-balcony', court.start + 78);

  // ------------------------------------------------ up on the ramparts
  const stairs = climb(b, { height: 4, top: 80, flat: 6 });
  const ramparts = stairs.topStart;
  b.flag('ramparts', ramparts + 2);
  b.robot('rivetron', ramparts + 23).robot('stormpuff', ramparts + 30);
  b.swarm(ramparts + 35);
  b.robot('rivetron', ramparts + 43);
  b.fight('rampart-fence', ramparts + 4, ramparts + 54, stairs.top);
  castle.catapult(ramparts + 58, ramparts + 30, 4);
  b.flag('inner-moat', ramparts + 66);
  b.ammoBox('end-of-the-ramparts', ramparts + 72);
  descend(b, { drop: 4, flat: 14 });

  // ------------------------------------------------ a bridge, and the treasury with its battering ram
  const inner = castle.moat({ id: 'inner', hinged: 'far', start: 8 });
  const treasury = level(40);
  castle.catapultAtTheBank(inner, treasury.start + 15);
  b.flag('treasury', treasury.start + 9);
  b.chest({ id: 'ram-chest', x: treasury.start + 28, y: b.y, part: 'ram' });

  // ------------------------------------------------ the great hall
  const hall = meadow(b, { length: 92, humps: 2, humpWidth: 18, humpHeight: 0.5 });
  b.flag('great-hall', hall.start + 6);
  b.robot('rivetron', hall.start + 29).robot('rivetron', hall.start + 34);
  b.swarm(hall.start + 38);
  b.robot('rivetron', hall.start + 48);
  b.fight('hall-fence', hall.start + 10, hall.start + 60);
  b.cacheOnLedge('hall-balcony', hall.start + 86);

  // ------------------------------------------------ three moats in a row
  const brink = level(24);
  b.flag('three-moats', brink.start + 2);
  b.ammoBox('brink-of-the-moats', brink.start + 12);
  const one = castle.moat({ id: 'three-1', hinged: 'far', start: 1 });
  const islandOne = level(26);
  castle.catapultAtTheBank(one, islandOne.start + 13);
  b.flag('first-island', islandOne.start + 8);
  const two = castle.moat({ id: 'three-2', hinged: 'near', start: 5 });
  const islandTwo = level(26);
  castle.catapultAtTheBank(two, islandTwo.start + 12);
  b.flag('second-island', islandTwo.start + 6);
  const three = castle.moat({ id: 'three-3', hinged: 'far', start: 9 });

  // ------------------------------------------------ the throne yard
  const throne = meadow(b, { length: 80, humps: 1, humpWidth: 18, humpHeight: 0.6 });
  castle.catapultAtTheBank(three, throne.start + 15);
  b.flag('throne-yard', throne.start + 8);
  b.robot('rivetron', throne.start + 29);
  b.swarm(throne.start + 34, 4);
  b.robot('blockhead', throne.start + 48);
  b.fight('last-fence', throne.start + 10, throne.start + 62);
  castle.catapult(throne.start + 66, throne.start + 40, 1);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-gate' });
  b.cacheOnLedge('kings-balcony', last.start + 20.7);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  castle.torches(
    village.start + 16, village.start + 60, yard.start + 14, yard.start + 86, knoll.start + 12, knoll.foot + 4, approach.start + 12, tower.start + 15,
    wall.start + 9, wall.topStart + 30, butts.start + 14, butts.start + 60, court.start + 18, court.start + 66, ramparts + 10, ramparts + 61,
    treasury.start + 21, treasury.start + 35, hall.start + 16, hall.start + 66, brink.start + 9, islandOne.start + 5, islandTwo.start + 16,
    throne.start + 14, throne.start + 72, last.start + 8, last.start + 34,
  );

  return { level: { ...b.build(), castle: castle.parts }, places: { first, ramp, inward, outward, inner, one, two, three } };
}

const built = buildCastleSiege();

export const CASTLE_SIEGE: LevelData | null = built.level;

/** Key places, named so tests can talk about them. */
export const CASTLE_PLACES = built.places;
