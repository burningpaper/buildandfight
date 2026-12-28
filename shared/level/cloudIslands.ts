/**
 * Cloud Islands (level 9), laid out one section at a time. Metres, x right,
 * y up. About 1,100 m.
 *
 * Ten grassy islands float over a sea of cloud. Between them blow gusts of
 * wind, and every gap has one: drive in and it carries you to the next
 * island. Further on some gusts puff, so you have to wait for one. Miss, and
 * you drop into the clouds and start again from the last flag.
 *
 * It's the first level made for both bodies. A car rides the wind; a
 * helicopter can go where it likes, up to twice as high as on the ground
 * levels, which is where the chests are. The prize, the turbo rotor, floats
 * at the top of the biggest gust, so a car sails through it too.
 */
import { LevelBuilder } from './builder.ts';
import { crossing } from './sections/clouds.ts';
import { climb, descend, gateRun, hill, meadow } from './sections/hills.ts';
import type { LevelData } from './types.ts';

/** Helicopters may fly this high above an island. */
const CEILING_M = 8;
/** Sky chests float this high over the grass: out of a car's reach, easy for a helicopter. */
const SKY_CHEST_M = 6.5;
/** Tall enough that a helicopter can't leave by either end. */
const END_WALL_M = 40;

/** Zipbugs in a row, 1.3 m apart. */
function swarm(b: LevelBuilder, x: number, count = 3): void {
  for (let i = 0; i < count; i++) b.robot('zipbug', x + i * 1.3);
}

function windmill(b: LevelBuilder, x: number, scale = 1): void {
  b.scenery('windmill', x, b.heightAt(x), scale);
}

function tree(b: LevelBuilder, x: number, scale: number): void {
  b.tree(x, b.heightAt(x), scale);
}

function buildCloudIslands() {
  const b = new LevelBuilder('cloud-islands', -12, 0, 'grass', END_WALL_M);
  const crossings: ReturnType<typeof crossing>[] = [];
  const cross = (options: Parameters<typeof crossing>[1]) => {
    const made = crossing(b, options);
    crossings.push(made);
    return made;
  };

  // ------------------------------------------------ 1: the first island, and a chest any car can reach
  const first = meadow(b, { length: 62, humps: 2, humpWidth: 14, humpHeight: 0.6 });
  b.flag('start', 0);
  tree(b, -7, 0.9);
  windmill(b, 12);
  b.chest({ id: 'first-island', x: 18, y: b.heightAt(18), part: 'drill' });
  swarm(b, first.start + 46);
  b.robot('buzzbolt', first.start + 54);
  cross({ id: 'first-breeze', width: 14 });

  // ------------------------------------------------ 2: rolling grass
  const second = meadow(b, { length: 70, humps: 3, humpWidth: 16, humpHeight: 0.8 });
  b.flag('second-island', second.start + 4);
  windmill(b, second.start + 8, 1.2);
  b.robot('buzzbolt', second.start + 22).robot('boingo', second.start + 32, 0.5);
  swarm(b, second.start + 38);
  b.robot('blockhead', second.start + 48).robot('buzzbolt', second.start + 54);
  tree(b, second.start + 58, 1);
  cross({ id: 'up-the-breeze', width: 16, rise: 2 });

  // ------------------------------------------------ 3: a hill, with a chest floating over it
  const third = hill(b, { height: 4, top: 16, flat: 16 });
  b.flag('third-island', third.start + 12);
  b.robot('buzzbolt', third.topStart + 3).robot('blockhead', third.topEnd - 3);
  b.chest({ id: 'over-the-hill', x: third.topStart + 8, y: third.top + SKY_CHEST_M, part: 'spring', sky: true });
  const underHill = meadow(b, { length: 34, humps: 1, humpWidth: 18, humpHeight: 0.6 });
  swarm(b, underHill.start + 8);
  b.robot('boingo', underHill.start + 14, 0.5);
  b.robot('buzzbolt', underHill.start + 18).robot('rumbleball', underHill.start + 26);
  windmill(b, underHill.end - 4, 0.9);
  cross({ id: 'long-breeze', width: 20, rise: -2, arc: 3 });

  // ------------------------------------------------ 4: a small island, and the first gust that puffs
  b.flag('puffing-wind', b.x - 2);
  const small = meadow(b, { length: 26, humps: 1, humpWidth: 16, humpHeight: 0.5 });
  tree(b, small.start + 6, 0.8);
  b.robot('buzzbolt', small.start + 18);
  cross({ id: 'first-puff', width: 16, puffs: { blow: 3.5, rest: 2 } });

  // ------------------------------------------------ 5: the long meadow
  const long = meadow(b, { length: 84, humps: 4, humpWidth: 18, humpHeight: 0.8 });
  b.flag('long-meadow', long.start + 2);
  windmill(b, long.start + 6, 1.3);
  b.robot('boingo', long.start + 16, 0.5);
  swarm(b, long.start + 22, 2);
  b.robot('buzzbolt', long.start + 30).robot('blockhead', long.start + 38);
  b.robot('buzzbolt', long.start + 48).robot('rumbleball', long.start + 60);
  b.robot('boingo', long.start + 68, 0.5);
  tree(b, long.start + 74, 1.1);
  windmill(b, long.end - 2, 0.9);

  // ------------------------------------------------ the big gust, with the turbo rotor at the top
  const big = cross({ id: 'big-gust', width: 30, rise: 1, arc: 7 });
  b.chest({ id: 'top-of-the-gust', x: big.top.x, y: big.top.y - 0.65, part: 'turbo', sky: true });

  // ------------------------------------------------ 6: up to the high island
  b.flag('after-the-big-gust', b.x - 2);
  const rise = climb(b, { height: 4, top: 18, flat: 18 });
  b.robot('buzzbolt', rise.topStart + 4).robot('rumbleball', rise.topStart + 12);
  const high = meadow(b, { length: 40, humps: 2, humpWidth: 16, humpHeight: 0.6 });
  windmill(b, high.start + 4, 1.1);
  swarm(b, high.start + 10, 2);
  b.robot('buzzbolt', high.start + 14).robot('boingo', high.start + 18, 0.5);
  b.robot('blockhead', high.start + 22).robot('buzzbolt', high.start + 30);
  cross({ id: 'down-the-wind', width: 22, rise: -4, arc: 3 });

  // ------------------------------------------------ 7: stepping stones: two little islands on puffing wind
  b.flag('stepping-stones', b.x - 2);
  const stoneOne = meadow(b, { length: 18, humps: 0, humpWidth: 10, humpHeight: 0 });
  tree(b, stoneOne.start + 6, 0.8);
  cross({ id: 'stone-puff', width: 14, rise: 1, puffs: { blow: 3.5, rest: 2 } });
  const stoneTwo = meadow(b, { length: 20, humps: 1, humpWidth: 14, humpHeight: 0.4 });
  b.robot('buzzbolt', stoneTwo.start + 6);
  b.robot('boingo', stoneTwo.start + 12, 0.5);
  b.chest({ id: 'over-the-stones', x: stoneTwo.start + 4, y: b.heightAt(stoneTwo.start + 4) + SKY_CHEST_M, part: 'shield', sky: true });
  cross({ id: 'second-puff', width: 18, rise: -1, puffs: { blow: 3, rest: 2 } });

  // ------------------------------------------------ 8: the windmill island
  const mills = meadow(b, { length: 20, humps: 1, humpWidth: 16, humpHeight: 0.6 });
  b.flag('windmill-island', mills.start + 6);
  windmill(b, mills.start + 2, 1.3);
  windmill(b, mills.start + 14, 1);
  const millHill = hill(b, { height: 3, top: 14, flat: 6 });
  b.robot('buzzbolt', millHill.topStart + 4).robot('boingo', millHill.topEnd - 3, 0.5);
  const behindMills = meadow(b, { length: 36, humps: 2, humpWidth: 16, humpHeight: 0.7 });
  b.robot('rumbleball', behindMills.start + 6);
  swarm(b, behindMills.start + 12, 2);
  b.robot('buzzbolt', behindMills.start + 16);
  b.robot('blockhead', behindMills.start + 22).robot('buzzbolt', behindMills.start + 28);
  tree(b, behindMills.end - 2, 1);
  cross({ id: 'last-puff', width: 18, rise: 2, puffs: { blow: 3, rest: 2.5 } });

  // ------------------------------------------------ 9: the last fight before the boss
  b.flag('last-islands', b.x - 2);
  const ninth = meadow(b, { length: 76, humps: 3, humpWidth: 18, humpHeight: 0.8 });
  windmill(b, ninth.start + 8, 1);
  b.robot('buzzbolt', ninth.start + 22).robot('boingo', ninth.start + 30, 0.5);
  swarm(b, ninth.start + 38, 2);
  b.robot('blockhead', ninth.start + 42);
  b.robot('buzzbolt', ninth.start + 46).robot('rumbleball', ninth.start + 54);
  b.robot('blockhead', ninth.start + 62).robot('buzzbolt', ninth.start + 68);
  descend(b, { drop: 2 });
  cross({ id: 'to-the-boss', width: 18, rise: 0 });

  // ------------------------------------------------ 10: Snapjaw's island, and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss', wallHeight: END_WALL_M });
  windmill(b, last.start + 6, 1.2);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  const level: LevelData = { ...b.build(), flightCeilingM: CEILING_M };
  return { level, places: { crossings } };
}

const built = buildCloudIslands();

export const CLOUD_ISLANDS: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const CLOUDS = built.places;
