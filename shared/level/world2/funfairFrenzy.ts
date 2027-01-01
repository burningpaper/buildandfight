/**
 * Funfair Frenzy (level 18), laid out one section at a time. Metres, x right,
 * y up. About 1,200 m.
 *
 * A funfair at night. Its coaster track goes through loops, and if you're
 * fast enough, so do you. They grow: a small one that anybody gets round, one
 * with a hill to roll down first, a giant one at the bottom of a long slope,
 * and two in a row at the end. Too slow, and you roll back for another go.
 *
 * In between come the other rides. Bumper cars shove you about, a big wheel's
 * cabins lift you up a wall, and strong-man hammers come down with a bang,
 * and throw whoever is on the other end of the see-saw up to the bell.
 *
 * Every loop has a clear, flat run-up and the same again after it, with no
 * flag, fence, chest or robot near. Fights are on their own bits of road, in
 * the later ones with a hammer or a bumper car in the middle.
 *
 * The road, left to right:
 *
 *   the entrance, and a small fight · the small loop · bumper cars, and a
 *   fight · a hill, and the second loop · a hammer, and a fight · the first
 *   big wheel, a fight on top, and down · bumper cars, and a fight with a
 *   hammer in it · the second big wheel, and the prize on top · the long
 *   slope and the giant loop · a fight · hammers, bumper cars, and a fight
 *   · the double loop · the last fight · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { bigWheel, bumperCars, hammer, noFunfair, stalls } from '../sections/funfair.ts';
import { descend, gateRun, hill, meadow } from '../sections/hills.ts';
import { loopTheLoop } from '../sections/loops.ts';
import type { LevelData } from '../types.ts';

/** The two loops of the finale stand this far apart: one leads straight into the next. */
const TWINS_M = 16;

function buildFunfairFrenzy() {
  const b = new LevelBuilder('funfair-frenzy', -12, 0, 'grass');
  const fair = noFunfair();
  const flat = (length: number) => meadow(b, { length, humps: 0, humpWidth: 1, humpHeight: 0 });

  // ------------------------------------------------ the entrance, and the small loop
  const entrance = flat(90);
  b.flag('start', 0);
  b.swarm(entrance.start + 42, 2);
  b.robot('chatterbox', entrance.start + 48).robot('rivetron', entrance.start + 55);
  b.fight('entrance-fence', entrance.start + 32, entrance.start + 66);
  b.ammoBox('fair-entrance', entrance.start + 71.5);
  b.flag('small-loop', entrance.start + 76);
  const small = loopTheLoop(b, { id: 'small', radius: 5.5, need: 0.6, runUp: 20, after: 18 });

  // ------------------------------------------------ bumper cars, and a fight
  // The flag is a little before the rink's first words, or "Checkpoint!" would hide them.
  const queue = flat(16);
  b.flag('bumper-cars', queue.start - 2);
  bumperCars(b, fair, 'first-rink', ['red', 'blue', 'yellow']);
  const second = flat(82);
  b.robot('rumbleball', second.start + 20);
  b.robot('chatterbox', second.start + 25).robot('zipbug', second.start + 26.3);
  b.robot('chatterbox', second.start + 31).robot('buzzbolt', second.start + 37).robot('buzzbolt', second.start + 41);
  b.fight('bumper-fence', second.start + 8, second.start + 48);
  b.flag('roller-hill', second.start + 56);
  b.cacheOnLedge('over-the-bumper-cars', second.start + 77);

  // ------------------------------------------------ a hill to roll down, and the second loop
  hill(b, { height: 4.5, top: 8, flat: 2 });
  b.ammoBox('foot-of-the-roller-hill', second.start + 83.2);
  const rolling = loopTheLoop(b, { id: 'rolling', radius: 6, runUp: 14, after: 18 });

  // ------------------------------------------------ the first hammer, and a fight
  const third = flat(92);
  b.flag('strong-man', third.start + 4);
  const first = hammer(b, fair, 'first-hammer', third.start + 24);
  b.robot('moltworm', third.start + 44);
  b.robot('zipbug', third.start + 49).robot('rumbleball', third.start + 50.5);
  b.robot('rumbleball', third.start + 55).robot('chatterbox', third.start + 61);
  b.fight('hammer-fence', third.start + 32, third.start + 72);
  b.flag('big-wheel', third.start + 82);

  // ------------------------------------------------ up the big wheel, a fight on top, and down
  const firstWheel = bigWheel(b, fair, 'first-wheel');
  const top = flat(58);
  b.flag('on-the-bank', top.start + 7);
  b.robot('buzzbolt', top.start + 27).robot('chatterbox', top.start + 32);
  b.robot('moltworm', top.start + 36).robot('zipbug', top.start + 37.3);
  b.robot('rumbleball', top.start + 43);
  b.fight('bank-fence', top.start + 14, top.start + 54);
  descend(b, { drop: firstWheel.bank - firstWheel.road, flat: 4 });

  // ------------------------------------------------ bumper cars, and a fight with a hammer in it
  const yard = flat(18);
  b.flag('second-rink', yard.start + 6);
  b.ammoBox('down-from-the-bank', yard.start - 2.5);
  bumperCars(b, fair, 'second-rink', ['green', 'pink']);
  const fifth = flat(90);
  b.robot('chatterbox', fifth.start + 18);
  hammer(b, fair, 'fight-hammer', fifth.start + 30, { side: 1, start: 1 });
  b.swarm(fifth.start + 37, 2);
  b.robot('buzzbolt', fifth.start + 42).robot('rumbleball', fifth.start + 48);
  b.fight('yard-fence', fifth.start + 8, fifth.start + 58);
  b.flag('second-wheel', fifth.start + 64);
  b.cacheOnLedge('behind-the-tents', fifth.start + 85);

  // ------------------------------------------------ up again to the prize, and the long slope to the giant loop
  bigWheel(b, fair, 'second-wheel');
  const prize = flat(34);
  b.flag('prize-stall', prize.start + 7);
  b.ammoBox('up-at-the-prize-stall', prize.start + 14);
  const chest = { x: prize.start + 22, y: b.y };
  b.chest({ id: 'twin-chest', ...chest, part: 'twin' });
  descend(b, { drop: 8, flat: 4 });
  const giant = loopTheLoop(b, { id: 'giant', radius: 7.5, need: 0.85, runUp: 16, after: 20 });

  // ------------------------------------------------ two fights, with the rides in between
  const sixth = flat(80);
  b.flag('past-the-giant', sixth.start + 4);
  b.robot('buzzbolt', sixth.start + 25).robot('rumbleball', sixth.start + 30);
  b.swarm(sixth.start + 35, 2);
  b.robot('chatterbox', sixth.start + 42).robot('zipbug', sixth.start + 48);
  b.fight('giant-fence', sixth.start + 10, sixth.start + 58);
  b.flag('helter-skelter', sixth.start + 67);
  // Past the popcorn stall, as against a counter it looks like part of it.
  b.ammoBox('past-the-giant-loop', sixth.start + 71.5);
  hammer(b, fair, 'third-hammer', sixth.start + 78);
  flat(6);
  bumperCars(b, fair, 'third-rink', ['blue', 'red', 'green']);
  const seventh = flat(76);
  b.flag('last-rink', seventh.start + 5);
  b.robot('rumbleball', seventh.start + 22).robot('rumbleball', seventh.start + 27);
  hammer(b, fair, 'last-hammer', seventh.start + 33, { side: 1, start: 2 });
  b.robot('moltworm', seventh.start + 40).robot('zipbug', seventh.start + 41.3);
  b.robot('chatterbox', seventh.start + 46).robot('buzzbolt', seventh.start + 52);
  b.fight('double-fence', seventh.start + 12, seventh.start + 62);
  b.flag('double-loop', seventh.start + 71);

  // ------------------------------------------------ the double loop, and the last fight
  const twinOne = loopTheLoop(b, { id: 'double-one', radius: 6.5, runUp: 22, after: TWINS_M / 2 });
  const twinTwo = loopTheLoop(b, { id: 'double-two', radius: 7.5, runUp: TWINS_M / 2, after: 20 });
  const last = flat(64);
  b.flag('last-fight', last.start + 4);
  b.ammoBox('past-the-double-loop', last.start + 8.5);
  b.robot('rumbleball', last.start + 24).robot('chatterbox', last.start + 30);
  b.robot('chatterbox', last.start + 35).robot('zipbug', last.start + 36.3);
  b.robot('buzzbolt', last.start + 42).robot('moltworm', last.start + 47);
  b.fight('last-fence', last.start + 10, last.start + 57);
  const end = gateRun(b, { length: 60, flag: 'before-the-gate' });
  b.cacheOnLedge('candy-floss-shelf', end.start + 20.7);
  b.robot('snapjaw', end.start + 48.5, 0, 'snapjaw-gate');

  stalls(
    b, fair, ['tickets', entrance.start + 24], ['candyFloss', entrance.start + 70], ['popcorn', second.start + 52], ['candyFloss', third.start + 11],
    ['popcorn', third.start + 77], ['tickets', yard.start + 11], ['candyFloss', fifth.start + 73], ['prizes', chest.x],
    ['popcorn', sixth.start + 62], ['tickets', seventh.start + 66], ['popcorn', last.start + 14], ['candyFloss', end.start + 30],
  );

  return { level: { ...b.build(), funfair: fair }, places: { loops: [small, rolling, giant, twinOne, twinTwo], firstHammer: first, chest } };
}

const built = buildFunfairFrenzy();

export const FUNFAIR_FRENZY: LevelData | null = built.level;

/** Key places, named so tests can talk about them. */
export const FUNFAIR = built.places;
