/**
 * Every level on the map, in the map's order (LEVELS.md §2), whether or not
 * it has been built yet. The map shows them all; only built ones (those with
 * data in `registry.ts`) can be played. Numbers never change, so a level can
 * be built out of order without renumbering the map. The road ends at the
 * fight with Clankosaurus. Side stops come after it in the list: they sit
 * beside the road, and have no number.
 */
import { BOSS_WORDS } from '../names.ts';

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
] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

export interface LevelInfo {
  id: LevelId;
  /** Its number on the map, from 1. A side stop has none. */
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
}

const info = (id: LevelId, name: string, change: string, prize: string, prizeArt: string): LevelInfo => ({
  id,
  number: LEVEL_IDS.indexOf(id) + 1,
  name,
  change,
  prize,
  prizeArt,
  boss: false,
});

export const LEVELS: readonly LevelInfo[] = [
  info('green-hills', 'Green Hills', 'Hills, jumps and a hidden cave', 'Drill', 'drill'),
  info('whispering-woods', 'Whispering Woods', 'Bridges sway and logs roll', 'Saw blade', 'saw'),
  info('dusty-dunes', 'Dusty Dunes', 'Deep sand slows you down', 'Paddle wheels', 'paddle'),
  info('frozen-peak', 'Frozen Peak', 'Slippery ice and giant snowballs', 'Spiked wheels', 'spikes'),
  info('train-yard', 'Train Yard', 'The ground is moving', 'Magnet', 'magnet'),
  info('deep-sea', 'Deep Sea', 'Slow and floaty', 'Propeller', 'propeller'),
  info('giants-playroom', "Giant's Playroom", 'You are tiny. Dodge the marbles!', 'Bouncy wheels', 'ball'),
  info('skyscraper-site', 'Skyscraper Site', 'Platforms swing and lift', 'Grabber', 'grab'),
  info('cloud-islands', 'Cloud Islands', 'Let the wind carry your jumps', 'Turbo rotor', 'turbo'),
  info('moon-base', 'Moon Base', 'Low gravity makes jumps huge', 'Hover pads', 'hover'),
  info('dino-volcano', 'Dino Volcano', 'The lava is rising. Keep moving!', 'Walking robot', 'walker'),
  {
    id: 'clankosaurus',
    number: LEVEL_IDS.indexOf('clankosaurus') + 1,
    name: BOSS_WORDS.clankosaurus.name,
    change: BOSS_WORDS.clankosaurus.hint,
    prize: null,
    prizeArt: 'boss',
    boss: true,
  },
  {
    id: 'big-grudge',
    number: null,
    name: BOSS_WORDS['big-grudge'].name,
    change: BOSS_WORDS['big-grudge'].hint,
    prize: 'Monster wheels',
    prizeArt: 'grudge',
    boss: true,
  },
];

/** The stops along the road, in order, without the side stops. */
export const ROAD: readonly LevelInfo[] = LEVELS.filter((level) => level.number !== null);

export const FIRST_LEVEL: LevelId = 'green-hills';

export function isLevelId(value: unknown): value is LevelId {
  return typeof value === 'string' && (LEVEL_IDS as readonly string[]).includes(value);
}

export function levelInfo(id: LevelId): LevelInfo {
  const found = LEVELS.find((level) => level.id === id);
  if (!found) throw new Error(`no level ${id}`);
  return found;
}
