/**
 * Skyscraper Site (LEVELS.md, level 8): a half-built tower that you climb.
 * Metres, x right, y up. Nine floors, each about 125 m long, so there are
 * about 1,100 m of driving in it, and it ends 100 m above the street.
 *
 * Floors with fights are driven to the right. The way back, to the left, has
 * nobody on it: that's where the swinging girders, cranes and wrecking balls
 * are. A lift at the end of each floor takes you up to the next.
 *
 * Miss a girder and one of two things happens. Where the floor below is one
 * you've finished with, you land on it, close to the lift you came up by. Where
 * it isn't, you're back at the last flag before you've fallen far. So no fall
 * costs more than a minute, and none ever leaves you stuck.
 *
 *   1 →  hard hats, and the first fight
 *   2 ←  the first swinging girder · the first wrecking ball · a girder on rails
 *   3 →  two fights
 *   4 ←  two wrecking balls · the crane's hooks, one after another
 *   5 →  a wrecking ball · a fight with a Blockhead
 *   6 ←  a swinging girder · a girder that goes up · a ball on the high deck
 *   7 →  two fights
 *   8 ←  two swinging girders · a wrecking ball
 *   9 →  the last fight · the high girder, with the chest · Snapjaw and the gate
 */
import { EASY_SWING, LEFT, RIGHT, SITE, SiteBuilder, gapUnder } from './sections/site.ts';
import type { LevelData } from './types.ts';

function buildSkyscraperSite() {
  const b = new SiteBuilder();

  // ------------------------------------------------ 1: hard hats on
  b.floor(1).decks().flag('start', 0).cones(9, 10.4, 40);
  b.swarm(26);
  b.flag('hard-hats', 44);
  b.swarm(62).robot('rivetron', 69);
  b.fight('first-fence', 80);
  b.cacheOnLedge('site-office', 104);
  b.cones(108).lift();
  b.ammoBox('by-the-first-lift', 111);

  // ------------------------------------------------ 2: the first girder, the first ball
  const firstSwing = 91;
  b.floor(-1).decks([18, 34], gapUnder(firstSwing, EASY_SWING)).flag('first-floor', 110);
  // Miss it, and you land past the first fence, by the lift.
  b.swing(firstSwing, { start: 1, size: EASY_SWING });
  b.cones(77, 50).ball(62, { period: 7 });
  b.flag('past-the-ball', 47);
  b.shuttle(5, [29, 0], [23, 0], 2.4, 1).drop(18, 34);
  b.lift(2);

  // ------------------------------------------------ 3: two fights
  b.floor(1).decks().flag('second-floor', 13);
  // Rumbleballs close together, near the fence: the packs that a car with a saw can't just drive through.
  b.swarm(40.7, 2).robot('rivetron', 43).robot('rumbleball', 44).robot('buzzbolt', 46).robot('buzzbolt', 48);
  b.fight('second-fence', 57);
  b.flag('tool-box', 64);
  b.swarm(89, 2).robot('rumbleball', 93).robot('rivetron', 94.5).robot('buzzbolt', 96).robot('buzzbolt', 97.5).robot('boingo', 99);
  b.fight('third-fence', 108).lift(1);
  b.ammoBox('past-the-tool-box', 113);

  // ------------------------------------------------ 4: two balls, and the crane's hooks
  const hooks = { from: 14, to: 44 };
  b.floor(-1).decks([hooks.from, hooks.to]).flag('third-floor', 108);
  b.cones(103).ball(91).cones(79).ball(67, { start: 3.2 });
  b.flag('crane-ride', 55);
  b.craneLine(hooks.to + 10, hooks.from - 10, 2.6, 5).drop(hooks.from, hooks.to);
  b.lift(3);

  // ------------------------------------------------ 5: a ball, and a Blockhead
  b.floor(1).decks().flag('fourth-floor', 13);
  b.cones(20).ball(33).cones(46);
  b.flag('halfway-up', 50);
  b.cacheOnLedge('paint-store', 60);
  b.robot('blockhead', 73).swarm(76, 2).robot('buzzbolt', 81);
  b.fight('fourth-fence', 94).cones(102);
  b.ammoBox('past-the-paint-store', 98.8);
  b.swarm(113).robot('rivetron', 117);
  b.lift();

  // ------------------------------------------------ 6: up to the high deck
  const high = 3;
  const secondSwing = 97;
  b.floor(-1);
  const [far, near] = gapUnder(secondSwing, EASY_SWING);
  b.bank(near, RIGHT).bank(71, far).flag('fifth-floor', 113);
  b.swing(secondSwing, { size: EASY_SWING });
  b.flag('steady-now', 84.5);
  b.deck([[LEFT, 0], [24, 0], [36, high], [71, high], [72, high - SITE.lip.drop]]);
  // Solid floor under this one: roll up against the plate, and up you go. Nothing to fall down.
  b.shuttle(4, [76, 0], [76, high], 2, 1.8).backstop(71.8, 0.1, high - 0.4);
  b.flag('high-deck', 65, high).ball(51, { up: high, start: 1 });
  b.ammoBox('below-the-high-deck', 16);
  b.lift(1);

  // ------------------------------------------------ 7: two fights
  b.floor(1).decks().flag('sixth-floor', 13);
  b.swarm(40.4).robot('rivetron', 43.5).robot('buzzbolt', 45).robot('buzzbolt', 46).robot('buzzbolt', 47);
  b.fight('fifth-fence', 57);
  b.flag('lunch-break', 64);
  // Turn round before the Blockhead, and it's up behind you.
  b.cacheOnLedge('site-lookout', 72);
  b.robot('blockhead', 87).swarm(90, 3).robot('rivetron', 96);
  b.fight('sixth-fence', 108).lift(2);
  b.ammoBox('past-the-lunch-break', 113);

  // ------------------------------------------------ 8: girder to girder
  const [thirdSwing, fourthSwing] = [92, 60];
  b.floor(-1).decks(gapUnder(thirdSwing, EASY_SWING), gapUnder(fourthSwing)).flag('seventh-floor', 110);
  b.swing(thirdSwing, { start: 2, size: EASY_SWING }).drop(...gapUnder(thirdSwing, EASY_SWING));
  b.flag('between-the-girders', 79.5);
  b.swing(fourthSwing, { start: 4 }).drop(...gapUnder(fourthSwing));
  b.flag('nearly-there', 46).cones(43).ball(31, { period: 5.8, start: 1 }).cones(20);
  b.ammoBox('by-the-last-lift', 14);
  b.lift();

  // ------------------------------------------------ 9: the top
  const chestSwing = 90;
  const [ledge, girder] = gapUnder(chestSwing);
  b.floor(1).decks().flag('top-floor', 13);
  b.swarm(35.4).robot('rumbleball', 39).robot('rumbleball', 41).robot('rumbleball', 43).robot('buzzbolt', 46);
  b.fight('last-fence', 56);
  b.flag('one-more-ride', 63);
  // Up a ramp, with room at the top to stop and wait for the girder. Then across to the chest, or down again.
  b.deck([[ledge - 17, 0], [ledge - 9, high], [ledge - 1, high], [ledge, high - SITE.lip.drop]]);
  b.swing(chestSwing, { up: high });
  b.deck([[girder, high - SITE.lip.drop], [girder + 1, high], [girder + 8, high]]);
  b.chest({ id: 'top-girder', x: girder + 5, part: 'grab' }, high);
  b.crane(chestSwing - 18, high + SITE.hangFrom + 1, 30, 48);
  b.flag('before-the-boss', 97);
  b.robot('snapjaw', 116);

  return { level: b.build(123), places: { swings: [firstSwing, secondSwing, thirdSwing, fourthSwing], chestSwing, ledge, girder, high, hooks } };
}

const built = buildSkyscraperSite();

export const SKYSCRAPER_SITE: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const TOWER = built.places;
