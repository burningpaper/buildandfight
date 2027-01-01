/**
 * Pixel Planet (level 19), laid out one section at a time. Metres, x right,
 * y up. About 1,130 m.
 *
 * You're inside a video game, so the road is made of blocks, and it stops in
 * mid-air. Spring blocks throw you on to the next platform, and up into the
 * power-up boxes. The first spring is in plain road with a box of coins over
 * it; then there's one platform to hop on, then stairs, then platforms that go
 * up and down with robots about, a tower with the prize on top, and last the
 * long way across, just before the gate.
 *
 * Boxes come before the fights as well: a bolt or a star is only any use to
 * whoever hurries in with it, and whoever stops on a spring instead of
 * driving over it may find another straight overhead. One hangs over a ramp,
 * for whoever is quick.
 *
 * Half the robots fly. As everywhere, fights hold the road: seven energy
 * fences, none of them over a drop, each with a flag before it and one soon
 * after.
 *
 * The road, left to right:
 *
 *   a spring and a small fight · one platform · a bolt, and a fight
 *   · the block stairs · a fight on top, and down
 *   · the ramp with a box over it, and a fight on a hill
 *   · up and down over the drop · a fight · up the tower to the chest, and the
 *   big drop down · a fight · the long way across · the last fight
 *   · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { ramp } from '../features.ts';
import { climb, descend, gateRun, meadow } from '../sections/hills.ts';
import { box, hops, noPixels, springInTheRoad } from '../sections/pixels.ts';
import type { LevelData } from '../types.ts';

const WIDE = 10;
const GAP = 4;
/** No platform is more than this much higher than the last: a helicopter skimming along clears its edge by itself. */
const UP = 1.5;
/** The ramp with a box past its lip, and how far past and over it: only whoever comes fast gets there. */
const JUMP = { degrees: 18, rise: 1.6, landing: 10, boxPast: 5, boxUp: 3.4 } as const;

function buildPixelPlanet() {
  const b = new LevelBuilder('pixel-planet', -12, 0, 'grass');
  const pixels = noPixels();
  const level = (length: number) => meadow(b, { length, humps: 0, humpWidth: 1, humpHeight: 0 });
  const across = (options: Parameters<typeof hops>[2]) => hops(b, pixels, options);
  const spring = (id: string, boxes: Parameters<typeof springInTheRoad>[3] = {}) => springInTheRoad(b, pixels, id, boxes);

  // ------------------------------------------------ a first spring, a small fight, and one platform
  level(32);
  b.flag('start', 0);
  const firstSpring = spring('first', { ahead: 'coins' });
  const doorstep = level(74);
  b.swarm(doorstep.start + 24);
  b.robot('buzzbolt', doorstep.start + 31).robot('buzzbolt', doorstep.start + 37);
  b.fight('doorstep-fence', doorstep.start + 18, doorstep.start + 46);
  b.flag('first-hop', doorstep.start + 54);
  const firstHop = across({ id: 'first', hops: [{ gap: GAP, width: 12, step: 0, ahead: 'coins' }], last: { gap: GAP, step: 0, ahead: 'heart' } });

  // ------------------------------------------------ a bolt to go and use, and the block stairs
  level(20);
  b.flag('over-the-first-hop', firstHop.farBank + 8);
  b.ammoBox('past-the-first-hop', firstHop.farBank + 14);
  spring('bolt', { ahead: 'bolt', above: 'coins' });
  const second = level(86);
  b.swarm(second.start + 14, 2);
  b.robot('saucerer', second.start + 23).robot('buzzbolt', second.start + 33);
  b.robot('boingo', second.start + 36, 0.5).robot('boingo', second.start + 40, 0.5);
  b.fight('bolt-fence', second.start + 8, second.start + 47);
  b.flag('block-stairs', second.start + 53);
  b.cacheOnLedge('over-the-stairs-foot', second.start + 73);
  across({
    id: 'stairs',
    hops: [{ gap: GAP, width: WIDE, step: UP }, { gap: GAP, width: WIDE, step: UP, ahead: 'heart' }, { gap: GAP, width: WIDE, step: UP }],
    last: { gap: GAP, step: UP, ahead: 'coins' },
  });

  // ------------------------------------------------ a fight on top with a star to fetch in the middle of it, and down
  const top = level(38);
  b.flag('top-of-the-stairs', top.start + 8);
  spring('star', { above: 'star' });
  const beyond = level(32);
  b.robot('rumbleball', top.start + 27).robot('buzzbolt', top.start + 31);
  b.robot('zipbug', beyond.start + 5);
  b.robot('buzzbolt', beyond.start + 8).robot('saucerer', beyond.start + 12).robot('moltworm', beyond.start + 15).robot('boingo', beyond.start + 18, 0.5);
  b.fight('stairs-fence', top.start + 20, beyond.start + 24);
  b.ammoBox('top-of-the-blocks', beyond.start + 29);
  descend(b, { drop: 5, flat: 4 });

  // ------------------------------------------------ the ramp with a box over it, and a fight on a hill
  const runUp = level(34);
  b.flag('quick-box', runUp.start + 8);
  const jump = ramp(b.x, b.y, JUMP.degrees, JUMP.rise);
  box(pixels, 'bolt', jump.lip[0] + JUMP.boxPast, jump.lip[1] + JUMP.boxUp);
  b.road([...jump.points, [jump.lip[0] + JUMP.landing, b.y]]);
  b.flag('foot-of-the-hill', b.x - 2);
  const hilltop = climb(b, { height: 4, top: 56, flat: 8 });
  b.robot('saucerer', hilltop.topStart + 12).robot('boingo', hilltop.topStart + 16, 0.5).robot('boingo', hilltop.topStart + 19, 0.5);
  b.robot('buzzbolt', hilltop.topStart + 21).robot('buzzbolt', hilltop.topStart + 25).robot('moltworm', hilltop.topStart + 29).robot('saucerer', hilltop.topStart + 34);
  b.fight('hill-fence', hilltop.topStart + 4, hilltop.topStart + 44, hilltop.top);
  b.ammoBox('end-of-the-block-hill', hilltop.topStart + 49.5);

  // ------------------------------------------------ up and down over the drop
  descend(b, { drop: 4, flat: 6 });
  const shore = level(26);
  b.flag('up-and-down', shore.start + 4);
  const upAndDown = across({
    id: 'wavy',
    hops: [
      { gap: GAP, width: WIDE, step: UP, ahead: 'star' },
      { gap: GAP + 2, width: WIDE + 2, step: -2 },
      { gap: GAP, width: WIDE, step: UP, above: 'coins' },
      { gap: GAP + 3, width: WIDE, step: -2, ahead: 'heart' },
    ],
    last: { gap: GAP, step: 0.7 },
  });
  b.robotAt({ id: 'buzzbolt-over-the-drop', kind: 'buzzbolt', x: upAndDown.platforms[1]!.from + 7, y: upAndDown.platforms[1]!.y });

  // ------------------------------------------------ a fight at the foot of the tower
  const fifth = level(80);
  b.flag('foot-of-the-tower', fifth.start + 9);
  b.robot('saucerer', fifth.start + 27).robot('rumbleball', fifth.start + 32);
  b.robot('zipbug', fifth.start + 37);
  b.robot('buzzbolt', fifth.start + 39).robot('buzzbolt', fifth.start + 42).robot('boingo', fifth.start + 42, 0.5).robot('buzzbolt', fifth.start + 47);
  b.fight('tower-fence', fifth.start + 14, fifth.start + 54);
  b.ammoBox('foot-of-the-block-tower', fifth.start + 59);
  b.flag('tower', fifth.start + 64);

  // ------------------------------------------------ up the tower to the chest, and the big drop down
  const up = across({
    id: 'tower',
    hops: [
      { gap: GAP, width: WIDE, step: UP, ahead: 'coins' },
      { gap: GAP, width: WIDE, step: UP },
      { gap: GAP, width: WIDE, step: UP, ahead: 'heart' },
      { gap: GAP, width: WIDE, step: UP },
    ],
    last: { gap: GAP, step: UP },
  });
  const roof = level(30);
  b.flag('on-the-tower', roof.start + 7);
  b.ammoBox('top-of-the-block-tower', roof.start + 12.5);
  const chest = { x: roof.start + 18, y: b.y };
  b.chest({ id: 'rewind-chest', ...chest, part: 'rewind' });
  const bigDrop = across({
    id: 'drop',
    hops: [{ gap: GAP + 4, width: WIDE + 2, step: -4, ahead: 'coins' }],
    last: { gap: GAP + 4, step: -4, ahead: 'bolt' },
  });

  // ------------------------------------------------ a fight straight off the drop, and the long way across
  const sixth = level(94);
  b.flag('down-from-the-tower', sixth.start + 8);
  b.robot('buzzbolt', sixth.start + 24);
  b.robot('zipbug', sixth.start + 29);
  b.robot('saucerer', sixth.start + 33).robot('buzzbolt', sixth.start + 38).robot('boingo', sixth.start + 40, 0.5).robot('moltworm', sixth.start + 43).robot('saucerer', sixth.start + 47);
  b.fight('long-way-fence', sixth.start + 12, sixth.start + 54);
  b.flag('the-long-way', sixth.start + 64);
  b.cacheOnLedge('by-the-long-way', sixth.start + 82);
  const longWay = across({
    id: 'long',
    hops: [
      { gap: GAP, width: WIDE, step: UP, ahead: 'coins' },
      { gap: GAP, width: WIDE, step: UP, ahead: 'star' },
      { gap: GAP + 3, width: WIDE + 4, step: -2.8 },
      { gap: GAP, width: WIDE, step: UP, ahead: 'heart', above: 'bolt' },
      { gap: GAP + 2, width: WIDE, step: UP },
      { gap: GAP + 4, width: WIDE + 2, step: -4, ahead: 'coins' },
    ],
    last: { gap: GAP + 1, step: 0.6, ahead: 'star' },
  });
  for (const [i, name] of [[2, 'buzzbolt-on-the-long-way'], [5, 'buzzbolt-at-the-end']] as const) {
    const under = longWay.platforms[i]!;
    b.robotAt({ id: name, kind: 'buzzbolt', x: under.from + 8, y: under.y });
  }

  // ------------------------------------------------ the last fight, and the gate
  const seventh = level(70);
  b.flag('over-the-long-way', seventh.start + 5);
  b.ammoBox('end-of-the-long-way', seventh.start + 11.3);
  b.robot('saucerer', seventh.start + 27).robot('rumbleball', seventh.start + 32);
  b.robot('buzzbolt', seventh.start + 39).robot('boingo', seventh.start + 42, 0.5).robot('buzzbolt', seventh.start + 45).robot('buzzbolt', seventh.start + 48).robot('buzzbolt', seventh.start + 51);
  b.fight('last-fence', seventh.start + 12, seventh.start + 60);
  const end = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.cacheOnLedge('last-block-shelf', end.start + 20.7);
  b.robot('snapjaw', end.start + 48.5, 0, 'snapjaw-gate');

  return { level: { ...b.build(), pixels }, places: { firstSpring, firstHop, jump, upAndDown, up, bigDrop, longWay, chest } };
}

const built = buildPixelPlanet();

export const PIXEL_PLANET: LevelData | null = built.level;

/** Key places, named so tests can talk about them. */
export const PIXEL_PLACES = built.places;
