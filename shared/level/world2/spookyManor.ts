/**
 * Spooky Manor (level 13), laid out one section at a time.
 * Metres, x right, y up. About 1,200 m.
 *
 * It's dark. You see what your headlights, the pumpkins and the moon light
 * up, and everything that can hurt you carries a light of its own: robots'
 * eyes shine, chandeliers burn, and a creaky floor lets the light of the
 * cellar up through its cracks.
 *
 * The road goes through the graveyard, in at the front door, up to the attic,
 * down a long slide to the cellar, which is darkest of all, and out through a
 * boggy garden. Seven energy fences hold it, none of them near a creaky floor
 * or under a chandelier.
 *
 *   the graveyard, and a small fight · the crypt: slow boards, and the first
 *   purple chest under them · a fight on the graveyard hill · the front door
 *   and a chandelier · a fight in the great hall · a creaky floor
 *   · up the stairs: a fight in the gallery, and two chandeliers · up to the
 *   attic: a creaky floor with a hole in it · a jump on to more creaky boards
 *   · a fight · the prize · the slide · a fight in the cellar · the garden,
 *   planks over a bog, and a fight · the long bog, with the quickest planks
 *   · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { ramp } from '../features.ts';
import { climb, descend, gateRun, hill, meadow } from '../sections/hills.ts';
import { chandelier, creakyFloor, type LevelCreakyFloor, type LevelDark, type LevelLamp, type LevelManor, type LevelRoom } from '../sections/manor.ts';
import type { LevelData, LevelWreckingBall } from '../types.ts';

/** How much of the light is gone, out under the moon and in each part of the house. */
const DARK = { graveyard: 0.5, house: 0.62, attic: 0.66, cellar: 0.74, garden: 0.54 } as const;
/** How high the ceilings are. A chandelier's rope has to fit under them. */
const CEILING_M = 9.2;

function buildSpookyManor() {
  const b = new LevelBuilder('spooky-manor', -12, 0, 'grass');
  const floors: LevelCreakyFloor[] = [];
  const balls: LevelWreckingBall[] = [];
  const lamps: LevelLamp[] = [];
  const rooms: LevelRoom[] = [];
  const graves: LevelManor['graves'] = [];
  const dark: LevelDark[] = [{ from: -12, share: DARK.graveyard }];
  const creaky = (options: Parameters<typeof creakyFloor>[1]) => {
    const floor = creakyFloor(b, options);
    floors.push(floor);
    return floor;
  };
  const swing = (x: number, start = 0) => balls.push(chandelier(`chandelier-${balls.length + 1}`, [x, b.heightAt(x)], start));
  const light = (kind: LevelLamp['kind'], ...xs: number[]) => {
    for (const x of xs) lamps.push({ id: `lamp-${lamps.length + 1}`, kind, x, y: b.heightAt(x) });
  };
  const grave = (...xs: number[]) => {
    for (const x of xs) graves.push({ x, y: b.heightAt(x), scale: 0.85 + (graves.length % 3) * 0.15 });
  };
  const room = (kind: LevelRoom['kind'], from: number) => rooms.push({ id: `room-${rooms.length + 1}`, kind, from, to: b.x, floor: Math.min(b.heightAt(from), b.y), ceiling: Math.max(b.heightAt(from), b.y) + CEILING_M });

  // ------------------------------------------------ the graveyard, and the crypt under it
  const yard = meadow(b, { length: 92, humps: 2, humpWidth: 16, humpHeight: 0.7 });
  b.flag('start', 0);
  b.robot('buzzbolt', yard.start + 36);
  b.swarm(yard.start + 39, 2);
  b.robot('stormpuff', yard.start + 44).robot('buzzbolt', yard.start + 48);
  b.fight('graveyard-fence', yard.start + 20, yard.start + 54);
  b.ammoBox('graveyard-path', yard.start + 58.6);
  b.flag('crypt', yard.start + 64);
  // Slow boards, and a purple chest shining up through them: the one to fall for.
  const crypt = creaky({ id: 'crypt', row: ['board', 'board', 'board', 'board'], holds: 1.9, flat: 13 });
  b.cache({ id: 'crypt-box', x: crypt.from + 4, y: crypt.bottom });
  light('pumpkin', yard.start + 17, yard.start + 51, crypt.from - 3, crypt.to + 3);
  light('lantern', yard.start + 29, yard.start + 72, yard.start + 82);
  grave(yard.start + 7, yard.start + 21, yard.start + 25, yard.start + 47, yard.start + 60, yard.start + 69, yard.start + 77, yard.start + 86);

  // ------------------------------------------------ the graveyard hill
  const mound = hill(b, { height: 6, top: 44, flat: 14 });
  b.flag('graveyard-hill', mound.start + 7);
  b.robot('stormpuff', mound.topStart + 12);
  b.swarm(mound.topStart + 16);
  b.robot('buzzbolt', mound.topStart + 22).robot('rumbleball', mound.topStart + 28).robot('buzzbolt', mound.topStart + 32);
  b.fight('hill-fence', mound.topStart, mound.topStart + 40, mound.top);
  light('pumpkin', mound.start + 3, mound.topStart + 3, mound.topStart + 38, mound.foot + 2);
  light('lantern', mound.topStart + 14, mound.topStart + 26);
  grave(mound.topStart + 6, mound.topStart + 9, mound.topStart + 20, mound.topStart + 31, mound.topStart + 35, mound.foot + 6);

  // ------------------------------------------------ in at the front door: the great hall
  b.edgeStyle = 'rock';
  const hallStart = b.x;
  dark.push({ from: hallStart, share: DARK.house });
  const door = meadow(b, { length: 118, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('front-door', door.start + 4);
  b.ammoBox('below-the-graveyard-hill', door.start - 8);
  swing(door.start + 21);
  b.flag('great-hall', door.start + 36);
  b.robot('buzzbolt', door.start + 53);
  b.swarm(door.start + 57);
  b.robot('stormpuff', door.start + 62).robot('blockhead', door.start + 69);
  b.fight('hall-fence', door.start + 37, door.start + 78);
  b.ammoBox('past-the-great-hall', door.start + 83);
  b.flag('creaky-floor', door.start + 88);
  light('candles', door.start + 9, door.start + 30, door.start + 43, door.start + 56, door.start + 70, door.start + 84, door.start + 98, door.start + 112);
  const hallFloor = creaky({ id: 'hall', row: ['board', 'board', 'board', 'board'], holds: 1.5 });
  light('candles', hallFloor.to + 3);

  // ------------------------------------------------ up the stairs: the gallery
  const stairs = climb(b, { height: 6, top: 106, flat: 8 });
  b.flag('gallery', stairs.topStart + 5);
  b.robot('stormpuff', stairs.topStart + 22);
  b.swarm(stairs.topStart + 25, 2);
  b.robot('buzzbolt', stairs.topStart + 31).robot('boingo', stairs.topStart + 35).robot('buzzbolt', stairs.topStart + 39).robot('stormpuff', stairs.topStart + 43);
  b.fight('gallery-fence', stairs.topStart + 6, stairs.topStart + 50, stairs.top);
  b.ammoBox('end-of-the-gallery', stairs.topStart + 54.5);
  b.flag('two-chandeliers', stairs.topStart + 60);
  swing(stairs.topStart + 76, 1.2);
  swing(stairs.topStart + 93, 3.9);
  light('candles', stairs.start + 5, stairs.topStart + 2, stairs.topStart + 15, stairs.topStart + 29, stairs.topStart + 43, stairs.topStart + 55, stairs.topStart + 67, stairs.topStart + 84, stairs.topStart + 102);
  room('hall', hallStart);

  // ------------------------------------------------ the attic: a hole in the floor, a jump, and the prize
  const atticStart = b.x;
  const ladder = climb(b, { height: 6, top: 30, flat: 6 });
  dark.push({ from: ladder.topStart, share: DARK.attic });
  b.flag('attic', ladder.topStart + 4);
  light('lantern', ladder.topStart + 1, ladder.topStart + 14, ladder.topStart + 26);
  const first = creaky({ id: 'attic', row: ['board', 'board', 'hole', 'board', 'board'], holds: 1.4, depth: 4 });
  const landing = meadow(b, { length: 30, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('rafters', landing.start + 9);
  light('candles', first.to + 3, landing.start + 7);
  light('lantern', landing.start + 20);
  const jump = ramp(b.x, b.y, 14, 1.1);
  b.road(jump.points);
  // Down from the lip to the boards: that much of the pit is the jump.
  b.roadOnly([[b.x, b.y - 1.1]]);
  const second = creaky({ id: 'rafters', row: ['hole', 'board', 'board', 'board'], holds: 1.6, depth: 4 });
  const loft = meadow(b, { length: 80, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('loft', loft.start + 6);
  b.robot('buzzbolt', loft.start + 22);
  b.swarm(loft.start + 25);
  b.robot('stormpuff', loft.start + 31).robot('rumbleball', loft.start + 37).robot('buzzbolt', loft.start + 40);
  b.fight('attic-fence', loft.start + 7, loft.start + 50);
  b.ammoBox('end-of-the-attic', loft.start + 54.5);
  light('lantern', second.to + 3, loft.start + 14, loft.start + 28, loft.start + 42, loft.start + 57);
  light('candles', loft.start + 65, loft.start + 73);
  room('attic', atticStart);

  // ------------------------------------------------ the slide, and the cellar
  const slideStart = b.x;
  b.flag('treasure', loft.start + 59);
  b.chest({ id: 'ghost-chest', x: loft.start + 69, y: b.y, part: 'ghost' });
  const upper = descend(b, { drop: 8, flat: 10 });
  const lower = descend(b, { drop: 8, flat: 6 });
  light('candles', upper.start + 14, upper.foot + 5, lower.start + 16, lower.foot + 3);
  dark.push({ from: lower.start, share: DARK.cellar });
  const cellar = meadow(b, { length: 72, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('cellar', cellar.start + 4);
  b.swarm(cellar.start + 21);
  b.robot('stormpuff', cellar.start + 27).robot('buzzbolt', cellar.start + 32).robot('blockhead', cellar.start + 44);
  b.fight('cellar-fence', cellar.start + 5, cellar.start + 53);
  b.flag('wine-cellar', cellar.start + 62);
  b.cacheOnLedge('wine-rack', cellar.start + 70.5);
  light('candles', cellar.start + 12, cellar.start + 26, cellar.start + 40, cellar.start + 58);
  const up = climb(b, { height: 5, top: 8, flat: 8 });
  b.ammoBox('past-the-wine-rack', up.start + 4);
  light('candles', up.start + 6, up.topStart + 2);
  room('cellar', slideStart);

  // ------------------------------------------------ the garden: planks over a bog
  b.edgeStyle = 'grass';
  dark.push({ from: b.x, share: DARK.garden });
  const garden = meadow(b, { length: 30, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('garden', garden.start + 4);
  light('pumpkin', garden.start + 2, garden.start + 27);
  light('lantern', garden.start + 15);
  const pond = creaky({ id: 'pond', row: ['board', 'board', 'board'], holds: 1.3, depth: 4, flat: 6, bogDown: 1.5 });
  const lawn = meadow(b, { length: 96, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('over-the-pond', lawn.start + 5);
  b.robot('stormpuff', lawn.start + 24).robot('buzzbolt', lawn.start + 27);
  b.swarm(lawn.start + 30, 2);
  b.robot('boingo', lawn.start + 36).robot('buzzbolt', lawn.start + 41);
  b.fight('garden-fence', lawn.start + 6, lawn.start + 55);
  b.flag('long-bog', lawn.start + 65);
  b.cacheOnLedge('potting-shed', lawn.start + 83.5);
  light('pumpkin', pond.to + 2, lawn.start + 20, lawn.start + 52, lawn.start + 93);
  light('lantern', lawn.start + 34, lawn.start + 70, lawn.start + 84);
  grave(lawn.start + 12, lawn.start + 16, lawn.start + 39, lawn.start + 48, lawn.start + 60);

  // ------------------------------------------------ the long bog, with the quickest planks
  const bog = (id: string, row: Parameters<typeof creakyFloor>[1]['row'], holds: number) => creaky({ id, row, holds, depth: 4, flat: 9, bogDown: 1.5 });
  const bogOne = bog('bog-one', ['board', 'board', 'board', 'board'], 1.1);
  light('pumpkin', bogOne.to + 3);
  // No hole in this one: a small front wheel can catch on the far side of a hole, and here that would be a swim every time.
  const bogTwo = bog('bog-two', ['board', 'board', 'board', 'board'], 1);
  light('pumpkin', bogTwo.to + 3);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');
  light('pumpkin', last.start + 20, last.start + 38, last.start + 52);
  light('lantern', last.start + 29);
  grave(last.start + 5, last.start + 24, last.start + 34);

  const level: LevelData = { ...b.build(), wreckingBalls: balls, manor: { floors, lamps, rooms, dark, graves } };
  return { level, places: { crypt, hallFloor, attic: first, rafters: second, pond, bogOne, bogTwo, hallStart, cellar, garden } };
}

const built = buildSpookyManor();

export const SPOOKY_MANOR: LevelData | null = built.level;

/** Key places, named so tests can talk about them. */
export const MANOR = built.places;
