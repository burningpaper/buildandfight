/**
 * Green Hills (spec §7), laid out one section at a time (see
 * `sections/hills.ts` for how the arch and the cave are layered).
 * Metres, x right, y up.
 *
 * The road, left to right: start bumps and the hilltop drill chest · the
 * booster gap onto the arch and the spring chest · the valley · the cave
 * with the hardest chest · the exit pit · Snapjaw and the gate.
 */
import { HARDEST_CHEST_PART } from '../names.ts';
import { LevelBuilder } from './builder.ts';
import { boosterGap, cave, gateRun, meadow, startHill } from './sections/hills.ts';
import type { LevelData } from './types.ts';

function buildGreenHills() {
  const b = new LevelBuilder('green-hills', -12, 0, 'grass');

  const hill = startHill(b, { hillHeight: 5, chest: { id: 'hilltop', part: 'drill' }, flag: 'hilltop' });
  // From the Robot guide, small to large. Each sits further from every flag
  // than it can reach, so nobody respawns into a fight (checked by the tests).
  // A swarm on the flat after the start bumps: drive straight through them.
  b.robot('zipbug', 16, 0.3).robot('zipbug', 17.3, 0.3).robot('zipbug', 18.6, 0.3);
  // Hovers over the climb to the hilltop chest.
  b.robotAt({ id: 'buzzbolt-hill', kind: 'buzzbolt', x: 42, y: hill.hillTop });
  b.tree(-6, 0, 1).tree(13, 0.25, 0.8).tree(29, 0, 1.1).tree(50, hill.hillTop, 0.9);

  const gap = boosterGap(b, { drop: 3.2, rampAt: 25, chest: { id: 'over-the-gap', part: 'spring' }, flag: 'over-the-gap' });
  // Behind its shield on the run-up to the booster ramp.
  b.robotAt({ id: 'blockhead-run-up', kind: 'blockhead', x: gap.rampStart - 5, y: gap.runUp + 0.5 });
  b.tree(gap.rampStart - 9, gap.runUp, 1);

  const valley = meadow(b, { length: 11, humps: 1, humpWidth: 10, humpHeight: 1.2 });
  // A second swarm and a Boingo in the valley after the arch.
  // Their heights only pick the layer (the valley, not the arch above it); they settle onto the hump.
  for (const [i, x] of [1.4, 2.7, 4].entries()) b.robotAt({ id: `zipbug-${i + 4}`, kind: 'zipbug', x: valley.start + x, y: gap.road + 0.5 });
  b.robotAt({ id: 'boingo-valley', kind: 'boingo', x: valley.start + 7.4, y: gap.road + 0.5 });
  b.tree(gap.archEnd + 6, gap.road + 0.5, 0.8);

  const hole = cave(b, { rockId: 'cave-rocks', chest: { id: 'cave-step', part: HARDEST_CHEST_PART } });
  // Up the exit ramp: hop it, and it rolls down and crashes into the pit wall.
  b.robotAt({ id: 'rumbleball-pit', kind: 'rumbleball', x: hole.exitRamp + 12.4, y: hole.exitPit + 5 });

  // On the flat after the exit ramp, clear of the Rumbleball on the ramp.
  const finish = gateRun(b, { length: 35, flag: 'before-the-boss' });
  // Snapjaw guards the gate.
  b.robot('snapjaw', finish.end - 11.5, 1, 'snapjaw-gate');
  b.tree(finish.end - 24, hole.road + 0.5, 1.1);

  return {
    level: b.build(),
    places: {
      hillTop: hill.hillTop,
      runUp: gap.runUp,
      lip: gap.lip,
      road: gap.road,
      archCeiling: gap.archCeiling,
      archFoot: gap.archFoot,
      caveCeiling: hole.caveCeiling,
      shelf: hole.shelf,
      caveFloor: hole.caveFloor,
      exitPit: hole.exitPit,
      x: {
        start: -12,
        hillFoot: hill.hillFoot,
        hillTopEnd: hill.hillTopEnd,
        rampStart: gap.rampStart,
        lip: gap.lipX,
        archTopEnd: gap.archTopEnd,
        archEnd: gap.archEnd,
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

/** Key heights and places, named so tests can talk about them. */
export const HILLS = built.places;

/** Where a car starts at a checkpoint: just above the ground there. */
export function spawnAt(level: LevelData, checkpointIndex: number): { x: number; y: number } {
  const last = level.checkpoints.length - 1;
  const checkpoint = level.checkpoints[Math.max(0, Math.min(last, checkpointIndex))]!;
  return { x: checkpoint.x, y: checkpoint.y + 1.2 };
}
