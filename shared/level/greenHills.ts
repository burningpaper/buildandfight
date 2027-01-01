/**
 * Green Hills (spec §7), laid out one section at a time (see
 * `sections/hills.ts` for how the arches and the cave are layered).
 * Metres, x right, y up. About 1,100 m: two and a half to three and a half
 * minutes of driving.
 *
 * The shape of it is drive, stop, fight, go on (Stage 67): eight energy
 * fences across the road, each held shut by a pack of robots, and open road
 * between them for speed, jumps and chests. A fence always stands on open,
 * level ground with a flag before the pack, and never in the run-up to a jump.
 *
 * It starts gentle and gets harder towards the gate:
 *
 *   start bumps, the hilltop and the drill chest
 *   · a first booster gap (nothing on the arch: a practice jump)
 *   · the meadow fight
 *   · two rolling hills, the second one held
 *   · bumps and little jumps with Boingos
 *   · a climb to the second booster gap, with the spring chest on its arch
 *   · the valley fight
 *   · the big hill, with two Rumbleballs waiting at the top
 *   · twin hills, and a third booster gap
 *   · the fight before the cave
 *   · the cave with the hardest chest, and its exit pit
 *   · the last gauntlet: bumps, hills and two fights
 *   · Snapjaw and the gate
 *
 * Robots go small to large along the road. Each sits further from every flag
 * than it can reach, so nobody respawns into a fight (checked by the tests),
 * and the flags are about 120 m apart.
 */
import { HARDEST_CHEST_PART } from '../names.ts';
import { LevelBuilder } from './builder.ts';
import { boosterGap, bumpy, cave, climb, gateRun, hill, meadow, startHill } from './sections/hills.ts';
import type { LevelData } from './types.ts';

/**
 * A swarm, set down from a little above the road. Three early on; the later
 * swarms are bigger.
 */
function swarm(b: LevelBuilder, x: number, count = 3): void {
  b.swarm(x, count, 0.3);
}

function buildGreenHills() {
  const b = new LevelBuilder('green-hills', -12, 0, 'grass');
  const gaps: ReturnType<typeof boosterGap>[] = [];

  // 0–60 m: the opening, as it always was.
  const start = startHill(b, { hillHeight: 5, chest: { id: 'hilltop', part: 'drill' }, flag: 'hilltop' });
  swarm(b, 16);
  // The first fight: a small one, so the first fence explains itself. The drill's chest is behind it.
  b.robot('zipbug', 37.2, 0.3).robot('zipbug', 38.5, 0.3).robot('zipbug', 39.8, 0.3);
  b.robotAt({ id: 'buzzbolt-hill', kind: 'buzzbolt', x: 42, y: start.hillTop });
  b.fight('first-fence', 30, start.hillTopEnd - 9.5, start.hillTop);
  b.tree(-6, 0, 1).tree(13, 0.25, 0.8).tree(29, 0, 1.1).tree(50, start.hillTop, 0.9);

  // A practice jump: miss it and the lower road carries you on underneath.
  const practice = boosterGap(b, { drop: 3.2, rampAt: 25 });
  gaps.push(practice);
  b.tree(practice.rampStart - 9, practice.runUp, 1);

  // The meadow fight.
  const calm1 = meadow(b, { length: 70, humps: 3, humpWidth: 16, humpHeight: 0.8 });
  b.flag('landing', calm1.start + 3);
  swarm(b, calm1.start + 22);
  b.robot('boingo', calm1.start + 28, 0.5).robot('buzzbolt', calm1.start + 32).robot('buzzbolt', calm1.start + 38);
  b.fight('meadow-fence', calm1.start, calm1.start + 47);
  b.flag('meadow', calm1.end - 8);
  // A gentle one to begin with, over calm grass: drive past, turn round, and there it is.
  b.cacheOnLedge('meadow-lookout', calm1.end - 0.6);
  b.tree(calm1.start + 10, b.y, 0.9).tree(calm1.start + 40, b.y, 1.2);

  // Two rolling hills under a cloud of Buzzbolts.
  const roll1 = hill(b, { height: 3, top: 10, flat: 10 });
  b.ammoBox('past-the-meadow', roll1.start + 6);
  b.robot('buzzbolt', roll1.topStart + 4).robot('boingo', roll1.topStart + 8, 0.5);
  b.flag('rolling-hills', roll1.foot + 6);
  // The second hill is held.
  const roll2 = hill(b, { height: 4.5, top: 24, flat: 6 });
  swarm(b, roll2.topStart + 2);
  b.robot('buzzbolt', roll2.topStart + 8).robot('boingo', roll2.topStart + 12, 0.5).robot('rumbleball', roll2.topStart + 17, 0);
  b.fight('rolling-fence', roll2.topStart, roll2.topStart + 22.5, roll2.top);
  b.tree(roll2.topStart + 2, roll2.top, 1);

  // Bumps and little jumps, with a Boingo bouncing on each.
  const bumps1 = bumpy(b);
  b.robot('boingo', bumps1.start + 14, 0.5).robot('buzzbolt', bumps1.start + 8);
  const between = meadow(b, { length: 14, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('bumps', between.start + 7);
  const bumps2 = bumpy(b);
  swarm(b, bumps2.start + 9.5, 2);
  meadow(b, { length: 20, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.ammoBox('over-the-bumps', b.x - 12);

  // Up to the second booster gap. The spring chest waits on its arch.
  const up = climb(b, { height: 5, top: 10, flat: 6 });
  b.flag('spring-gap', up.topStart + 5);
  const springGap = boosterGap(b, { drop: 3.2, rampAt: 25, chest: { id: 'over-the-gap', part: 'spring' }, flag: 'over-the-gap' });
  gaps.push(springGap);
  b.robotAt({ id: 'boingo-run-up-2', kind: 'boingo', x: springGap.rampStart - 12, y: springGap.runUp + 0.5 });
  b.robotAt({ id: 'buzzbolt-run-up-2', kind: 'buzzbolt', x: springGap.rampStart - 9, y: springGap.runUp });

  // The valley fight. Its flag is on the low road, for anyone who missed the arch.
  const valley = meadow(b, { length: 11, humps: 1, humpWidth: 10, humpHeight: 1.2 });
  b.flag('low-road', valley.start + 10.5);
  b.tree(springGap.archEnd + 6, springGap.road + 0.5, 0.8);
  const calm2 = meadow(b, { length: 72, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  swarm(b, calm2.start + 15);
  b.robot('buzzbolt', calm2.start + 21).robot('blockhead', calm2.start + 32, 0.5);
  b.fight('valley-fence', calm2.start, calm2.start + 42);
  b.tree(calm2.start + 30, b.y, 1.1);
  b.flag('valley', calm2.start + 55);
  b.cacheOnLedge('valley-lookout', calm2.start + 64.5);

  // The big hill: a Rumbleball waits at the top, ready to roll down at you.
  const big = hill(b, { height: 6, top: 30, flat: 16 });
  b.ammoBox('past-the-valley', big.start + 4);
  b.robot('rumbleball', big.topStart + 3, 0, 'rumbleball-hill');
  b.robot('buzzbolt', big.topStart + 7).robot('buzzbolt', big.topStart + 13).robot('rumbleball', big.topStart + 19, 0);
  b.fight('big-hill-fence', big.topStart, big.topStart + 28.5, big.top);
  b.flag('big-hill', big.end - 2);
  b.ammoBox('foot-of-the-big-hill', big.foot + 4);

  // Twin hills with a swarm between: a good place to go fast, then the third booster gap.
  const twin1 = hill(b, { height: 3.5, top: 8, flat: 8 });
  b.robot('buzzbolt', twin1.topStart + 2).robot('boingo', twin1.topStart + 6, 0.5);
  swarm(b, twin1.foot + 2, 2);
  const twin2 = climb(b, { height: 3.5, top: 8 });
  b.flag('twin-hills', twin2.topEnd - 1);
  const lastGap = boosterGap(b, { drop: 3.2, rampAt: 26 });
  gaps.push(lastGap);

  // The fight before the cave.
  const calm3 = meadow(b, { length: 80, humps: 2, humpWidth: 20, humpHeight: 0.7 });
  b.flag('after-the-leap', calm3.start + 2);
  swarm(b, calm3.start + 20);
  b.robot('boingo', calm3.start + 26, 0.5).robot('buzzbolt', calm3.start + 31).robot('buzzbolt', calm3.start + 37);
  b.fight('cave-fence', calm3.start, calm3.start + 47);
  b.flag('before-the-cave', calm3.end - 25);
  b.ammoBox('cave-mouth', calm3.end - 17);
  b.tree(calm3.start + 12, b.y, 1).tree(calm3.end - 4, b.y, 0.8);

  // The cave, with the hardest chest; the Rumbleball rolls down the exit ramp.
  const hole = cave(b, { rockId: 'cave-rocks', chest: { id: 'cave-step', part: HARDEST_CHEST_PART } });
  // Everyone jumps down past it: it's behind them, in the hollow under the road.
  const [cacheX, cacheY] = hole.pastStep(0.9);
  b.cache({ id: 'under-the-road', x: cacheX, y: cacheY });
  b.robotAt({ id: 'rumbleball-pit', kind: 'rumbleball', x: hole.exitRamp + 12.4, y: hole.exitPit + 5 });

  // After the cave: a breather, then the last gauntlet.
  const after = meadow(b, { length: 40, humps: 1, humpWidth: 16, humpHeight: 0.8 });
  b.flag('after-the-cave', after.start + 22);
  const bumps3 = bumpy(b);
  swarm(b, bumps3.start + 12);
  const gauntlet1 = hill(b, { height: 4, top: 24, flat: 8 });
  b.robot('buzzbolt', gauntlet1.topStart + 4);
  swarm(b, gauntlet1.topStart + 9, 2);
  b.robot('blockhead', gauntlet1.topStart + 15, 0.5);
  b.fight('gauntlet-fence', gauntlet1.topStart, gauntlet1.topStart + 22.5, gauntlet1.top);
  const breather = meadow(b, { length: 24, humps: 1, humpWidth: 14, humpHeight: 0.6 });
  b.flag('gauntlet', breather.start + 18);
  b.ammoBox('foot-of-the-gauntlet', breather.start + 2);
  const gauntlet2 = hill(b, { height: 3, top: 14, flat: 10 });
  b.robot('boingo', gauntlet2.topStart + 3, 0.5).robot('buzzbolt', gauntlet2.topStart + 12);
  const last = meadow(b, { length: 22, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.robot('blockhead', last.start + 3, 0.5);
  b.fight('last-fence', gauntlet2.topStart, last.start + 12);

  // On the flat before the gate.
  const finish = gateRun(b, { length: 35, flag: 'before-the-boss' });
  b.robot('snapjaw', finish.end - 11.5, 1, 'snapjaw-gate');
  b.tree(finish.end - 24, b.y, 1.1);

  return {
    level: b.build(),
    places: {
      hillTop: start.hillTop,
      runUp: springGap.runUp,
      lip: springGap.lip,
      road: springGap.road,
      archCeiling: springGap.archCeiling,
      archFoot: springGap.archFoot,
      /** The road over the cave, at the hole. */
      caveRoad: hole.road,
      caveCeiling: hole.caveCeiling,
      shelf: hole.shelf,
      caveFloor: hole.caveFloor,
      exitPit: hole.exitPit,
      /** Every booster ramp, in order, so a test driver knows where to boost. */
      gaps: gaps.map((gap) => ({ runUpStart: gap.runUpStart, rampStart: gap.rampStart, lip: gap.lipX, farX: gap.farX })),
      x: {
        start: -12,
        hillFoot: start.hillFoot,
        hillTopEnd: start.hillTopEnd,
        rampStart: springGap.rampStart,
        lip: springGap.lipX,
        archTopEnd: springGap.archTopEnd,
        archEnd: springGap.archEnd,
        caveLeft: hole.caveLeft,
        hole: hole.hole,
        shelf: hole.shelfX,
        slabEnd: hole.slabEnd,
        exitRamp: hole.exitRamp,
        end: finish.end,
      },
    },
  };
}

const built = buildGreenHills();

export const GREEN_HILLS: LevelData = built.level;

/** Key heights and places, named so tests can talk about them. The booster gap and arch are the spring chest's. */
export const HILLS = built.places;

/** A flag's place in the level's list, by its id. */
export function flagIndex(level: LevelData, id: string): number {
  const index = level.checkpoints.findIndex((checkpoint) => checkpoint.id === id);
  if (index < 0) throw new Error(`${level.id} has no flag called ${id}`);
  return index;
}

/** Where a car starts at a checkpoint: just above the ground there. */
export function spawnAt(level: LevelData, checkpointIndex: number): { x: number; y: number } {
  const last = level.checkpoints.length - 1;
  const checkpoint = level.checkpoints[Math.max(0, Math.min(last, checkpointIndex))]!;
  return { x: checkpoint.x, y: checkpoint.y + 1.2 };
}
