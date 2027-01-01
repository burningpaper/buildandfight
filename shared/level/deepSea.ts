/**
 * Deep Sea (LEVELS.md, level 6), laid out one section at a time. Metres,
 * x right, y up. About 690 m: half as long as the others, because everyone is
 * half as fast under water.
 *
 * Nothing here is steep enough to drive up and nothing is a bad fall. Bubble
 * jets lift you onto ledges and over rocks, currents help or hinder, and
 * jellyfish glow before they zap (sim/sea.ts).
 *
 * As everywhere, fights hold the road: six energy fences, each with a pack,
 * on open sand with no jets, currents or jellyfish. Robots don't feel the
 * water and nobody can back away quickly here, so the packs are small. Three
 * of them have a Blockhead in front (blockheadPack, below).
 *
 * The road, left to right:
 *
 *   sand, and one ledge to try the bubbles on · the first fight
 *   · off the ledge, two jellyfish and a rock to float over · a fight
 *   · the sunken ship overhead, with the chest inside, for whoever stops in
 *     the bubbles · a current pushing back · a fight
 *   · a trench, with a current to help you over it · a fight
 *   · up the reef in three steps, on jets that puff · a fight at the top
 *   · a long fall into a fast current, past more jellyfish · the last fight
 *   · one more rock · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { current, jelly, ledgeDown, ledgeUp, plant, rock, seabed, ship, trench, type SeaThings } from './sections/sea.ts';
import type { LevelData, LevelPhysics } from './types.ts';

/** From the design (LEVELS.md §4), found to feel right in play: about 7 m/s, and falls you have time to enjoy. */
export const SEA_PHYSICS: LevelPhysics = { gravity: 4, tyreGrip: 1, drag: 60, airTiltMaxDegrees: 15 };

/** The top of the water: far above anywhere anyone can get to. */
const SURFACE_Y = 40;

/**
 * A Blockhead with two Buzzbolts close behind. Zipbugs and Rumbleballs can't
 * touch a helicopter, and on their own Buzzbolts and Boingos hardly trouble a
 * walker. This pack is a real fight for all three.
 */
function blockheadPack(b: LevelBuilder, x: number): void {
  b.robot('blockhead', x).robot('buzzbolt', x + 2.6).robot('buzzbolt', x + 5.2);
}

/** Weed and coral every few metres, by turns, all the way along. Not where a vent, the chest or a flag is. */
function grow(b: LevelBuilder, sea: SeaThings, keepClear: readonly number[], end: number): void {
  const kinds = [['weed', 1, 'green'], ['coral', 0.9, 'pink'], ['weed', 0.7, 'green'], ['coral', 1, 'orange'], ['weed', 1.2, 'green'], ['coral', 0.65, 'purple']] as const;
  for (let i = 0, x = -9; x < end; i++, x += 5 + ((i * 7) % 5)) {
    if (keepClear.some((at) => Math.abs(at - x) < 2.2)) continue;
    const [kind, scale, colour] = kinds[i % kinds.length]!;
    plant(b, sea, kind, x, scale, colour);
  }
}

/**
 * Every fight starts at the foot of a ledge this high, with its flag this
 * close to it. Robots can't climb the ledge. They chase you back to the foot
 * of it, and hide from anyone shooting down from the top (sim/robots/hiding.ts).
 */
const DROP_M = 2.6;
const FLAG_FROM_LEDGE_M = 4;

function buildDeepSea() {
  const b = new LevelBuilder('deep-sea', -12, 0, 'sand');
  // Grips like ordinary ground, and puffs up in clouds behind the wheels.
  b.baseSurface = 'moondust';
  const sea: SeaThings = { surfaceY: SURFACE_Y, jets: [], currents: [], jellies: [], ship: { x: 0, y: 0, length: 0 }, plants: [] };

  // ------------------------------------------------ sand, and one ledge to try
  seabed(b, 12);
  b.flag('start', 0);
  const first = seabed(b, 34, { height: 0.9, every: 17 });
  b.swarm(first.start + 18, 2);
  rock(b, sea, { width: 7, height: DROP_M });

  // ------------------------------------------------ the first fight
  const fight1 = seabed(b, 48);
  b.flag('first-bubbles', fight1.start + FLAG_FROM_LEDGE_M);
  b.swarm(fight1.start + 24);
  b.robot('buzzbolt', fight1.start + 30);
  b.fight('ledge-fence', fight1.start + 5, fight1.start + 42);
  b.ammoBox('before-the-jellyfish', fight1.start + 47);

  // ------------------------------------------------ two jellyfish, and a rock to float over
  const drift = seabed(b, 42, { height: 0.7, every: 42 });
  b.flag('jellyfish', drift.start + 4);
  jelly(b, sea, drift.start + 20, { low: 1.4, high: 6, colour: 'purple' });
  jelly(b, sea, drift.start + 31, { low: 1.6, high: 5.5, colour: 'pink', start: 2 });
  const lump = rock(b, sea, { width: 11, height: 3.4 });
  b.ammoBox('on-the-big-rock', lump.start + 6);

  // ------------------------------------------------ the second fight
  const fight2 = seabed(b, 52, { height: 0.5, every: 26 });
  b.flag('over-the-rock', fight2.start + FLAG_FROM_LEDGE_M);
  b.robot('buzzbolt', fight2.start + 22).robot('buzzbolt', fight2.start + 26).robot('rumbleball', fight2.start + 30);
  b.swarm(fight2.start + 32, 2);
  b.robot('boingo', fight2.start + 36);
  b.fight('sand-fence', fight2.start + 5, fight2.start + 43);

  // ------------------------------------------------ the sunken ship, and the chest in it
  const wreck = seabed(b, 52);
  b.flag('sunken-ship', wreck.start + 2);
  const hull = ship(b, sea, { from: wreck.start + 18, length: 21, height: 6.6 });
  const chestX = hull.left + 13;
  b.chest({ id: 'sunken-ship', x: chestX, y: hull.y, part: 'propeller' });
  // On a shelf outside the ship's door, looking back the way you came.
  b.cacheOnLedge('by-the-wreck', wreck.start + 16);
  b.ammoBox('under-the-sunken-ship', wreck.start + 36);
  jelly(b, sea, wreck.start + 44, { low: 1.6, high: 7, colour: 'pale', start: 1 });

  // ------------------------------------------------ a current pushing back
  const against = seabed(b, 36, { height: 0.8, every: 18 });
  b.flag('against-the-current', against.start);
  current(sea, { from: against.start + 5, to: against.end - 4, low: -4, high: 9, push: -2.5 });

  // ------------------------------------------------ the third fight
  ledgeDown(b, DROP_M);
  const fight3 = seabed(b, 54, { height: 0.5, every: 27 });
  b.flag('out-of-the-current', fight3.start + FLAG_FROM_LEDGE_M);
  blockheadPack(b, fight3.start + 22.5);
  b.fight('current-fence', fight3.start + 5, fight3.start + 43);

  // ------------------------------------------------ a trench, with a current to help you over
  const crossing = trench(b, sea, { width: 17, depth: 4.5, push: 5 });

  // ------------------------------------------------ the fourth fight
  seabed(b, 7);
  b.ammoBox('far-side-of-the-trench', b.x - 2.5);
  ledgeDown(b, DROP_M);
  const fight4 = seabed(b, 54);
  b.flag('over-the-trench', fight4.start + FLAG_FROM_LEDGE_M);
  blockheadPack(b, fight4.start + 22.5);
  b.fight('trench-fence', fight4.start + 5, fight4.start + 45);

  // ------------------------------------------------ up the reef on jets that puff
  b.flag('the-reef', fight4.end - 6);
  ledgeUp(b, sea, 3, { blow: 3.5, rest: 2 });
  const step1 = seabed(b, 17);
  jelly(b, sea, step1.start + 7, { low: 1.5, high: 6, colour: 'purple', start: 3 });
  // On the first step up. The bubbles carry you by it, so come back down for it.
  b.cacheOnLedge('on-the-reef', step1.end - 0.4);
  ledgeUp(b, sea, 3.4, { blow: 3.5, rest: 2, start: 2.5 });
  const step2 = seabed(b, 17);
  jelly(b, sea, step2.start + 7, { low: 1.5, high: 6, colour: 'pink', start: 0.5 });
  rock(b, sea, { width: 7, height: DROP_M });

  // ------------------------------------------------ the fifth fight, on top of the reef
  const fight5 = seabed(b, 54, { height: 0.4, every: 18 });
  b.flag('top-of-the-reef', fight5.start + FLAG_FROM_LEDGE_M);
  blockheadPack(b, fight5.start + 22.5);
  b.fight('reef-fence', fight5.start + 5, fight5.start + 45);
  b.ammoBox('edge-of-the-reef', fight5.start + 50.5);

  // ------------------------------------------------ a long fall into a fast current
  ledgeDown(b, 9);
  const river = seabed(b, 62, { height: 1.2, every: 31 });
  b.flag('the-long-fall', river.start + 3);
  b.ammoBox('out-of-the-fast-current', river.start + 57);
  current(sea, { from: river.start + 8, to: river.start + 50, low: river.y - 1, high: river.y + 9, push: 4 });
  jelly(b, sea, river.start + 24, { low: 2.6, high: 7.5, colour: 'pale' });
  jelly(b, sea, river.start + 40, { low: 2.6, high: 7.5, colour: 'purple', start: 2.5 });

  // ------------------------------------------------ the last fight
  ledgeDown(b, DROP_M);
  const fight6 = seabed(b, 56, { height: 0.4, every: 28 });
  b.flag('last-stretch', fight6.start + FLAG_FROM_LEDGE_M);
  b.robot('buzzbolt', fight6.start + 22.5).robot('rumbleball', fight6.start + 25);
  b.robot('buzzbolt', fight6.start + 27.7).robot('boingo', fight6.start + 30.3);
  b.fight('last-fence', fight6.start + 5, fight6.start + 47);

  // ------------------------------------------------ one more rock, then Snapjaw and the gate
  rock(b, sea, { width: 8, height: 3 });
  const gate = seabed(b, 48);
  b.flag('before-the-boss', gate.start + 6);
  // Everyone floats off the rock and lands past it: it's tucked in behind them.
  b.cache({ id: 'behind-the-last-rock', x: gate.start + 1.6, y: b.heightAt(gate.start + 1.6) });
  b.robot('snapjaw', gate.start + 36.5, 0, 'snapjaw-gate');
  b.finish(6);

  const built = b.build();
  grow(b, sea, [...sea.jets.map((jet) => jet.x), ...built.checkpoints.map((flag) => flag.x), hull.left + 4], gate.end - 10);
  return { level: { ...built, physics: SEA_PHYSICS, sea } satisfies LevelData, places: { lump, hull, against, crossing, reef: fight5, river, end: gate.end } };
}

const built = buildDeepSea();

export const DEEP_SEA: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const SEA_PLACES = built.places;
