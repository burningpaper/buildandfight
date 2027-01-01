/**
 * Moon Base (LEVELS.md, level 10), laid out one section at a time.
 * Metres, x right, y up. About 1,200 m.
 *
 * Gravity is about a third of the usual, so every crater rim is a launch pad.
 * Take a run at it and you sail over the crater, robots and all; dawdle, and
 * you land in the bottom with them (see `sections/moon.ts`).
 *
 * Seven energy fences hold the road, each until its pack is beaten. They all
 * stand on the plains between craters, never in one, and far enough before
 * the next rim that a car starting from a stop at the fence still makes the
 * jump. The robots left loose are mostly in the craters, as ever: land short
 * and you meet them.
 *
 * The road, left to right:
 *
 *   the base, with its glass domes, and the first fight · a first small crater
 *   · the second fight · the wide crater · a long slope up to the high ground
 *   · a fight up there, before the giant crater, 36 m across, off the edge of it
 *   · the rocket, with the hover pads beside it, and a fight just past them
 *   · twin craters · the meteor plain, where shadows on the ground mean look out, and a fight on it
 *   · a second base on a hill, and a fight at the foot of it
 *   · three craters in a row · one more hill, with a wide crater off its end
 *   · the last plain and the last fight · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { climb, descend, gateRun, meadow } from './sections/hills.ts';
import { crater, longSlope } from './sections/moon.ts';
import type { LevelData, LevelPhysics } from './types.ts';

/** LEVELS.md §4. The lean keeps a car near level through a long jump, so it lands on its wheels. */
const MOON_PHYSICS: LevelPhysics = { gravity: 3.5, airTiltMaxDegrees: 12 };
/** Helicopters stay this close to the ground: any higher and the robots barely touch them (balance tests). */
const CEILING_M = 4;

function dome(b: LevelBuilder, x: number, scale = 1): void {
  b.scenery('dome', x, b.heightAt(x), scale);
}

function buildMoonBase() {
  // 'grass' is the level's usual edge; the moon's theme draws it as pale dust.
  const b = new LevelBuilder('moon-base', -12, 0, 'grass');
  b.baseSurface = 'moondust';
  const craters: ReturnType<typeof crater>[] = [];
  const dig = (options: Parameters<typeof crater>[1]) => {
    const made = crater(b, options);
    craters.push(made);
    return made;
  };

  // ------------------------------------------------ the base, and a first small crater to learn on
  const base = meadow(b, { length: 66, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  b.flag('start', 0);
  dome(b, -7, 1);
  dome(b, 9, 1.3);
  b.swarm(base.start + 36);
  b.robot('saucerer', base.start + 43);
  b.fight('base-fence', base.start + 13, base.start + 52);
  const first = dig({ width: 18, depth: 1.2 });
  b.swarm(first.floorStart + 1, 2);

  // ------------------------------------------------ the wide crater
  const second = meadow(b, { length: 76, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('over-the-first', second.start + 5);
  b.robot('buzzbolt', second.start + 26).robot('boingo', second.start + 31, 0.5);
  b.swarm(second.start + 35);
  b.robot('buzzbolt', second.start + 43);
  b.fight('crater-fence', second.start + 6, second.start + 55);
  b.ammoBox('past-the-first-crater', second.start + 60.5);
  const wide = dig({ width: 25, depth: 2.6 });
  b.swarm(wide.floorStart + 1);

  // ------------------------------------------------ up to the high ground, past the first meteors
  const foot = meadow(b, { length: 30, humps: 1, humpWidth: 16, humpHeight: 0.5 });
  b.flag('foot-of-the-slope', foot.start + 6);
  b.cacheOnLedge('foot-of-the-slope', foot.start + 27.4);
  dome(b, foot.start + 14, 0.8);
  const up = longSlope(b, { rise: 7, length: 64 });
  b.swarm(up.start + 30);
  b.meteor(up.start + 14).meteor(up.start + 38);
  const high = meadow(b, { length: 76, humps: 1, humpWidth: 20, humpHeight: 0.4 });
  b.flag('high-ground', high.start + 6);
  b.ammoBox('top-of-the-long-slope', high.start - 5);
  b.robot('buzzbolt', high.start + 27).robot('boingo', high.start + 32, 0.5).robot('buzzbolt', high.start + 36).robot('saucerer', high.start + 42);
  b.fight('high-ground-fence', high.start + 7, high.start + 55);

  // ------------------------------------------------ the giant crater, with the rocket on the far side
  const giant = dig({ width: 36, depth: 8, lip: 2.4, drop: 6 });
  b.robot('blockhead', giant.floorStart + 2).robot('buzzbolt', giant.floorEnd - 1);
  const rocketYard = meadow(b, { length: 74, humps: 1, humpWidth: 20, humpHeight: 0.4 });
  b.flag('over-the-giant', rocketYard.start + 8);
  const chestX = rocketYard.start + 26;
  b.chest({ id: 'beside-the-rocket', x: chestX, y: b.heightAt(chestX), part: 'hover' });
  b.scenery('rocket', chestX + 5, b.heightAt(chestX + 5), 1.4);
  b.robot('buzzbolt', rocketYard.start + 34);
  b.swarm(rocketYard.start + 38);
  b.robot('rumbleball', rocketYard.start + 44).robot('saucerer', rocketYard.start + 47);
  b.fight('rocket-fence', rocketYard.start + 9, rocketYard.start + 56);
  b.ammoBox('past-the-rocket', rocketYard.start + 61.5);

  // ------------------------------------------------ twin craters
  const twinOne = dig({ width: 20, depth: 1.5 });
  b.robot('buzzbolt', twinOne.floorStart + 2);
  meadow(b, { length: 22, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('between-the-twins', twinOne.end + 5);
  const twinTwo = dig({ width: 22, depth: 1.8 });
  b.swarm(twinTwo.floorEnd - 2, 2);

  // ------------------------------------------------ the meteor plain
  const plain = meadow(b, { length: 104, humps: 4, humpWidth: 22, humpHeight: 0.8 });
  b.flag('meteor-plain', plain.start + 4);
  b.robot('buzzbolt', plain.start + 26).robot('boingo', plain.start + 31, 0.5);
  b.swarm(plain.start + 34);
  b.robot('saucerer', plain.start + 39).robot('rumbleball', plain.start + 43);
  b.fight('meteor-fence', plain.start + 5, plain.start + 54);
  b.flag('across-the-plain', plain.start + 60);
  b.robot('saucerer', plain.start + 84);

  // Only two fall where the fight is: enough to keep you moving. The rest are for the open plain.
  for (const at of [14, 36, 70, 78, 88, 98]) b.meteor(plain.start + at);

  // ------------------------------------------------ a second base, on a hill
  const hill = climb(b, { height: 4, top: 26 });
  b.flag('hilltop-base', hill.topStart + 7);
  b.cacheOnLedge('over-the-domes', hill.topStart + 15.5);
  dome(b, hill.topStart + 5, 1.2);
  dome(b, hill.topStart + 16, 0.8);
  b.ammoBox('behind-the-domes', hill.topStart + 24);
  descend(b, { drop: 4 });
  const under = meadow(b, { length: 62, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  b.flag('under-the-base', under.start + 4);
  b.swarm(under.start + 24, 2);
  b.robot('buzzbolt', under.start + 28).robot('saucerer', under.start + 33).robot('boingo', under.start + 36, 0.5);
  b.robot('buzzbolt', under.start + 40);
  b.fight('hilltop-fence', under.start + 5, under.start + 50);

  // ------------------------------------------------ three craters in a row
  const row1 = dig({ width: 20, depth: 1.4 });
  b.robot('buzzbolt', row1.floorStart + 2);
  b.swarm(row1.floorStart + 3, 2);
  meadow(b, { length: 18, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('crater-row', row1.end + 5);
  const row2 = dig({ width: 24, depth: 2.4 });
  b.robot('rumbleball', row2.floorStart + 2);
  meadow(b, { length: 18, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('last-of-the-row', row2.end + 5);
  const row3 = dig({ width: 22, depth: 1.8 });
  b.robot('buzzbolt', row3.floorStart + 2);

  // ------------------------------------------------ one more hill, and a wide crater off the end of it
  longSlope(b, { rise: 4, length: 44 });
  const ledge = meadow(b, { length: 24, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('last-hill', ledge.start + 5);
  b.ammoBox('top-of-the-last-slope', ledge.start - 6);
  dig({ width: 28, depth: 6, drop: 4 });

  // ------------------------------------------------ the last plain
  const lastPlain = meadow(b, { length: 78, humps: 3, humpWidth: 18, humpHeight: 0.6 });
  b.flag('last-plain', lastPlain.start + 4);
  // The Blockhead stands in front, where you can get at it: from the back it would shell you all through the fight.
  b.robot('blockhead', lastPlain.start + 27);
  b.swarm(lastPlain.start + 38);
  b.robot('saucerer', lastPlain.start + 44);
  b.fight('last-fence', lastPlain.start + 5, lastPlain.start + 54);
  b.ammoBox('past-the-last-plain', lastPlain.start + 59.5);

  for (const at of [16, 40, 68]) b.meteor(lastPlain.start + at);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.cacheOnLedge('last-landing', last.start + 18.5);
  dome(b, last.start + 6, 1);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  const level: LevelData = { ...b.build(), physics: MOON_PHYSICS, flightCeilingM: CEILING_M };
  return { level, places: { craters, giant, chest: chestX, plain } };
}

const built = buildMoonBase();

export const MOON_BASE: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const MOON = built.places;
