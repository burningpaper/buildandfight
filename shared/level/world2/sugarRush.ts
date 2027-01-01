/**
 * Sugar Rush (level 12), laid out one section at a time. Metres, x right,
 * y up. About 1,200 m.
 *
 * A land of sweets, cut up by rivers of chocolate. Blocks of wobbly jelly
 * stand in the rivers and throw you from one to the next: that's the way
 * across, for everybody. Each river asks a little more. The first is two
 * blocks at road height, the next goes up like stairs, the great one climbs
 * to a cake and then drops you so far that you fly, and the last goes up and
 * down all the way to the gate.
 *
 * In between there's toffee. It holds your wheels, so it's worth jumping:
 * off a ramp, off jelly set into the road, or with a spring. Later it lies
 * where the fights are, and there it's your job not to be standing in it.
 *
 * As everywhere, fights hold the road: eight energy fences, none of them on a
 * river, each with a flag before it and one soon after. It's 20 m from that
 * flag to the next river's edge.
 *
 * The road, left to right:
 *
 *   jelly in the road, and a small fight · two blocks · the first toffee, and a fight
 *   · the jelly stairs · a fight in toffee on top, and down
 *   · toffee to jump, and a fight · the long low river · a fight
 *   · the candy hollow, and jelly to get out of it · a fight
 *   · up the great river to the cake and its chest, and the big drop down
 *   · a fight in toffee · the last river, up and down · the last fight
 *   · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { ramp } from '../features.ts';
import { descend, gateRun, meadow } from '../sections/hills.ts';
import { flat, jellyPatch, jellyRiver, noSweets, toffeePuddle } from '../sections/sweets.ts';
import type { LevelData } from '../types.ts';

/** Blocks most rivers are made of: wide enough to land on with room to spare. */
const WIDE = 8;
const GAP = 4;
const TOFFEE_JUMP = { degrees: 12, rise: 0.7, landing: 5 } as const;

function buildSugarRush() {
  const b = new LevelBuilder('sugar-rush', -12, 0, 'grass');
  const sweets = noSweets();
  const rivers: ReturnType<typeof jellyRiver>[] = [];
  const cross = (options: Parameters<typeof jellyRiver>[2]) => {
    const river = jellyRiver(b, sweets, options);
    rivers.push(river);
    return river;
  };
  /** The far bank, and the flag you're at if you fall in the next one. */
  const level = (length: number) => meadow(b, { length, humps: 0, humpWidth: 1, humpHeight: 0 });

  // ------------------------------------------------ jelly in the road, and the first river
  flat(b, 28);
  b.flag('start', 0);
  const firstJelly = jellyPatch(b, sweets, 'first', 7);
  const doorstep = level(74);
  b.swarm(doorstep.start + 24);
  b.robot('boingo', doorstep.start + 34, 0.5);
  b.fight('doorstep-fence', doorstep.start + 20, doorstep.start + 45);
  b.ammoBox('before-the-first-river', doorstep.start + 49.6);
  b.flag('first-river', doorstep.start + 54);
  cross({ id: 'first', blocks: [{ gap: 0, width: WIDE, step: -0.3 }, { gap: GAP, width: WIDE, step: 0 }], last: { gap: GAP, step: 0 } });

  // ------------------------------------------------ the first toffee, and the jelly stairs
  flat(b, 22);
  const firstToffee = toffeePuddle(b, sweets, 6);
  const second = level(83);
  b.flag('over-the-river', firstToffee.from - 14);
  b.robot('moltworm', second.start + 20);
  b.swarm(second.start + 27, 2);
  b.robot('moltworm', second.start + 38).robot('buzzbolt', second.start + 42);
  b.fight('toffee-fence', second.start + 12, second.start + 54);
  b.flag('jelly-stairs', second.start + 63);
  b.cacheOnLedge('over-the-toffee', second.start + 72.5);
  cross({
    id: 'stairs',
    blocks: [{ gap: 0, width: WIDE, step: -0.3 }, { gap: GAP, width: WIDE, step: 1.3 }, { gap: GAP, width: WIDE, step: 1.3 }],
    last: { gap: GAP, step: 1.2 },
  });

  // ------------------------------------------------ on top of the stairs: a fight with toffee in the middle of it
  const top = level(36);
  b.flag('top-of-the-stairs', top.start + 7);
  toffeePuddle(b, sweets, 6);
  const beyond = level(28);
  b.robot('moltworm', top.start + 27);
  b.swarm(top.start + 33, 2);
  b.robot('moltworm', beyond.start + 4).robot('buzzbolt', beyond.start + 9);
  b.fight('stairs-fence', top.start + 20, beyond.start + 18);
  b.ammoBox('top-of-the-jelly-stairs', beyond.start + 23.5);
  descend(b, { drop: 3.5, flat: 4 });

  // ------------------------------------------------ toffee to jump over, two ways
  flat(b, 22);
  b.flag('sticky-road', b.x - 14);
  const jump = ramp(b.x, b.y, TOFFEE_JUMP.degrees, TOFFEE_JUMP.rise);
  b.road([...jump.points, [jump.lip[0] + TOFFEE_JUMP.landing, b.y]]);
  toffeePuddle(b, sweets, 5);
  flat(b, 16);
  jellyPatch(b, sweets, 'over-the-sticky-road', 7);
  flat(b, 1);
  toffeePuddle(b, sweets, 6);
  const fourth = level(96);
  b.flag('past-the-toffee', fourth.start + 14);
  b.robot('boingo', fourth.start + 37, 0.5);
  b.swarm(fourth.start + 42, 2);
  b.robot('buzzbolt', fourth.start + 47).robot('boingo', fourth.start + 52, 0.5);
  b.fight('sticky-fence', fourth.start + 20, fourth.start + 66);
  b.ammoBox('past-the-sticky-road', fourth.start + 70.6);
  b.flag('low-river', fourth.start + 75);
  cross({
    id: 'low',
    blocks: [{ gap: 0, width: WIDE, step: -0.3 }, { gap: GAP, width: WIDE, step: 0.6 }, { gap: GAP + 1, width: WIDE, step: -0.6 }, { gap: GAP + 1, width: WIDE - 1, step: 0.8 }],
    last: { gap: GAP, step: 0 },
  });

  // ------------------------------------------------ a fight, then the candy hollow
  const fifth = level(72);
  b.flag('over-the-low-river', fifth.start + 8);
  b.robot('rivetron', fifth.start + 29.5).robot('buzzbolt', fifth.start + 33).robot('buzzbolt', fifth.start + 36);
  b.swarm(fifth.start + 39, 2);
  b.robot('moltworm', fifth.start + 45);
  b.fight('hollow-fence', fifth.start + 12, fifth.start + 56);
  b.ammoBox('above-the-candy-hollow', fifth.start + 60.6);
  b.flag('candy-hollow', fifth.start + 65);
  const down = descend(b, { drop: 3.3, flat: 10 });
  toffeePuddle(b, sweets, 8);
  flat(b, 12);
  // Past the toffee, hopping at whoever is still in it.
  b.robot('boingo', down.end + 11, 0.5);
  const out = cross({ id: 'hollow', blocks: [{ gap: 0, width: WIDE, step: -0.3 }, { gap: GAP, width: WIDE, step: 1.6 }], last: { gap: GAP, step: 1.6 } });

  // ------------------------------------------------ up the great river to the cake, and down again
  const sixth = level(85);
  b.flag('out-of-the-hollow', sixth.start + 8);
  b.robot('boingo', sixth.start + 27, 0.5);
  b.swarm(sixth.start + 32, 2);
  b.robot('buzzbolt', sixth.start + 35).robot('buzzbolt', sixth.start + 38).robot('moltworm', sixth.start + 41).robot('rivetron', sixth.start + 44);
  b.fight('cake-fence', sixth.start + 12, sixth.start + 56);
  b.ammoBox('foot-of-the-cake', sixth.start + 60.6);
  b.flag('great-river', sixth.start + 65);
  const up = cross({
    id: 'great',
    blocks: [{ gap: 0, width: WIDE, step: -0.3 }, { gap: GAP, width: WIDE, step: 1.6 }, { gap: GAP, width: WIDE, step: 1.6 }],
    last: { gap: GAP, step: 1.6 },
  });
  const cake = level(30);
  b.flag('on-the-cake', cake.start + 7);
  const chest = { x: cake.start + 21, y: b.y };
  b.chest({ id: 'toffee-chest', ...chest, part: 'toffee' });
  const bigDrop = cross({
    id: 'drop',
    // The fall on to the second block is what throws you over the wide chocolate after it.
    blocks: [{ gap: 0, width: WIDE, step: -0.3 }, { gap: GAP, width: 10, step: -5 }, { gap: GAP + 5, width: 10, step: 0 }],
    last: { gap: GAP + 1, step: 0.4 },
  });

  // ------------------------------------------------ a fight in toffee
  const seventh = level(34);
  b.flag('down-from-the-cake', seventh.start + 8);
  b.ammoBox('below-the-cake', seventh.start + 12.7);
  toffeePuddle(b, sweets, 7);
  const more = level(46);
  // Waiting where you come off the big drop and the toffee.
  b.robot('rivetron', seventh.start + 29).robot('boingo', seventh.start + 31, 0.5);
  b.swarm(more.start + 2, 2);
  b.robot('buzzbolt', more.start + 5).robot('buzzbolt', more.start + 8).robot('moltworm', more.start + 11);
  b.fight('last-river-fence', seventh.start + 12, more.start + 20);
  b.flag('last-river', more.start + 28);
  b.cacheOnLedge('by-the-last-river', more.start + 37.5);

  // ------------------------------------------------ the last river
  const last = cross({
    id: 'last',
    blocks: [
      { gap: 0, width: WIDE, step: -0.3 },
      { gap: GAP, width: WIDE - 1, step: 1.6 },
      { gap: GAP, width: WIDE - 1, step: 1.8 },
      { gap: GAP + 1, width: WIDE, step: -4.4 },
      { gap: GAP + 3, width: WIDE, step: 2 },
      { gap: GAP, width: WIDE - 1, step: 1.6 },
      { gap: GAP + 2, width: WIDE + 2, step: -4 },
    ],
    last: { gap: GAP + 3, step: 1 },
  });

  // ------------------------------------------------ the last fight, and the gate
  const eighth = level(69);
  b.flag('over-the-last-river', eighth.start + 8);
  b.robot('moltworm', eighth.start + 28);
  b.swarm(eighth.start + 33, 2);
  b.robot('boingo', eighth.start + 38, 0.5).robot('buzzbolt', eighth.start + 42).robot('rivetron', eighth.start + 46);
  b.fight('last-fence', eighth.start + 12, eighth.start + 59);
  const end = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.cacheOnLedge('sugar-shelf', end.start + 20.7);
  b.robot('snapjaw', end.start + 48.5, 0, 'snapjaw-gate');

  return { level: { ...b.build(), sweets }, places: { rivers, firstJelly, firstToffee, up, bigDrop, last, chest, out } };
}

const built = buildSugarRush();

export const SUGAR_RUSH: LevelData | null = built.level;

/** Key places, named so tests can talk about them. */
export const SUGAR = built.places;
