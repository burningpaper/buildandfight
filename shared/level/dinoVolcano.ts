/**
 * Dino Volcano (LEVELS.md, level 11), laid out one section at a time.
 * Metres, x right, y up. About 1,300 m.
 *
 * Purple rock, and lava in every dip of it. The valleys are crossed on stone
 * pillars, and the lava starts to climb the moment you set out, so it's no
 * place to stop and think. Some of the pillars crack and fall under you.
 * Between the valleys are plateaus with robots on, where the volcano throws
 * lava bombs at glowing marks, and hollows where the
 * robots stand on the very floor the lava comes up through.
 *
 * As in Green Hills, fights hold the road: eight energy fences, each with a
 * pack, and all of them on the plateaus and hilltops. None is in a valley or
 * a hollow, because nobody can stand and fight with the lava rising. No robot
 * stands on a stone either: now that they hunt, there's no room to face one.
 * Past each fence there's a flag before the stones, so a fall never means a
 * long drive back, and at least 20 m from it to the edge: a heavy car needs
 * that much to get up speed.
 *
 * The road, left to right:
 *
 *   the foot of the volcano, and a small fight · three steady stones
 *   · a fight · the first stones that crumble
 *   · a fight on a hill · the first hollow · a fight on the shore
 *   · the great valley, up three stones to the tallest pillar and its chest,
 *     and down again · a fight
 *   · six crumbling stones in a row · a fight on another hill · the deep hollow
 *   · a fight · the last valley · the last plateau and its fight
 *   · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { gateRun, hill, meadow } from './sections/hills.ts';
import { hollow, stoneCrossing } from './sections/volcano.ts';
import type { LevelData } from './types.ts';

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
  const foot = meadow(b, { length: 85, humps: 2, humpWidth: 16, humpHeight: 0.6 });
  b.flag('start', 0);
  b.swarm(foot.start + 34);
  b.robot('moltworm', foot.start + 42);
  b.fight('foot-fence', foot.start + 20, foot.start + 52);
  b.ammoBox('foot-of-the-volcano', foot.start + 57.5);
  b.flag('first-stones', foot.start + 65);
  cross({
    id: 'steady',
    stones: [{ gap: 2.5, width: 12, step: -0.4 }, { gap: 3, width: 12, step: -0.4 }, { gap: 3, width: 12, step: -0.4 }],
    last: { gap: 3, step: -0.4 },
  });

  // ------------------------------------------------ the first stones that crumble
  const second = meadow(b, { length: 83, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('over-the-stones', second.start + 6);
  b.robot('buzzbolt', second.start + 24);
  b.swarm(second.start + 29);
  b.robot('blockhead', second.start + 44);
  b.fight('stone-fence', second.start + 7, second.start + 54);
  b.lavaBomb(second.start + 28);
  b.flag('crumbling-stones', second.start + 63);
  b.cacheOnLedge('over-the-first-lava', second.start + 72.5);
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
  const third = hill(b, { height: 6, top: 42, flat: 14 });
  b.flag('foot-of-the-hill', third.start + 7);
  b.ammoBox('below-the-first-hill', third.start + 12);
  b.robot('buzzbolt', third.topStart + 6);
  b.swarm(third.topStart + 14);
  b.robot('buzzbolt', third.topStart + 21).robot('rumbleball', third.topStart + 28);
  b.fight('hill-fence', third.topStart, third.topStart + 38, third.top);
  b.lavaBomb(third.foot + 4).lavaBomb(third.foot + 11);

  // ------------------------------------------------ the first hollow
  const beforeHollow = meadow(b, { length: 15, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('first-hollow', beforeHollow.start + 7);
  // Nobody slow to beat: the lava won't wait, and whoever is left comes along to the next fight.
  const firstHollow = hollow(b, { id: 'hollow', depth: 5, floor: 34 });
  b.robot('buzzbolt', firstHollow.floorStart + 6);
  b.swarm(firstHollow.floorStart + 18, 4);

  // ------------------------------------------------ the great valley, and the tallest pillar
  const shore = meadow(b, { length: 79, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  b.flag('great-valley', shore.start + 6);
  b.ammoBox('up-from-the-hollow', shore.start + 0.5);
  b.robot('boingo', shore.start + 24, 0.5).robot('buzzbolt', shore.start + 29);
  b.swarm(shore.start + 32, 2);
  b.robot('moltworm', shore.start + 40);
  b.fight('shore-fence', shore.start + 7, shore.start + 50);
  b.ammoBox('edge-of-the-great-valley', shore.start + 54.6);
  b.lavaBomb(shore.start + 34);
  b.flag('edge-of-the-valley', shore.start + 59);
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
  b.chest({ id: 'walker-chest', x: tallest.right - 6, y: tallest.top, part: 'walker' });

  const landing = meadow(b, { length: 83, humps: 3, humpWidth: 18, humpHeight: 0.7 });
  b.flag('over-the-valley', landing.start + 8);
  b.robot('buzzbolt', landing.start + 26);
  b.swarm(landing.start + 30);
  b.robot('moltworm', landing.start + 36).robot('buzzbolt', landing.start + 44);
  b.fight('valley-fence', landing.start + 9, landing.start + 54);
  b.lavaBomb(landing.start + 28).lavaBomb(landing.start + 46);
  b.flag('six-in-a-row', landing.start + 63);
  b.cacheOnLedge('valley-shelf', landing.start + 72.8);

  // ------------------------------------------------ six in a row, every one of them crumbling
  const falling = (step: number) => ({ gap: 2.5, width: 9, step, crumbles: true });
  cross({ id: 'six-in-a-row', stones: [-0.3, -0.3, -0.3, -0.3, -0.3, -0.3].map(falling), last: { gap: 2.5, step: -0.3 } });

  // ------------------------------------------------ another hill, and the deep hollow behind it
  const fourth = hill(b, { height: 7, top: 42, flat: 18 });
  b.flag('second-hill', fourth.start + 10);
  b.ammoBox('past-the-six-stones', fourth.start + 16);
  b.robot('buzzbolt', fourth.topStart + 6).robot('moltworm', fourth.topStart + 12);
  b.swarm(fourth.topStart + 18);
  b.robot('buzzbolt', fourth.topStart + 28);
  b.fight('second-hill-fence', fourth.topStart, fourth.topStart + 38, fourth.top);
  b.lavaBomb(fourth.foot + 5).lavaBomb(fourth.foot + 16);
  const beforeDeep = meadow(b, { length: 15, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('deep-hollow', beforeDeep.start + 7);
  const deepHollow = hollow(b, { id: 'deep', depth: 7, floor: 40 });
  // Small ones only, as in the first hollow: the lava won't wait.
  b.robot('buzzbolt', deepHollow.floorStart + 8).robot('buzzbolt', deepHollow.floorStart + 14);
  b.swarm(deepHollow.floorStart + 22, 4);

  // ------------------------------------------------ the last valley
  const fifth = meadow(b, { length: 79, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('last-valley', fifth.start + 6);
  b.ammoBox('up-from-the-deep-hollow', fifth.start + 0.5);
  b.robot('moltworm', fifth.start + 24);
  b.swarm(fifth.start + 29);
  // Three shields to get past here, more than anywhere else: it's the last level.
  b.robot('blockhead', fifth.start + 38);
  b.fight('deep-fence', fifth.start + 7, fifth.start + 49);
  b.flag('last-stones', fifth.start + 57);
  cross({
    id: 'last',
    stones: [
      { gap: 2.5, width: 14, step: -0.4, climb: 1.4 },
      // Wide enough for Player 1's car with the saw, which comes off the first stone fast and lands long.
      { gap: 3.5, width: 13, crumbles: true },
      { gap: 3, width: 10, step: -0.3, crumbles: true },
      { gap: 3, width: 14, step: -0.3 },
      { gap: 3, width: 10, step: -0.4, crumbles: true },
    ],
    last: { gap: 3, step: -0.4 },
  });

  // ------------------------------------------------ the last plateau
  const lastPlain = meadow(b, { length: 67, humps: 1, humpWidth: 18, humpHeight: 0.7 });
  b.flag('last-plateau', lastPlain.start + 6);
  b.robot('moltworm', lastPlain.start + 24);
  b.swarm(lastPlain.start + 35);
  b.robot('blockhead', lastPlain.start + 47);
  b.fight('last-fence', lastPlain.start + 7, lastPlain.start + 57);
  b.lavaBomb(lastPlain.start + 60).lavaBomb(lastPlain.start + 66);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.cacheOnLedge('last-plateau-shelf', last.start + 20.7);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  return { level: b.build(), places: { crossings, great, tallest, hollows: [firstHollow, deepHollow] } };
}

const built = buildDinoVolcano();

export const DINO_VOLCANO: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const VOLCANO = built.places;
