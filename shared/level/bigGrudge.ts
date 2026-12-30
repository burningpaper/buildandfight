/**
 * The stadium: Big Grudge's arena, halfway along the map (design: "Second
 * boss"). One fight on a dirt floor, about 43 m from wall to wall, with one flag.
 *
 * The pit in the middle is the place to hide: a charge passes over it. He
 * paces on the flat either side and jumps from one to the other. On each side
 * lies a car he has already squashed, low enough for anyone to drive over.
 *
 *   wall · squashed car · flag · the pit · squashed car · Big Grudge · wall
 *   -10        -5          0    5 to 18       22             27        33
 */
import type { LevelBoss, LevelData, LevelWreck } from './types.ts';
import { LevelBuilder } from './builder.ts';

const LEFT = -10;
const RIGHT = 33;
const PIT = { start: 5, floor: 9.2, floorEnd: 13.8, end: 18, depth: 1.85 } as const;
/** Room above him for a helicopter to fly over. */
const CEILING_M = 8;

/** A squashed car, from its middle: sloped at both ends, flat on top. */
const WRECK = { halfTop: 1, halfWidth: 2.2, height: 0.5 } as const;
const WRECKS: readonly LevelWreck[] = [-5, 22].map((x) => ({ x, y: 0, width: WRECK.halfWidth * 2, height: WRECK.height }));

const BOSS_PLACE: LevelBoss = {
  kind: 'big-grudge', x: 27, y: 0, chargeTo: LEFT + 3.2, chargeBackTo: RIGHT - 3.2, flats: [[LEFT + 3.5, 2.3], [20.7, RIGHT - 3.5]], prize: 'monster',
};

const over = ({ x }: LevelWreck): [number, number][] => [
  [x - WRECK.halfWidth, 0], [x - WRECK.halfTop, WRECK.height], [x + WRECK.halfTop, WRECK.height], [x + WRECK.halfWidth, 0],
];

function buildStadium(): LevelData {
  const b = new LevelBuilder('big-grudge', LEFT, 0, 'rock', 20);
  b.road([
    ...over(WRECKS[0]!),
    [PIT.start, 0],
    [PIT.floor, -PIT.depth],
    [PIT.floorEnd, -PIT.depth],
    [PIT.end, 0],
    ...over(WRECKS[1]!),
    [RIGHT, 0],
  ]);
  b.flag('start', 0);
  b.endWall(20);
  return { ...b.build(), boss: BOSS_PLACE, flightCeilingM: CEILING_M, wrecks: WRECKS };
}

export const BIG_GRUDGE_STADIUM: LevelData = buildStadium();

/** The stadium's pit, named so tests can talk about it. */
export const STADIUM_PIT = PIT;

/** How high the squashed cars lift a wheel at x. The rest of the floor counts as flat: he goes straight over the pit. */
export function wreckHeightAt(x: number): number {
  const { halfTop, halfWidth, height } = WRECK;
  const share = (wreck: LevelWreck) => Math.max(0, Math.min(1, (halfWidth - Math.abs(x - wreck.x)) / (halfWidth - halfTop)));
  return height * Math.max(...WRECKS.map(share));
}
