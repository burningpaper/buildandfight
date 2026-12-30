/**
 * The arena: the last stop on the map, where Clankosaurus lives. Not a long
 * level but one fight, about 43 m from wall to wall, with one flag.
 *
 * It paces about on the flat either side of the dip, and leaps from one to the
 * other, so there's no far end to be safe at.
 *
 * The dip in the floor is the only place to hide. It's just deep enough for a
 * car to sit below the boss's feet, so a charge or a swinging tail passes
 * over it. Scrap spit doesn't: stay in there too long and it lands on you.
 *
 *   wall · flag · open floor · the dip · open floor · Clankosaurus · wall
 *   -10     0                  5 to 18                    26          33
 */
import type { LevelBoss, LevelData } from './types.ts';
import { LevelBuilder } from './builder.ts';

const LEFT = -10;
const RIGHT = 33;
const DIP = { start: 5, floor: 9.2, floorEnd: 13.8, end: 18, depth: 1.85 } as const;
/** Room above a standing boss for a helicopter to fly over it. */
const CEILING_M = 8;

const BOSS_PLACE: LevelBoss = { kind: 'clankosaurus', x: 26, y: 0, chargeTo: LEFT + 3.5, chargeBackTo: RIGHT - 3.5, flats: [[LEFT + 3.5, 3], [19.5, 26]] };

function buildArena(): LevelData {
  const b = new LevelBuilder('clankosaurus', LEFT, 0, 'rock', 20);
  b.road([
    [DIP.start, 0],
    [DIP.floor, -DIP.depth],
    [DIP.floorEnd, -DIP.depth],
    [DIP.end, 0],
    [RIGHT, 0],
  ]);
  b.flag('start', 0);
  // They wait behind the boss until it roars for them.
  b.calledRobot('zipbug', 28.5).calledRobot('zipbug', 29.8).calledRobot('zipbug', 31.1);
  b.calledRobot('buzzbolt', 29).calledRobot('buzzbolt', 31.5);
  b.endWall(20);
  return { ...b.build(), boss: BOSS_PLACE, flightCeilingM: CEILING_M };
}

export const CLANKOSAURUS_ARENA: LevelData = buildArena();

/** The arena's dip, named so tests can talk about it. */
export const ARENA_DIP = DIP;
