/**
 * Lost Temple (level 14), laid out one section at a time.
 * Metres, x right, y up. About 1,300 m.
 *
 * Old stone in the jungle. The temple guards its treasure two ways: with
 * spike pits across the road, and with giant boulders. Each boulder has a
 * passage of its own. It waits on a ledge over the way in, comes down behind
 * you, and chases you out at the other end.
 *
 * The three passages ask for more each time. The first is a straight run
 * downhill to a doorway the boulder can't get through. The second has a dip
 * to hide in, and gates that drop behind you. The third is the longest, with
 * both of those and pits to jump at full speed.
 *
 * Fights hold the road as everywhere else, and never in a passage: nobody can
 * stand and fight with a boulder coming. There's a flag after every fence and
 * another at the end of every passage, and at least 20 m from a flag to the
 * next pit or boulder, because a heavy car needs that much to get up speed.
 */
import { LevelBuilder } from '../builder.ts';
import { gateRun, hill, meadow } from '../sections/hills.ts';
import { Temple } from '../sections/temple.ts';
import type { LevelData } from '../types.ts';

function buildLostTemple() {
  const b = new LevelBuilder('lost-temple', -12, 0, 'grass');
  const temple = new Temple(b);

  // ------------------------------------------------ the jungle path, a small fight, and one small pit
  const path = meadow(b, { length: 86, humps: 2, humpWidth: 16, humpHeight: 0.6 });
  b.flag('start', 0);
  b.swarm(path.start + 33, 2);
  b.robot('rumbleball', path.start + 38).robot('chatterbox', path.start + 43);
  b.fight('path-fence', path.start + 20, path.start + 53);
  b.ammoBox('jungle-path', path.start + 58);
  b.flag('first-pit', path.start + 63);
  temple.pit(2.5).flat(12).pit(2.8);

  // ------------------------------------------------ the first boulder: straight downhill, and out through a doorway
  const firstRun = meadow(b, { length: 36, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('first-boulder', firstRun.start + 6);
  const first = temple.passage('first', { end: 'door', haste: 0.92 }, ({ road }) => road.flat(10).slope(6, 22));

  // ------------------------------------------------ the courtyard
  const court = meadow(b, { length: 86, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('courtyard', court.start + 7);
  b.ammoBox('past-the-first-boulder', court.start + 2);
  b.robot('rumbleball', court.start + 27);
  b.swarm(court.start + 32, 2);
  b.robot('chatterbox', court.start + 39).robot('buzzbolt', court.start + 47);
  b.fight('courtyard-fence', court.start + 8, court.start + 55);
  b.flag('three-pits', court.start + 64);
  b.cacheOnLedge('temple-balcony', court.start + 73.5);
  temple.pit(3).flat(11).ramp(1.1).pit(4, -0.6).flat(12).pit(3);
  // Little ones to squash on the way from one jump to the next.
  b.swarm(court.start + 93);

  // ------------------------------------------------ the old steps
  const steps = hill(b, { height: 6, top: 44, flat: 14 });
  b.flag('old-steps', steps.start + 2);
  b.robot('chatterbox', steps.topStart + 6);
  b.robot('buzzbolt', steps.topStart + 13);
  b.swarm(steps.topStart + 18, 2);
  b.robot('rumbleball', steps.topStart + 32);
  b.fight('steps-fence', steps.topStart, steps.topStart + 40, steps.top);
  b.ammoBox('foot-of-the-old-steps', steps.foot + 2);

  // ------------------------------------------------ the second boulder: a dip to hide in, and a gate
  const secondRun = meadow(b, { length: 38, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('second-boulder', secondRun.start + 8);
  const second = temple.passage('second', { end: 'pit', haste: 0.94 }, (passage) => {
    passage.road.flat(20).pit(3).flat(8);
    passage.dip(9).gate();
    passage.road.flat(12).pit(3).flat(5).pit(3.2);
  });

  const snakes = meadow(b, { length: 62, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('snake-hall', snakes.start + 7);
  b.robot('chatterbox', snakes.start + 26);
  b.swarm(snakes.start + 31, 2);
  b.robot('rumbleball', snakes.start + 37).robot('buzzbolt', snakes.start + 43);
  b.fight('snake-fence', snakes.start + 8, snakes.start + 56);
  b.ammoBox('past-the-snakes', snakes.start + 61.5);

  // ------------------------------------------------ the echoing hall
  const hall = meadow(b, { length: 86, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('echo-hall', hall.start + 6);
  b.robot('buzzbolt', hall.start + 30);
  b.swarm(hall.start + 33, 2);
  b.robot('blockhead', hall.start + 40).robot('chatterbox', hall.start + 47);
  b.fight('hall-fence', hall.start + 7, hall.start + 57);
  b.flag('four-pits', hall.start + 66);
  b.cacheOnLedge('echo-balcony', hall.start + 75.5);
  temple.pit(2.8).flat(9).pit(3).flat(9).pit(3.2).flat(9).pit(3);
  b.swarm(hall.start + 107);

  // ------------------------------------------------ up to the idol and its treasure: a ramp and a jump for every step
  const climb = meadow(b, { length: 22, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('up-to-the-idol', climb.start + 2);
  temple.ramp(1.3).pit(3.6, -0.2).flat(10).ramp(1.3).pit(3.6, -0.2).flat(7);
  const idol = meadow(b, { length: 14, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('idol', idol.start + 2);
  const treasure = temple.altar(1, 7);
  b.chest({ id: 'tracks-chest', x: treasure, y: b.y, part: 'tracks' });
  temple.slope(5, 6);
  b.ammoBox('below-the-idol', b.x - 4);

  // ------------------------------------------------ the high terrace
  const terrace = hill(b, { height: 5, top: 46, flat: 14 });
  b.flag('high-terrace', terrace.start + 2);
  b.robot('boingo', terrace.topStart + 8, 0.5);
  b.robot('zipbug', terrace.topStart + 14);
  b.robot('moltworm', terrace.topStart + 24).robot('rumbleball', terrace.topStart + 31);
  b.fight('terrace-fence', terrace.topStart, terrace.topStart + 42, terrace.top);

  // ------------------------------------------------ the last boulder, with everything in its way
  const thirdRun = meadow(b, { length: 34, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('last-boulder', thirdRun.start + 4);
  const third = temple.passage('third', { end: 'door', haste: 0.96 }, (passage) => {
    passage.road.flat(8).slope(4, 7).pit(3).flat(7).ramp(1.1).pit(4, -0.6).flat(5);
    passage.gate().dip(9, 'hiding-place').gate();
    passage.road.flat(17).pit(3).flat(10);
  });

  // ------------------------------------------------ the sun court
  const sunCourt = meadow(b, { length: 70, humps: 1, humpWidth: 18, humpHeight: 0.7 });
  b.flag('sun-court', sunCourt.start + 7);
  b.ammoBox('past-the-last-boulder', sunCourt.start + 1);
  // The hardest fight comes last: a Blockhead to get past, with the rest right behind it.
  b.robot('blockhead', sunCourt.start + 27);
  b.swarm(sunCourt.start + 32, 2);
  b.robot('rumbleball', sunCourt.start + 37).robot('chatterbox', sunCourt.start + 43);
  b.fight('last-temple-fence', sunCourt.start + 8, sunCourt.start + 60);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'temple-gate' });
  b.cacheOnLedge('sun-balcony', last.start + 20.7);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  return { level: { ...b.build(), temple: { chases: temple.chases, pits: temple.pits } }, places: { first, second, third, idol } };
}

const built = buildLostTemple();

export const LOST_TEMPLE: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const TEMPLE = built.places;
