/**
 * How each level's ground looks, how far its camera sees, and the colour of
 * its dust. The colours come from the design's living backgrounds (Explore
 * for Green Hills, then LevelForest, LevelDesert, LevelIce, LevelClouds, LevelMoon,
 * LevelVolcano, Boss and BossTruck). The scenery behind is in living/scenes.
 *
 * A level without a theme of its own wears Green Hills', so a new level is
 * playable before it has been dressed.
 */
import type { LevelId } from '../../../shared/level/levels.ts';
import { WORLD_2_THEMES } from './themes2/index.ts';
import type { LevelStroke } from '../../../shared/level/types.ts';

type EdgeStyle = LevelStroke['style'];

/** A plain line along an edge. */
export interface StrokeStyle {
  colour: string;
  width: number;
  /** A thin lighter line along the top. */
  light?: string;
  /** Drawn as a slab this deep (metres) under the line, not just a line: the desert's rock. */
  slab?: number;
}

/** Something thick growing or lying on top of the ground: grass, sand, snow, dust. Sizes in artboard px. */
export interface CapLook {
  /** How deep the middle band goes. */
  depth: number;
  /** The three bands, from the top down. */
  edge: readonly [string, string, string];
  /** Blades of grass standing on it, in these colours. */
  grass?: readonly string[];
  flowers?: readonly string[];
}

export type SoilDetail = 'ice' | 'ripples' | 'boards' | 'treads' | 'blocks' | 'plates' | 'pixels';

export interface GroundLook {
  /** The soil: just under the surface, further down, and deep. */
  soil: readonly [string, string, string];
  /** The colour of the stones in it, see-through. */
  stone: string;
  /** What else is in it: cracks in the ice, ripples in the sand, the tracks of big tyres in the stadium's dirt. Floorboards, metal plates and pixels have nothing else in them, stones least of all. */
  detail?: SoilDetail;
  /** How much darker the undersides of floating islands are, from 0 to 1. */
  shade?: number;
  cave: string;
  /** Small craters: a bright rim, a hollow, and a darker middle. */
  craters?: { rim: string; hollow: string; middle: string };
  cap: CapLook;
  /** Which edges wear the cap. The others are lines. */
  capped: readonly EdgeStyle[];
  strokes: Record<EdgeStyle, StrokeStyle>;
}

export interface LevelTheme {
  /** Metres of world from top to bottom of the screen; the camera's usual when left out. */
  viewHeightM?: number;
  ground: GroundLook;
  /** Huge jumps: the camera pulls back so you can see where you'll land. */
  cameraPullsBack?: boolean;
  /** The colour dust puffs are, kicked up from this level's sand (or snow). */
  dust: string;
  /** Dust hangs about and settles slowly, in low gravity. */
  dustDrifts?: boolean;
  /** What flies up when somebody falls in the river: big drops, then small ones. River water when left out. */
  splash?: readonly [number, number];
}

export const SOFT: readonly EdgeStyle[] = ['grass', 'sand', 'snow'];
export const lines = (soft: StrokeStyle, rock: StrokeStyle, sinking = rock): Record<EdgeStyle, StrokeStyle> => ({
  grass: soft,
  sand: soft,
  snow: soft,
  rock,
  sinking,
  // Always pale and shiny, so it can't be taken for anything you can grip.
  ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' },
});

export const GREEN_HILLS_THEME: LevelTheme = {
  ground: {
    soil: ['#a8683f', '#6b3d26', '#46261a'],
    stone: 'rgba(255,255,255,.13)',
    cave: '#3a2418',
    cap: { depth: 24, edge: ['#8fe26a', '#4cb84f', '#2b7f41'], grass: ['#8fe26a', '#5fc954', '#3a9d48'], flowers: ['#ff7aa8', '#ffffff', '#ff9d4d'] },
    capped: SOFT,
    strokes: lines({ colour: '#4cb84f', width: 0.3 }, { colour: '#9b8f86', width: 0.22 }),
  },
  dust: '#e6d3b3',
};

export const WHISPERING_WOODS_THEME: LevelTheme = {
  ground: {
    soil: ['#7a4f31', '#4d2f20', '#2f1c16'],
    stone: 'rgba(255,255,255,.13)',
    cave: '#2a1912',
    cap: { depth: 24, edge: ['#a6e05f', '#4fa844', '#286b38'], grass: ['#a6e05f', '#66bd4c', '#358a43'], flowers: ['#ffffff', '#c79bff', '#ffd84d'] },
    capped: SOFT,
    strokes: lines({ colour: '#4fa844', width: 0.3 }, { colour: '#7d6a55', width: 0.22 }),
  },
  dust: '#d9c79a',
};

export const DUSTY_DUNES_THEME: LevelTheme = {
  ground: {
    soil: ['#e0963c', '#b86a26', '#7f4418'],
    stone: 'rgba(255,225,160,.20)',
    detail: 'ripples',
    cave: '#5e330c',
    cap: { depth: 22, edge: ['#ffe3a0', '#f3bd62', '#d3913c'] },
    capped: SOFT,
    strokes: lines({ colour: '#f3bd62', width: 0.3 }, { colour: '#b9683f', width: 0.16, light: '#e09a72', slab: 0.9 }, { colour: '#8a4e17', width: 0.3 }),
  },
  dust: '#fbe0ad',
};

export const FROZEN_PEAK_THEME: LevelTheme = {
  ground: {
    soil: ['#7cc3ea', '#3f88c4', '#1f4f8f'],
    stone: 'rgba(220,245,255,.22)',
    detail: 'ice',
    cave: '#1d4c80',
    cap: { depth: 30, edge: ['#ffffff', '#e6f5ff', '#b7dcf4'] },
    capped: SOFT,
    strokes: lines({ colour: '#f4fbff', width: 0.4 }, { colour: '#8aa7bf', width: 0.22 }),
  },
  dust: '#ffffff',
};

export const CLOUD_ISLANDS_THEME: LevelTheme = {
  viewHeightM: 13,
  ground: {
    soil: ['#a77fb8', '#7a578f', '#543a6b'],
    stone: 'rgba(255,255,255,.13)',
    shade: 0.18,
    cave: '#4c3560',
    cap: { depth: 20, edge: ['#b4f08a', '#58c06a', '#2f8a5a'], grass: ['#b4f08a', '#72d070', '#3fa562'], flowers: ['#ff8ac0', '#ffffff', '#ffd84d'] },
    capped: SOFT,
    strokes: lines({ colour: '#58c06a', width: 0.3 }, { colour: '#6d4f80', width: 0.22 }),
  },
  dust: '#ffffff',
};

export const MOON_BASE_THEME: LevelTheme = {
  viewHeightM: 13,
  cameraPullsBack: true,
  ground: {
    soil: ['#aab1cd', '#6d7499', '#3a3f62'],
    stone: 'rgba(235,240,255,.22)',
    cave: '#3a3f62',
    craters: { rim: '#dfe4f6', hollow: '#7b82a8', middle: '#4d5379' },
    cap: { depth: 17, edge: ['#f3f6ff', '#c9cfe6', '#969dbe'] },
    capped: SOFT,
    strokes: lines({ colour: '#c9cfe6', width: 0.3 }, { colour: '#7a81a3', width: 0.22 }),
  },
  dust: '#d5daea',
  dustDrifts: true,
};

export const DINO_VOLCANO_THEME: LevelTheme = {
  viewHeightM: 13,
  ground: {
    soil: ['#4d2a3c', '#2b1526', '#170a16'],
    stone: 'rgba(255,170,140,.13)',
    cave: '#1c0e1b',
    cap: { depth: 14, edge: ['#b98a8a', '#7d4c58', '#4d2a3c'] },
    capped: SOFT,
    strokes: lines({ colour: '#7d4c58', width: 0.3 }, { colour: '#6b3a4c', width: 0.22 }),
  },
  dust: '#8a5566',
};

export const TRAIN_YARD_THEME: LevelTheme = {
  // The high bridge is six metres up, and the engines on it are taller than a car.
  viewHeightM: 13,
  ground: {
    soil: ['#8a6350', '#6b4838', '#3b2822'],
    stone: 'rgba(214,170,140,.24)',
    cave: '#3b2822',
    // Gravel, under the rails.
    cap: { depth: 13, edge: ['#c4a08a', '#8f6f5e', '#6b5048'] },
    capped: ['sand'],
    // Platforms are pale stone, so you can see at a glance what stands still.
    strokes: lines({ colour: '#8f6f5e', width: 0.2 }, { colour: '#cdbba9', width: 0.12, light: '#fff3dc', slab: 0.34 }),
  },
  dust: '#d9b59a',
};

export const DEEP_SEA_THEME: LevelTheme = {
  // Room above for the bubble jets and the ship; and swimming high, the camera pulls back to keep the sand in view.
  viewHeightM: 13,
  cameraPullsBack: true,
  ground: {
    soil: ['#dcb878', '#a87f4b', '#5f4a3c'],
    stone: 'rgba(255,240,205,.28)',
    cave: '#4a3a33',
    cap: { depth: 18, edge: ['#fff0c0', '#eacb8c', '#c9a062'] },
    capped: SOFT,
    strokes: lines({ colour: '#eacb8c', width: 0.3 }, { colour: '#8d7a78', width: 0.22 }),
  },
  dust: '#f3dfae',
  dustDrifts: true,
};

export const GIANTS_PLAYROOM_THEME: LevelTheme = {
  // Room above the cars for the marble runs, at the design's own scale.
  viewHeightM: 13,
  ground: {
    // Polished boards, darker and redder than the pale floor across the room, under one bright edge.
    soil: ['#c98247', '#9c5a2b', '#6f3c1c'],
    stone: 'rgba(0,0,0,0)',
    detail: 'boards',
    cave: '#4a2812',
    cap: { depth: 12, edge: ['#ffe9c4', '#e6ad6e', '#b06c36'] },
    // Never a cap: its uneven edge is for things that grow or drift.
    capped: [],
    strokes: lines({ colour: '#e9b478', width: 0.1, light: '#fff0d2', slab: 0.2 }, { colour: '#e9b478', width: 0.1, light: '#fff0d2', slab: 0.2 }),
  },
  dust: '#f6dcb4',
};

export const SKYSCRAPER_SITE_THEME: LevelTheme = {
  // Room to see what's swinging overhead.
  viewHeightM: 13,
  ground: {
    // Only the street has any: the floors above it are drawn by cityView.ts.
    soil: ['#4a3a72', '#2f2453', '#1c1538'],
    stone: 'rgba(190,170,255,.12)',
    cave: '#1c1538',
    cap: { depth: 12, edge: ['#8d7fc0', '#5d4f8f', '#3a2f66'] },
    capped: [],
    strokes: lines({ colour: '#8d7fc0', width: 0.14 }, { colour: '#7a6cae', width: 0.12, light: '#c4b8ec', slab: 0.3 }),
  },
  dust: '#d9c3d8',
};

export const ARENA_THEME: LevelTheme = {
  // Room above its head for the panel at the top.
  viewHeightM: 13,
  ground: {
    soil: ['#4a2338', '#2c1428', '#180a18'],
    stone: 'rgba(255,140,110,.13)',
    cave: '#35204f',
    cap: { depth: 13, edge: ['#ff9a5c', '#c9452f', '#7a2430'] },
    capped: [...SOFT, 'rock'],
    strokes: lines({ colour: '#c9452f', width: 0.3 }, { colour: '#c9452f', width: 0.3 }),
  },
  dust: '#c98a78',
};

export const STADIUM_THEME: LevelTheme = {
  // As much room as Clankosaurus's arena has.
  viewHeightM: 13,
  ground: {
    soil: ['#a8683c', '#6d3f26', '#3d2318'],
    stone: 'rgba(255,220,170,.15)',
    detail: 'treads',
    cave: '#3d2318',
    cap: { depth: 14, edge: ['#e2a05e', '#c07a42', '#8f5630'] },
    capped: [...SOFT, 'rock'],
    strokes: lines({ colour: '#c07a42', width: 0.3 }, { colour: '#c07a42', width: 0.3 }),
  },
  dust: '#e2aa73',
};

const THEMES: Partial<Record<LevelId, LevelTheme>> = {
  'green-hills': GREEN_HILLS_THEME,
  'whispering-woods': WHISPERING_WOODS_THEME,
  'dusty-dunes': DUSTY_DUNES_THEME,
  'frozen-peak': FROZEN_PEAK_THEME,
  'train-yard': TRAIN_YARD_THEME,
  'deep-sea': DEEP_SEA_THEME,
  'giants-playroom': GIANTS_PLAYROOM_THEME,
  'skyscraper-site': SKYSCRAPER_SITE_THEME,
  'cloud-islands': CLOUD_ISLANDS_THEME,
  'moon-base': MOON_BASE_THEME,
  'dino-volcano': DINO_VOLCANO_THEME,
  clankosaurus: ARENA_THEME,
  'big-grudge': STADIUM_THEME,
};

export function themeFor(level: LevelId): LevelTheme {
  return THEMES[level] ?? WORLD_2_THEMES[level] ?? GREEN_HILLS_THEME;
}
