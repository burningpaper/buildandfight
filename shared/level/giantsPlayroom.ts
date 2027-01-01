/**
 * Giant's Playroom (LEVELS.md, level 7), laid out one section at a time.
 * Metres, x right, y up. About 1,100 m.
 *
 * A child's bedroom floor, and you're as small as the toys on it. Pencils are
 * ramps, books are cliffs, alphabet blocks are platforms, and an orange marble
 * run crosses overhead, dropping marbles as big as a car (sim/marbles.ts).
 *
 * As in Green Hills, fights hold the road: seven energy fences, each with a
 * pack, and open floor, toys and marbles between them. A pack chases you back
 * past its flag, but only as far as the floor goes on (sim/robots/road.ts),
 * so no robot can be left where nobody can get at it.
 *
 * The road, left to right:
 *
 *   the floorboards, and one book to try · the first fight
 *   · the first marbles, with nobody else about · a shelf of books
 *   · the second fight · the alphabet blocks, with the chest beside them
 *   · a switch to play with, and robots to roll marbles at
 *   · a fight on top of the tall books, and big stairs down
 *   · a fight with marbles rolling through it · blocks to jump off
 *   · another fight · marbles coming down a pencil at you
 *   · a fight with a switch · more books · the last fight
 *   · one last marble run · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { blocks, books, floor, gateFloor, marbleRun } from './sections/playroom.ts';
import type { LevelData } from './types.ts';

const beachBall = (b: LevelBuilder, x: number, scale: number) => b.scenery('beachBall', x, b.heightAt(x), scale);

function buildGiantsPlayroom() {
  const b = new LevelBuilder('giants-playroom', -12, 0, 'rock');

  // ------------------------------------------------ the floorboards, and one book to try
  const start = floor(b, 58);
  b.flag('start', 0);
  b.swarm(22);
  b.robot('chatterbox', 34);
  beachBall(b, 10, 1);
  books(b, { shelves: [{ length: 12, height: 1.2 }] });

  // ------------------------------------------------ the first fight
  const fight1 = floor(b, 52);
  b.flag('one-book', fight1.start + 4);
  b.swarm(fight1.start + 24);
  b.robot('buzzbolt', fight1.start + 30).robot('boingo', fight1.start + 34, 0.5);
  b.fight('first-fence', fight1.start + 5, fight1.start + 44);
  b.ammoBox('past-one-book', fight1.start + 49);

  // ------------------------------------------------ the first marbles
  const first = floor(b, 66);
  b.flag('marble-run', first.start + 2);
  const firstRun = marbleRun(b, {
    id: 'first-run', shape: 'S', at: first.start + 54, trigger: first.start + 6, until: first.start + 54, every: 5, leftEnd: first.start + 14, rightEnd: first.start + 60,
  });

  // ------------------------------------------------ a shelf of books, and the second fight
  const shelf = books(b, { shelves: [{ length: 22, height: 3 }, { length: 12, height: 1.6 }] });
  b.robot('boingo', shelf.tops[0]!.start + 14, 0.5).robot('buzzbolt', shelf.tops[1]!.start + 6);
  const fight2 = floor(b, 58);
  b.flag('off-the-shelf', fight2.start + 12);
  b.robot('buzzbolt', fight2.start + 28).robot('chatterbox', fight2.start + 34).robot('boingo', fight2.start + 38, 0.5);
  b.swarm(fight2.start + 40, 2);
  b.robot('buzzbolt', fight2.start + 42);
  b.fight('shelf-fence', fight2.start + 13, fight2.start + 51);
  b.ammoBox('before-the-alphabet', fight2.start + 56.5);

  // ------------------------------------------------ the alphabet blocks, and the chest beside them
  const before = floor(b, 14);
  b.flag('alphabet', before.start + 4);
  const abc = blocks(b, { letters: 'ABC', size: 3 });
  const beside = floor(b, 30);
  const chestX = abc.end + 6;
  b.chest({ id: 'alphabet-blocks', x: chestX, y: b.heightAt(chestX), part: 'ball' });
  beachBall(b, beside.start + 16, 1.3);
  b.cacheOnLedge('ruler-shelf', beside.start + 27);

  // ------------------------------------------------ a switch to play with
  const play = floor(b, 86);
  b.flag('switch', play.start);
  const switchRun = marbleRun(b, {
    id: 'switch-run', shape: 'S', at: play.start + 44, trigger: play.start + 4, until: play.start + 60, every: 4.5, leftEnd: play.start + 8, rightEnd: play.start + 84, withSwitch: true,
  });
  b.swarm(play.start + 64);
  b.robot('rumbleball', play.start + 70).robot('buzzbolt', play.start + 76);

  // ------------------------------------------------ a fight on the tall books, and big stairs down
  const tall = books(b, { shelves: [{ length: 66, height: 4 }, { length: 9, height: 2.6 }, { length: 9, height: 1.3 }] });
  const plateau = tall.tops[0]!;
  b.flag('tall-books', plateau.start + 10);
  b.swarm(plateau.start + 28);
  b.robot('buzzbolt', plateau.start + 36).robot('chatterbox', plateau.start + 44);
  b.fight('tall-fence', plateau.start + 11, plateau.start + 54, plateau.y);
  b.ammoBox('on-the-tall-books', plateau.start + 60.5);

  // ------------------------------------------------ a fight with marbles rolling through it
  const fight4 = floor(b, 74);
  b.flag('under-the-run', fight4.start + 8);
  b.swarm(fight4.start + 32, 2);
  b.robot('buzzbolt', fight4.start + 36).robot('chatterbox', fight4.start + 40).robot('rumbleball', fight4.start + 44).robot('boingo', fight4.start + 48, 0.5);
  b.fight('marble-fence', fight4.start + 9, fight4.start + 62);
  const fightRun = marbleRun(b, {
    id: 'fight-run', at: fight4.start + 54, trigger: fight4.start + 12, until: fight4.start + 62, every: 6, leftEnd: fight4.start + 15, rightEnd: fight4.start + 62,
  });

  // ------------------------------------------------ blocks to jump off
  b.flag('jumping-blocks', fight4.start + 68);
  blocks(b, { letters: 'JJ', size: 2 });
  const hop = floor(b, 30);
  b.robot('boingo', hop.start + 18, 0.5).robot('buzzbolt', hop.start + 24);
  blocks(b, { letters: 'UP', size: 2.4 });

  // ------------------------------------------------ another fight
  const fight5 = floor(b, 62);
  b.flag('building-blocks', fight5.start + 14);
  b.ammoBox('off-the-blocks', fight5.start + 9);
  b.robot('buzzbolt', fight5.start + 30).robot('rumbleball', fight5.start + 36);
  b.swarm(fight5.start + 37, 2);
  b.robot('buzzbolt', fight5.start + 40).robot('chatterbox', fight5.start + 42);
  b.fight('block-fence', fight5.start + 15, fight5.start + 53);
  beachBall(b, fight5.start + 20, 0.9);

  // ------------------------------------------------ marbles coming down a pencil at you
  const downhill = floor(b, 34);
  b.flag('look-up', downhill.start);
  // Turn round before the marbles come this far.
  b.cacheOnLedge('toy-shelf', downhill.start + 7.1);
  const hill = books(b, { shelves: [{ length: 30, height: 3.2 }] });
  const hillTop = hill.tops[0]!;
  b.ammoBox('top-of-the-book-hill', hillTop.start + 18);
  const hillRun = marbleRun(b, {
    id: 'hill-run', shape: 'bend', at: hillTop.start + 14, trigger: downhill.start + 6, until: hillTop.start + 14, every: 5, leftEnd: downhill.start + 10, rightEnd: hillTop.start + 20,
  });

  // ------------------------------------------------ a fight with a switch
  const fight6 = floor(b, 84);
  b.flag('second-switch', fight6.start + 10);
  b.robot('buzzbolt', fight6.start + 46).robot('boingo', fight6.start + 54, 0.5);
  b.swarm(fight6.start + 58, 2);
  b.robot('chatterbox', fight6.start + 63);
  b.fight('switch-fence', fight6.start + 11, fight6.start + 74);
  const switchFight = marbleRun(b, {
    id: 'switch-fight', shape: 'S', at: fight6.start + 34, trigger: fight6.start + 13, until: fight6.start + 74, every: 8, leftEnd: fight6.start + 17, rightEnd: fight6.start + 74, withSwitch: true,
  });

  // ------------------------------------------------ more books, and the last fight
  b.flag('last-books', fight6.end - 2);
  const stairs = books(b, { shelves: [{ length: 16, height: 3.4 }, { length: 10, height: 1.8 }], pencilDown: true });
  b.robot('boingo', stairs.tops[0]!.start + 8, 0.5);
  const fight7 = floor(b, 62);
  b.flag('last-stretch', fight7.start + 12);
  b.ammoBox('off-the-last-books', fight7.start + 4);
  b.robot('buzzbolt', fight7.start + 28).robot('blockhead', fight7.start + 34);
  b.swarm(fight7.start + 41, 2);
  b.robot('buzzbolt', fight7.start + 44);
  b.fight('last-fence', fight7.start + 13, fight7.start + 54);

  // ------------------------------------------------ one last marble run
  const last = floor(b, 60);
  b.flag('last-marbles', last.start);
  const lastRun = marbleRun(b, {
    id: 'last-run', shape: 'bend', at: last.start + 46, trigger: last.start + 4, until: last.start + 46, every: 4, leftEnd: last.start + 8, rightEnd: last.start + 54,
  });
  beachBall(b, last.start + 24, 1.1);

  // ------------------------------------------------ Snapjaw and the gate
  const gate = gateFloor(b, { length: 60, flag: 'before-the-boss' });
  b.cacheOnLedge('last-shelf-up', gate.start + 15.2);
  b.robot('snapjaw', gate.start + 48.5, 0, 'snapjaw-gate');

  return {
    level: b.build(),
    places: {
      start,
      runs: { first: firstRun, switch: switchRun, fight: fightRun, hill: hillRun, switchFight, last: lastRun },
      blocks: abc,
      chest: chestX,
      /** The tops of the tall books, where a fight is held. */
      plateau,
      end: gate.end,
    },
  };
}

const built = buildGiantsPlayroom();

export const GIANTS_PLAYROOM: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const PLAYROOM = built.places;
