/**
 * Moon Base (LEVELS.md, level 10), laid out one section at a time.
 * Metres, x right, y up. About 1,100 m.
 *
 * Gravity is about a third of the usual, so every crater rim is a launch pad.
 * Take a run at it and you sail over the crater, robots and all; dawdle, and
 * you land in the bottom with them (see `sections/moon.ts`).
 *
 * The road, left to right:
 *
 *   the base, with its glass domes · a first small crater · the wide crater
 *   · a long slope up to the high ground
 *   · the giant crater, 36 m across, off the edge of the high ground
 *   · the rocket, with the hover pads beside it
 *   · twin craters · the meteor plain, where shadows on the ground mean look out · a second base on a hill
 *   · three craters in a row · one more hill, with a wide crater off its end
 *   · the last plain · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { climb, descend, gateRun, meadow } from './sections/hills.ts';
import { crater, longSlope } from './sections/moon.ts';
import type { LevelData, LevelPhysics } from './types.ts';

/** LEVELS.md §4. The lean keeps a car near level through a long jump, so it lands on its wheels. */
const MOON_PHYSICS: LevelPhysics = { gravity: 3.5, airTiltMaxDegrees: 12 };
/** Helicopters stay this close to the ground: any higher and the robots barely touch them (balance tests). */
const CEILING_M = 4;

/** Zipbugs in a row, 1.3 m apart. */
function swarm(b: LevelBuilder, x: number, count = 3): void {
  for (let i = 0; i < count; i++) b.robot('zipbug', x + i * 1.3);
}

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
  const base = meadow(b, { length: 58, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  b.flag('start', 0);
  dome(b, -7, 1);
  dome(b, 9, 1.3);
  swarm(b, base.start + 32);
  b.robot('buzzbolt', base.start + 42);
  const first = dig({ width: 18, depth: 1.2 });
  b.robot('rumbleball', first.floorStart + 1.5);

  // ------------------------------------------------ the wide crater
  const second = meadow(b, { length: 62, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('over-the-first', second.start + 5);
  b.robot('buzzbolt', second.start + 22).robot('boingo', second.start + 28, 0.5);
  swarm(b, second.start + 34);
  b.robot('blockhead', second.start + 44).robot('buzzbolt', second.start + 50);
  const wide = dig({ width: 25, depth: 2.6 });
  b.robot('rumbleball', wide.floorStart + 1.5).robot('buzzbolt', wide.floorEnd);

  // ------------------------------------------------ up to the high ground, past the first meteors
  const foot = meadow(b, { length: 30, humps: 1, humpWidth: 16, humpHeight: 0.5 });
  b.flag('foot-of-the-slope', foot.start + 6);
  dome(b, foot.start + 14, 0.8);
  const up = longSlope(b, { rise: 7, length: 64 });
  b.robot('buzzbolt', up.start + 8).robot('boingo', up.start + 20, 0.5);
  swarm(b, up.start + 30);
  b.meteor(up.start + 14).meteor(up.start + 38);
  b.robot('blockhead', up.start + 44).robot('buzzbolt', up.start + 54);
  const high = meadow(b, { length: 46, humps: 1, humpWidth: 20, humpHeight: 0.4 });
  b.flag('high-ground', high.start + 14);

  // ------------------------------------------------ the giant crater, with the rocket on the far side
  const giant = dig({ width: 36, depth: 8, lip: 2.4, drop: 6 });
  b.robot('blockhead', giant.floorStart + 2).robot('buzzbolt', giant.floorEnd - 1);
  const rocketYard = meadow(b, { length: 66, humps: 1, humpWidth: 20, humpHeight: 0.4 });
  b.flag('over-the-giant', rocketYard.start + 8);
  const chestX = rocketYard.start + 26;
  b.chest({ id: 'beside-the-rocket', x: chestX, y: b.heightAt(chestX), part: 'hover' });
  b.scenery('rocket', chestX + 5, b.heightAt(chestX + 5), 1.4);
  b.robot('buzzbolt', rocketYard.start + 38);
  swarm(b, rocketYard.start + 44);
  b.robot('rumbleball', rocketYard.start + 54).robot('buzzbolt', rocketYard.start + 60);

  // ------------------------------------------------ twin craters
  const twinOne = dig({ width: 20, depth: 1.5 });
  b.robot('boingo', twinOne.floorStart + 2, 0.5);
  meadow(b, { length: 22, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('between-the-twins', twinOne.end + 5);
  const twinTwo = dig({ width: 22, depth: 1.8 });
  b.robot('rumbleball', twinTwo.floorEnd - 1);

  // ------------------------------------------------ the meteor plain
  const plain = meadow(b, { length: 104, humps: 4, humpWidth: 22, humpHeight: 0.8 });
  b.flag('meteor-plain', plain.start + 4);
  b.robot('buzzbolt', plain.start + 22).robot('boingo', plain.start + 32, 0.5);
  swarm(b, plain.start + 40);
  b.robot('blockhead', plain.start + 52).robot('buzzbolt', plain.start + 58);
  b.robot('rumbleball', plain.start + 72).robot('boingo', plain.start + 82, 0.5);
  b.robot('buzzbolt', plain.start + 88);

  for (const at of [14, 34, 50, 66, 80, 96]) b.meteor(plain.start + at);

  // ------------------------------------------------ a second base, on a hill
  const hill = climb(b, { height: 4, top: 26 });
  b.flag('hilltop-base', hill.topStart + 7);
  dome(b, hill.topStart + 5, 1.2);
  dome(b, hill.topStart + 16, 0.8);
  descend(b, { drop: 4 });
  const under = meadow(b, { length: 30, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  swarm(b, under.start + 4, 2);
  b.robot('buzzbolt', under.start + 12).robot('blockhead', under.start + 24);

  // ------------------------------------------------ three craters in a row
  const row1 = dig({ width: 20, depth: 1.4 });
  b.robot('buzzbolt', row1.floorStart + 2);
  meadow(b, { length: 18, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('crater-row', row1.end + 5);
  const row2 = dig({ width: 24, depth: 2.4 });
  b.robot('rumbleball', row2.floorStart + 2).robot('boingo', row2.floorEnd - 1, 0.5);
  meadow(b, { length: 18, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('last-of-the-row', row2.end + 5);
  const row3 = dig({ width: 22, depth: 1.8 });
  b.robot('buzzbolt', row3.floorStart + 2);

  // ------------------------------------------------ one more hill, and a wide crater off the end of it
  const lastSlope = longSlope(b, { rise: 4, length: 44 });
  const ledge = meadow(b, { length: 24, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('last-hill', ledge.start + 5);
  b.robot('buzzbolt', lastSlope.start + 10);
  const lastJump = dig({ width: 28, depth: 6, drop: 4 });
  b.robot('boingo', lastJump.floorStart + 2, 0.5);

  // ------------------------------------------------ the last plain
  const lastPlain = meadow(b, { length: 72, humps: 3, humpWidth: 18, humpHeight: 0.6 });
  b.flag('last-plain', lastPlain.start + 4);
  b.robot('buzzbolt', lastPlain.start + 24).robot('boingo', lastPlain.start + 32, 0.5);
  swarm(b, lastPlain.start + 38);
  b.robot('blockhead', lastPlain.start + 50).robot('buzzbolt', lastPlain.start + 58);
  b.robot('rumbleball', lastPlain.start + 66);

  for (const at of [18, 44, 62]) b.meteor(lastPlain.start + at);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  dome(b, last.start + 6, 1);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  const level: LevelData = { ...b.build(), physics: MOON_PHYSICS, flightCeilingM: CEILING_M };
  return { level, places: { craters, giant, chest: chestX, plain } };
}

const built = buildMoonBase();

export const MOON_BASE: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const MOON = built.places;
