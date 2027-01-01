/**
 * Every level on the map, in the map's order (LEVELS.md §2), whether or not
 * it has been built yet. The map shows them all; only built ones (those with
 * data in `registry.ts`) can be played. Numbers never change, so a level can
 * be built out of order without renumbering the map. There are two maps.
 * World 1's road ends at the fight with Clankosaurus, and World 2's goes on
 * from there. Boss fights have a star in place of a number, and a side stop
 * sits beside the road.
 */
import { BOSS_WORDS } from '../names.ts';
import type { WeaponId } from '../pieces.ts';

export const LEVEL_IDS = [
  'green-hills',
  'whispering-woods',
  'dusty-dunes',
  'frozen-peak',
  'train-yard',
  'deep-sea',
  'giants-playroom',
  'skyscraper-site',
  'cloud-islands',
  'moon-base',
  'dino-volcano',
  'clankosaurus',
  'big-grudge',
  'sugar-rush',
  'spooky-manor',
  'lost-temple',
  'pirate-cove',
  'crystal-caverns',
  'robot-factory',
  'funfair-frenzy',
  'pixel-planet',
  'castle-siege',
  'mothership',
] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

/** There are two maps. */
export type World = 1 | 2;

export interface LevelInfo {
  id: LevelId;
  /** Its number on the map, from 1. A boss fight has none. */
  number: number | null;
  name: string;
  /** The one thing about driving that's different here. */
  change: string;
  /** The prize, by name: in a chest, or won from a boss. Clankosaurus has none. */
  prize: string | null;
  /** The stop's picture, a file in `art/prizes`: the prize, or the boss's face. */
  prizeArt: string;
  /** The stop is a fight, not a level to drive through. */
  boss: boolean;
  /** Which map it's on. */
  world: World;
  /** Beside the road, not on it. */
  side: boolean;
  /** Two weapons its purple chests often hold pieces of: they're strong in the level after this one. */
  leans?: readonly [WeaponId, WeaponId];
}

const info = (number: number, id: LevelId, name: string, change: string, prize: string, prizeArt: string): LevelInfo => ({
  id,
  number,
  name,
  change,
  prize,
  prizeArt,
  boss: false,
  world: 1,
  side: false,
});

const world2 = (leans: readonly [WeaponId, WeaponId], ...rest: Parameters<typeof info>): LevelInfo => ({ ...info(...rest), world: 2, leans });

export const LEVELS: readonly LevelInfo[] = [
  info(1, 'green-hills', 'Green Hills', 'Hills, jumps and a hidden cave', 'Drill', 'drill'),
  info(2, 'whispering-woods', 'Whispering Woods', 'Bridges sway and logs roll', 'Saw blade', 'saw'),
  info(3, 'dusty-dunes', 'Dusty Dunes', 'Deep sand slows you down', 'Paddle wheels', 'paddle'),
  info(4, 'frozen-peak', 'Frozen Peak', 'Slippery ice and giant snowballs', 'Spiked wheels', 'spikes'),
  info(5, 'train-yard', 'Train Yard', 'The ground is moving', 'Magnet', 'magnet'),
  info(6, 'deep-sea', 'Deep Sea', 'Slow and floaty', 'Propeller', 'propeller'),
  info(7, 'giants-playroom', "Giant's Playroom", 'You are tiny. Dodge the marbles!', 'Bouncy wheels', 'ball'),
  info(8, 'skyscraper-site', 'Skyscraper Site', 'Platforms swing and lift', 'Grabber', 'grab'),
  info(9, 'cloud-islands', 'Cloud Islands', 'Let the wind carry your jumps', 'Turbo rotor', 'turbo'),
  info(10, 'moon-base', 'Moon Base', 'Low gravity makes jumps huge', 'Hover pads', 'hover'),
  info(11, 'dino-volcano', 'Dino Volcano', 'The lava is rising. Keep moving!', 'Walking robot', 'walker'),
  {
    id: 'clankosaurus',
    number: null,
    name: BOSS_WORDS.clankosaurus.name,
    change: BOSS_WORDS.clankosaurus.hint,
    prize: null,
    prizeArt: 'boss',
    boss: true,
    world: 1,
    side: false,
  },
  {
    id: 'big-grudge',
    number: null,
    name: BOSS_WORDS['big-grudge'].name,
    change: BOSS_WORDS['big-grudge'].hint,
    prize: 'Monster wheels',
    prizeArt: 'grudge',
    boss: true,
    world: 1,
    side: true,
  },
  world2(['banana', 'popcorn'], 12, 'sugar-rush', 'Sugar Rush', 'Bounce on the jelly, dodge sticky toffee', 'Toffee tyres', 'toffee'),
  world2(['bubble', 'slime'], 13, 'spooky-manor', 'Spooky Manor', 'It is dark. Follow your headlights!', 'Ghost engine', 'ghost'),
  world2(['launcher', 'pie'], 14, 'lost-temple', 'Lost Temple', 'Outrun the giant boulder', 'Tank tracks', 'tracks'),
  world2(['snowman', 'punch'], 15, 'pirate-cove', 'Pirate Cove', 'The deck tilts with every wave', 'Boat hull', 'hull'),
  world2(['plunger', 'launcher'], 16, 'crystal-caverns', 'Crystal Caverns', 'Ride the runaway mine carts', 'Crystal lamp', 'lamp'),
  world2(['quack', 'slime'], 17, 'robot-factory', 'Robot Factory', 'Conveyor belts and crushing presses', 'Helper bot', 'helper'),
  world2(['laser', 'banana'], 18, 'funfair-frenzy', 'Funfair Frenzy', 'Go fast enough to loop the loop', 'Turbo booster', 'twin'),
  world2(['pie', 'plunger'], 19, 'pixel-planet', 'Pixel Planet', 'You are inside a video game!', 'Rewind button', 'rewind'),
  world2(['laser', 'popcorn'], 20, 'castle-siege', 'Castle Siege', 'Cross the drawbridge, duck the fireballs', 'Battering ram', 'ram'),
  world2(['boombox', 'quack'], 21, 'mothership', 'The Mothership', 'Flip gravity and drive on the ceiling', 'Gravity flipper', 'flip'),
];

/** The stops along the road, in order, without the side stops. */
export const ROAD: readonly LevelInfo[] = LEVELS.filter((level) => !level.side);

export const FIRST_LEVEL: LevelId = 'green-hills';

export function isLevelId(value: unknown): value is LevelId {
  return typeof value === 'string' && (LEVEL_IDS as readonly string[]).includes(value);
}

export function levelInfo(id: LevelId): LevelInfo {
  const found = LEVELS.find((level) => level.id === id);
  if (!found) throw new Error(`no level ${id}`);
  return found;
}
