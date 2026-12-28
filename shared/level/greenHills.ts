/**
 * Green Hills (spec §7), laid out one section at a time (see
 * `sections/hills.ts` for how the arches and the cave are layered).
 * Metres, x right, y up. About 1,100 m: two and a half to three and a half
 * minutes of driving.
 *
 * It starts gentle and gets harder towards the gate, with a calm stretch
 * every so often to breathe. Every chest still asks for the same thing:
 *
 *   start bumps, the hilltop and the drill chest
 *   · a first booster gap (nothing on the arch: a practice jump)
 *   · a calm meadow
 *   · two rolling hills under a cloud of Buzzbolts
 *   · bumps and little jumps with Boingos
 *   · a climb to the second booster gap, with the spring chest on its arch
 *   · the valley swarm, and a calm stretch
 *   · the big hill, with a Rumbleball waiting at the top
 *   · twin hills, and a third booster gap
 *   · a calm meadow before the cave
 *   · the cave with the hardest chest, and its exit pit
 *   · the last gauntlet: bumps, hills, swarms and a Blockhead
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
 * Zipbugs in a row, 1.3 m apart: drive straight through them. Three early
 * on; the later swarms are bigger.
 */
function swarm(b: LevelBuilder, x: number, count = 3, lift = 0.3): void {
  for (let i = 0; i < count; i++) b.robot('zipbug', x + i * 1.3, lift);
}

function buildGreenHills() {
  const b = new LevelBuilder('green-hills', -12, 0, 'grass');
  const gaps: ReturnType<typeof boosterGap>[] = [];

  // 0–60 m: the opening, as it always was.
  const start = startHill(b, { hillHeight: 5, chest: { id: 'hilltop', part: 'drill' }, flag: 'hilltop' });
  swarm(b, 16);
  b.robotAt({ id: 'buzzbolt-hill', kind: 'buzzbolt', x: 42, y: start.hillTop });
  b.tree(-6, 0, 1).tree(13, 0.25, 0.8).tree(29, 0, 1.1).tree(50, start.hillTop, 0.9);

  // A practice jump: miss it and the lower road carries you on underneath.
  const practice = boosterGap(b, { drop: 3.2, rampAt: 25 });
  gaps.push(practice);
  b.robotAt({ id: 'blockhead-run-up', kind: 'blockhead', x: practice.rampStart - 5, y: practice.runUp + 0.5 });
  // Packs (Stage 33b): most robots come in mixed groups now.
  b.robot('zipbug', 38.5, 0.3).robot('zipbug', 39.8, 0.3);
  b.robot('boingo', practice.rampStart - 14, 0.5);
  swarm(b, practice.rampStart - 11, 2);
  b.tree(practice.rampStart - 9, practice.runUp, 1);

  // Calm: a long meadow to breathe in.
  const calm1 = meadow(b, { length: 70, humps: 3, humpWidth: 16, humpHeight: 0.8 });
  b.flag('meadow', calm1.end - 8);
  b.tree(calm1.start + 10, b.y, 0.9).tree(calm1.start + 40, b.y, 1.2);

  // Two rolling hills under a cloud of Buzzbolts.
  const roll1 = hill(b, { height: 3, top: 10, flat: 10 });
  b.robot('buzzbolt', roll1.topStart + 4).robot('boingo', roll1.topStart + 8, 0.5);
  b.flag('rolling-hills', roll1.foot + 6);
  const roll2 = hill(b, { height: 4.5, top: 14, flat: 6 });
  b.robot('buzzbolt', roll2.topStart + 9);
  swarm(b, roll2.topStart + 2);
  b.tree(roll2.topStart + 2, roll2.top, 1);

  // Bumps and little jumps, with a Boingo bouncing on each.
  const bumps1 = bumpy(b);
  b.robot('boingo', bumps1.start + 14, 0.5).robot('buzzbolt', bumps1.start + 8);
  const between = meadow(b, { length: 14, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('bumps', between.start + 7);
  const bumps2 = bumpy(b);
  b.robot('boingo', bumps2.start + 14, 0.5).robot('buzzbolt', bumps2.start + 8);
  swarm(b, bumps2.start + 9.5, 2);
  meadow(b, { length: 20, humps: 0, humpWidth: 1, humpHeight: 0 });

  // Up to the second booster gap. The spring chest waits on its arch.
  const up = climb(b, { height: 5, top: 10, flat: 6 });
  b.flag('spring-gap', up.topStart + 5);
  const springGap = boosterGap(b, { drop: 3.2, rampAt: 25, chest: { id: 'over-the-gap', part: 'spring' }, flag: 'over-the-gap' });
  gaps.push(springGap);
  b.robotAt({ id: 'blockhead-2', kind: 'blockhead', x: springGap.rampStart - 5, y: springGap.runUp + 0.5 });
  b.robotAt({ id: 'boingo-run-up-2', kind: 'boingo', x: springGap.rampStart - 12, y: springGap.runUp + 0.5 });
  b.robotAt({ id: 'buzzbolt-run-up-2', kind: 'buzzbolt', x: springGap.rampStart - 9, y: springGap.runUp });

  // The valley swarm (their heights pick the valley, not the arch above it), then calm.
  const valley = meadow(b, { length: 11, humps: 1, humpWidth: 10, humpHeight: 1.2 });
  for (const dx of [1.4, 2.7, 4]) b.robotAt({ id: `zipbug-v${dx}`, kind: 'zipbug', x: valley.start + dx, y: springGap.road + 0.5 });
  b.robotAt({ id: 'boingo-valley', kind: 'boingo', x: valley.start + 7.4, y: springGap.road + 0.5 });
  b.robotAt({ id: 'buzzbolt-valley', kind: 'buzzbolt', x: valley.start + 9, y: springGap.road });
  b.tree(springGap.archEnd + 6, springGap.road + 0.5, 0.8);
  const calm2 = meadow(b, { length: 50, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.tree(calm2.start + 30, b.y, 1.1);
  b.flag('valley', calm2.start + 40);

  // The big hill: a Rumbleball waits at the top, ready to roll down at you.
  const big = hill(b, { height: 6, top: 16, flat: 16 });
  b.robot('rumbleball', big.topStart + 3, 0, 'rumbleball-hill');
  b.robot('buzzbolt', big.topStart + 7);
  b.flag('big-hill', big.end - 2);

  // Twin hills with a swarm between, then the third booster gap.
  const twin1 = hill(b, { height: 3.5, top: 8, flat: 8 });
  b.robot('buzzbolt', twin1.topStart + 2).robot('boingo', twin1.topStart + 6, 0.5);
  swarm(b, twin1.foot + 2, 4);
  const twin2 = climb(b, { height: 3.5, top: 8 });
  b.flag('twin-hills', twin2.topEnd - 1);
  const lastGap = boosterGap(b, { drop: 3.2, rampAt: 26 });
  gaps.push(lastGap);
  b.robotAt({ id: 'blockhead-3', kind: 'blockhead', x: lastGap.rampStart - 5, y: lastGap.runUp + 0.5 });
  b.robotAt({ id: 'rumbleball-run-up-3', kind: 'rumbleball', x: lastGap.rampStart - 10.5, y: lastGap.runUp + 0.5 });
  for (const dx of [8, 9.3]) b.robotAt({ id: `zipbug-run-up-3-${dx}`, kind: 'zipbug', x: lastGap.rampStart - dx, y: lastGap.runUp + 0.5 });

  // Calm before the cave.
  const calm3 = meadow(b, { length: 60, humps: 2, humpWidth: 20, humpHeight: 0.7 });
  b.flag('before-the-cave', calm3.end - 25);
  b.tree(calm3.start + 12, b.y, 1).tree(calm3.end - 4, b.y, 0.8);

  // The cave, with the hardest chest; the Rumbleball rolls down the exit ramp.
  const hole = cave(b, { rockId: 'cave-rocks', chest: { id: 'cave-step', part: HARDEST_CHEST_PART } });
  b.robotAt({ id: 'rumbleball-pit', kind: 'rumbleball', x: hole.exitRamp + 12.4, y: hole.exitPit + 5 });

  // After the cave: a breather, then the last gauntlet.
  const after = meadow(b, { length: 40, humps: 1, humpWidth: 16, humpHeight: 0.8 });
  b.flag('after-the-cave', after.start + 22);
  const bumps3 = bumpy(b);
  swarm(b, bumps3.start + 12, 5);
  b.robot('boingo', bumps3.start + 4, 0.5);
  const gauntlet1 = hill(b, { height: 4, top: 12, flat: 8 });
  b.robot('buzzbolt', gauntlet1.topStart + 2).robot('buzzbolt', gauntlet1.topEnd + 4);
  b.robot('blockhead', gauntlet1.topStart + 7, 0.5);
  const breather = meadow(b, { length: 24, humps: 1, humpWidth: 14, humpHeight: 0.6 });
  b.flag('gauntlet', breather.start + 18);
  const gauntlet2 = hill(b, { height: 3, top: 14, flat: 10 });
  b.robot('blockhead', gauntlet2.topStart + 8, 0.5).robot('boingo', gauntlet2.topStart + 3, 0.5).robot('buzzbolt', gauntlet2.topStart + 12);
  meadow(b, { length: 30, humps: 0, humpWidth: 1, humpHeight: 0 });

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
