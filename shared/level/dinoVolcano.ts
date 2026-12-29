/**
 * Dino Volcano (LEVELS.md, level 11), laid out one section at a time.
 * Metres, x right, y up. About 1,100 m.
 *
 * Purple rock, and lava in every dip of it. The valleys are crossed on stone
 * pillars, and the lava starts to climb the moment you set out, so it's no
 * place to stop and think. Some of the pillars crack and fall under you.
 * Between the valleys are plateaus with robots on, where the volcano throws
 * lava bombs at glowing marks, and hollows where the
 * robots stand on the very floor the lava comes up through.
 *
 * The road, left to right:
 *
 *   the foot of the volcano · three steady stones · the first that crumble
 *   · a hill · the first hollow
 *   · the great valley, up three stones to the tallest pillar and its chest,
 *     and down again
 *   · six crumbling stones in a row · another hill · the deep hollow
 *   · the last valley · the last plateau · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { gateRun, hill, meadow } from './sections/hills.ts';
import { hollow, stoneCrossing } from './sections/volcano.ts';
import type { RobotPlacement } from '../sim/robots/index.ts';
import type { LevelData } from './types.ts';

/** Zipbugs in a row, 1.3 m apart. */
function swarm(b: LevelBuilder, x: number, count = 3): void {
  for (let i = 0; i < count; i++) b.robot('zipbug', x + i * 1.3);
}

/** A robot at the far end of a steady stone: there's room to land in front of it. */
function onStone(b: LevelBuilder, kind: RobotPlacement['kind'], stone: { right: number; top: number }): void {
  b.robotAt({ id: `${kind}-on-stone-${Math.round(stone.right)}`, kind, x: stone.right - 2, y: stone.top });
}

function buildDinoVolcano() {
  // 'rock' would draw a cave's edge; 'grass' is the level's usual edge, which the volcano's theme draws as mauve rock.
  const b = new LevelBuilder('dino-volcano', -12, 0, 'grass');
  const crossings: ReturnType<typeof stoneCrossing>[] = [];
  const cross = (options: Parameters<typeof stoneCrossing>[1]) => {
    const made = stoneCrossing(b, options);
    crossings.push(made);
    return made;
  };

  // ------------------------------------------------ the foot of the volcano, and three stones that hold
  const foot = meadow(b, { length: 66, humps: 2, humpWidth: 16, humpHeight: 0.6 });
  b.flag('start', 0);
  swarm(b, foot.start + 34);
  b.robot('buzzbolt', foot.start + 42).robot('boingo', foot.start + 48, 0.5);
  b.robot('buzzbolt', foot.start + 56);
  cross({
    id: 'steady',
    stones: [{ gap: 2.5, width: 12, step: -0.4 }, { gap: 3, width: 12, step: -0.4 }, { gap: 3, width: 12, step: -0.4 }],
    last: { gap: 3, step: -0.4 },
  });

  // ------------------------------------------------ the first stones that crumble
  const second = meadow(b, { length: 70, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('over-the-stones', second.start + 6);
  b.robot('buzzbolt', second.start + 24).robot('blockhead', second.start + 34);
  swarm(b, second.start + 40);
  b.robot('rumbleball', second.start + 50).robot('buzzbolt', second.start + 56);
  b.lavaBomb(second.start + 28).lavaBomb(second.start + 60);
  cross({
    id: 'crumbling',
    stones: [
      { gap: 2.5, width: 10, step: -0.4, crumbles: true },
      { gap: 3, width: 12, step: -0.3 },
      { gap: 3, width: 10, step: -0.4, crumbles: true },
      { gap: 3, width: 12, step: -0.3 },
    ],
    last: { gap: 3, step: -0.4 },
  });

  // ------------------------------------------------ a hill
  const third = hill(b, { height: 6, top: 28, flat: 14 });
  b.flag('foot-of-the-hill', third.start + 7);
  b.robot('buzzbolt', third.topStart + 4).robot('boingo', third.topStart + 10, 0.5).robot('boingo', third.topStart + 14, 0.5);
  swarm(b, third.topStart + 18);
  b.robot('blockhead', third.topEnd - 2);
  b.lavaBomb(third.topStart + 8).lavaBomb(third.topStart + 22);

  // ------------------------------------------------ the first hollow
  const beforeHollow = meadow(b, { length: 22, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('first-hollow', beforeHollow.start + 14);
  const firstHollow = hollow(b, { id: 'hollow', depth: 5, floor: 34 });
  b.robot('buzzbolt', firstHollow.floorStart + 6);
  b.robot('boingo', firstHollow.floorStart + 14, 0.5).robot('rumbleball', firstHollow.floorStart + 22);
  b.robot('buzzbolt', firstHollow.floorEnd - 2);

  // ------------------------------------------------ the great valley, and the tallest pillar
  const shore = meadow(b, { length: 58, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  b.flag('great-valley', shore.start + 6);
  b.robot('boingo', shore.start + 24, 0.5).robot('buzzbolt', shore.start + 30);
  b.robot('rumbleball', shore.start + 38).robot('buzzbolt', shore.start + 44);
  b.lavaBomb(shore.start + 34).lavaBomb(shore.start + 50);
  const great = cross({
    id: 'great',
    stones: [
      { gap: 2.5, width: 14, step: -0.4, climb: 1.6 },
      // Up here the lava can't fetch a car that falls short, so the gaps are wider than one: it falls all the way.
      { gap: 4.2, width: 18, step: -0.2, climb: 1.8 },
      { gap: 4.2, width: 18, step: -0.2, climb: 1.8 },
      { gap: 4.2, width: 20, step: 0.2 },
      { gap: 4.4, width: 14, step: -1.8 },
      { gap: 4.4, width: 12, step: -1.6, crumbles: true },
    ],
    last: { gap: 3, step: -1 },
  });
  const tallest = great.stones[3]!;
  b.flag('tallest-pillar', tallest.left + 5, tallest.top);
  b.chest({ id: 'tallest-pillar', x: tallest.right - 6, y: tallest.top, part: 'cannon' });

  onStone(b, 'blockhead', great.stones[4]!);

  const landing = meadow(b, { length: 64, humps: 3, humpWidth: 18, humpHeight: 0.7 });
  b.flag('over-the-valley', landing.start + 8);
  b.robot('buzzbolt', landing.start + 26);
  swarm(b, landing.start + 32);
  b.robot('boingo', landing.start + 46, 0.5);
  b.robot('rumbleball', landing.start + 56).robot('buzzbolt', landing.start + 62);
  b.lavaBomb(landing.start + 38);

  // ------------------------------------------------ six in a row, every one of them crumbling
  const falling = (step: number) => ({ gap: 2.5, width: 9, step, crumbles: true });
  cross({ id: 'six-in-a-row', stones: [-0.3, -0.3, -0.3, -0.3, -0.3, -0.3].map(falling), last: { gap: 2.5, step: -0.3 } });

  // ------------------------------------------------ another hill, and the deep hollow behind it
  const fourth = hill(b, { height: 7, top: 34, flat: 18 });
  b.flag('second-hill', fourth.start + 1);
  b.robot('buzzbolt', fourth.topStart + 4).robot('rumbleball', fourth.topStart + 12);
  swarm(b, fourth.topStart + 20);
  b.lavaBomb(fourth.topStart + 8).lavaBomb(fourth.topStart + 28);
  const beforeDeep = meadow(b, { length: 22, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('deep-hollow', beforeDeep.start + 14);
  const deepHollow = hollow(b, { id: 'deep', depth: 7, floor: 40 });
  b.robot('boingo', deepHollow.floorStart + 6, 0.5).robot('buzzbolt', deepHollow.floorStart + 14);
  b.robot('blockhead', deepHollow.floorStart + 22).robot('rumbleball', deepHollow.floorStart + 30);
  b.robot('buzzbolt', deepHollow.floorEnd - 2);

  // ------------------------------------------------ the last valley
  const fifth = meadow(b, { length: 58, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('last-valley', fifth.start + 6);
  b.robot('blockhead', fifth.start + 26).robot('buzzbolt', fifth.start + 32);
  b.robot('buzzbolt', fifth.start + 42);
  b.lavaBomb(fifth.start + 34);
  const lastValley = cross({
    id: 'last',
    stones: [
      { gap: 2.5, width: 14, step: -0.4, climb: 1.4 },
      { gap: 3.5, width: 10, crumbles: true },
      { gap: 3, width: 10, step: -0.3, crumbles: true },
      { gap: 3, width: 14, step: -0.3 },
      { gap: 3, width: 10, step: -0.4, crumbles: true },
    ],
    last: { gap: 3, step: -0.4 },
  });

  onStone(b, 'blockhead', lastValley.stones[3]!);

  // ------------------------------------------------ the last plateau
  const lastPlain = meadow(b, { length: 70, humps: 3, humpWidth: 18, humpHeight: 0.7 });
  b.flag('last-plateau', lastPlain.start + 6);
  b.robot('buzzbolt', lastPlain.start + 24).robot('boingo', lastPlain.start + 32, 0.5);
  swarm(b, lastPlain.start + 38);
  b.robot('blockhead', lastPlain.start + 47).robot('buzzbolt', lastPlain.start + 54);
  b.robot('rumbleball', lastPlain.start + 64);
  for (const at of [26, 44, 62]) b.lavaBomb(lastPlain.start + at);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  return { level: b.build(), places: { crossings, great, tallest, hollows: [firstHollow, deepHollow] } };
}

const built = buildDinoVolcano();

export const DINO_VOLCANO: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const VOLCANO = built.places;
