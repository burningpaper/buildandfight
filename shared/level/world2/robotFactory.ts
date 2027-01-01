/**
 * Robot Factory (level 17), laid out one section at a time. Metres, x right,
 * y up. About 1,150 m.
 *
 * Here they make the robots. Conveyor belts carry you along, or back where
 * you came from, and some change their minds; their arrows always show which
 * way. Big presses thump down on a steady beat, and squash whoever is under
 * them, robots too: leading one under a press is the best trick in the level.
 *
 * Belts on legs cross the scrap pits. There's at least 20 m from each flag to
 * the edge of one: a heavy car needs that much to get up speed.
 *
 * The road, left to right:
 *
 *   the loading bay: a slow belt going your way, and a small fight · the
 *   first press, all by itself · a belt against you, and a fight round a
 *   press · up an escalator to a fight · two belts over a pit · Zipbugs
 *   coming off the line at you, with a press in the way · three belts over a
 *   pit · a fight, and the helper bot · the press line: a belt that carries
 *   you under three of them · up a belt that runs down, to a fight · belts
 *   that switch, and a fight on one, between two presses · four belts over
 *   the last pit · the last fight · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { PRESS } from '../../sim/twists/factory/presses.ts';
import { floorBelt, pitBelts, press } from '../sections/factory.ts';
import { gateRun, hill, meadow } from '../sections/hills.ts';
import type { LevelData } from '../types.ts';

/** Level road before a hill, and the curves at its foot and its brow: a belt lies on the straight part between them. */
const HILL = { flat: 8, footCurve: 2.4, browCurve: 3.8 } as const;
/** A third of a beat: presses in a row come down one after the other. */
const THIRD = PRESS.every / 3;

function buildRobotFactory() {
  const b = new LevelBuilder('robot-factory', -12, 0, 'rock');
  const floor = (length: number, humps = 0) => meadow(b, { length, humps, humpWidth: 16, humpHeight: 0.6 });
  /** A hill with a belt on its way up. */
  const escalator = (id: string, speed: number, height: number, top: number) => {
    const up = hill(b, { height, top, flat: HILL.flat });
    floorBelt(b, id, up.start + HILL.flat + HILL.footCurve, up.topStart - HILL.browCurve, { speed });
    return up;
  };

  // ------------------------------------------------ the loading bay
  const bay = floor(106, 1);
  b.flag('start', 0);
  const first = floorBelt(b, 'first-belt', bay.start + 32, bay.start + 50, { speed: 2, cratesEvery: 6 });
  b.swarm(bay.start + 66);
  b.robot('boingo', bay.start + 73).robot('rivetron', bay.start + 75);
  b.fight('bay-fence', bay.start + 60, bay.start + 86);
  b.ammoBox('loading-bay', bay.start + 91.5);
  b.flag('first-press', bay.start + 98);

  // ------------------------------------------------ the first press, and a belt against you
  const hall = floor(108);
  press(b, hall.start + 14);
  floorBelt(b, 'backwards', hall.start + 22, hall.start + 38, { speed: -2.5, cratesEvery: 6 });
  b.swarm(hall.start + 57);
  press(b, hall.start + 64);
  b.robot('blockhead', hall.start + 69).robot('rivetron', hall.start + 73).robot('rivetron', hall.start + 76.5);
  b.fight('hall-fence', hall.start + 41, hall.start + 88);
  b.ammoBox('past-the-first-press', hall.start + 93);
  b.flag('escalator', hall.start + 98);

  // ------------------------------------------------ up an escalator
  const loft = escalator('escalator-belt', 3, 6, 42);
  b.robot('buzzbolt', loft.topStart + 8).robot('rivetron', loft.topStart + 16);
  b.swarm(loft.topStart + 22, 5);
  b.fight('loft-fence', loft.topStart, loft.topStart + 39, loft.top);

  // ------------------------------------------------ two belts over a pit
  const landing = floor(48);
  b.flag('first-pit', landing.start + 24);
  b.cacheOnLedge('loading-shelf', landing.start + 21);
  const two = pitBelts(b, 'two', [{ width: 18, speed: 2 }, { width: 18, speed: 2.5 }]);

  // ------------------------------------------------ the line the Zipbugs come off
  const line = floor(92);
  b.flag('zipbug-line', line.start + 8);
  b.ammoBox('start-of-the-zipbug-line', line.start + 14.5);
  press(b, line.start + 26, THIRD);
  floorBelt(b, 'zipbug-belt', line.start + 30, line.start + 62, { speed: -2.5 });
  b.swarm(line.start + 40, 2);
  b.swarm(line.start + 48, 2);
  b.swarm(line.start + 56, 1);
  b.robot('rivetron', line.start + 62);
  b.fight('line-fence', line.start + 9, line.start + 76);
  b.flag('three-belts', line.start + 84);

  // ------------------------------------------------ three belts over a pit
  const ledge = floor(14);
  const three = pitBelts(b, 'three', [{ width: 18, speed: -2 }, { width: 18, speed: 3 }, { width: 20, speed: -2.5 }]);

  // ------------------------------------------------ the helper bot
  const store = floor(138);
  b.flag('store-room', store.start + 8);
  b.robot('boingo', store.start + 26).robot('rivetron', store.start + 34);
  press(b, store.start + 40, 2 * THIRD);
  b.swarm(store.start + 42, 1);
  b.robot('blockhead', store.start + 52);
  b.fight('store-fence', store.start + 9, store.start + 63);
  b.ammoBox('past-the-store-room', store.start + 67.5);
  b.flag('helper-bot', store.start + 72);
  b.chest({ id: 'helper-chest', x: store.start + 80, y: b.heightAt(store.start + 80), part: 'helper' });
  b.cacheOnLedge('store-shelf', store.start + 108);

  // ------------------------------------------------ the press line, and up a belt that runs down
  const pressLine = floor(52);
  floorBelt(b, 'press-belt', pressLine.start - 20, pressLine.start + 24, { speed: 2.5, cratesEvery: 11 });
  [-10, 2, 14].forEach((at, i) => press(b, pressLine.start + at, (2 - i) * THIRD));
  b.flag('roof', pressLine.start + 38);
  const roof = escalator('down-belt', -2, 6, 46);
  b.robot('saucerer', roof.topStart + 10).robot('rivetron', roof.topStart + 18);
  b.swarm(roof.topStart + 24, 3);
  b.robot('chatterbox', roof.topStart + 31).robot('rivetron', roof.topStart + 35);
  b.fight('roof-fence', roof.topStart, roof.topStart + 41, roof.top);

  // ------------------------------------------------ belts that change their minds
  const sorting = floor(108);
  b.flag('sorting-room', sorting.start + 8);
  b.ammoBox('below-the-roof', sorting.start - 6);
  floorBelt(b, 'switching', sorting.start + 18, sorting.start + 36, { speed: 2.5, switches: { every: 10, start: 0 }, cratesEvery: 6 });
  press(b, sorting.start + 44, THIRD);
  floorBelt(b, 'sorting-belt', sorting.start + 48, sorting.start + 76, { speed: 3, switches: { every: 12, start: 3 } });
  b.swarm(sorting.start + 50, 2);
  b.robot('rivetron', sorting.start + 56).robot('blockhead', sorting.start + 72);
  press(b, sorting.start + 80, 2 * THIRD);
  b.fight('sorting-fence', sorting.start + 9, sorting.start + 88);
  b.ammoBox('past-the-sorting-room', sorting.start + 92.5);
  b.flag('last-pit', sorting.start + 97);

  // ------------------------------------------------ four belts over the last pit
  const edge = floor(12);
  const four = pitBelts(b, 'four', [
    { width: 18, speed: 3 },
    { width: 20, speed: 2.5, switches: { every: 10, start: 0 } },
    { width: 18, speed: -3 },
    { width: 20, speed: 2.5, switches: { every: 10, start: 5 } },
  ]);

  // ------------------------------------------------ the last fight, and Snapjaw
  const gates = floor(72);
  b.flag('packing-room', gates.start + 6);
  press(b, gates.start + 34);
  b.swarm(gates.start + 28, 2);
  b.swarm(gates.start + 38, 3);
  b.robot('blockhead', gates.start + 46).robot('rumbleball', gates.start + 52);
  b.fight('last-fence', gates.start + 7, gates.start + 62);
  const last = gateRun(b, { length: 60, flag: 'before-the-gate' });
  b.cacheOnLedge('last-shelf', last.start + 20.7);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  return { level: b.build(), places: { first, pits: [two, three, four], sections: { bay, hall, loft, landing, line, ledge, store, pressLine, roof, sorting, edge, gates, last } } };
}

const built = buildRobotFactory();

export const ROBOT_FACTORY: LevelData | null = built.level;

/** Key places, named so tests can talk about them. */
export const FACTORY_PLACES = built.places;
