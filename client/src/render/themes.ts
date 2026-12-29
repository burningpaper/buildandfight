/**
 * How each level looks: its sky, the rows of scenery behind it, and the
 * colours of its ground. The shapes come from the design's artboards
 * (Explore for Green Hills, LevelDesert for Dusty Dunes), in the artboard's
 * own pixels: 834 tall, scaled to the screen by the backdrop. Frozen Peak's
 * come from LevelIce, Cloud Islands' from LevelClouds and Moon Base's from LevelMoon.
 *
 * A level without a theme of its own wears Green Hills', so a new level is
 * playable before its scenery is drawn.
 */
import type { LevelId } from '../../../shared/level/levels.ts';
import type { LevelStroke } from '../../../shared/level/types.ts';
import type { Vent } from './eruption.ts';
import { circlePath, dashedCurve } from './shapePaths.ts';

/** A soft row of hills or dunes: a wavy line `base` px down the artboard. */
export interface HillRow {
  kind: 'hills';
  base: number;
  wobble: number;
  colour: string;
  phase: number;
  /** How fast it slides past, against the ground's 1. */
  parallax: number;
}

/** A row of artboard shapes (paths in artboard px), repeated along the skyline. */
export interface ShapeRow {
  kind: 'shapes';
  /** The width of one repeat, in artboard px. */
  repeat: number;
  shapes: { path: string; colour: string }[];
  /** Drawn only under Reduce Motion, in place of the volcanoes below going off. */
  calmShapes?: { path: string; colour: string }[];
  /** Volcanoes in this row that erupt. They don't repeat with it. */
  vents?: Vent[];
  parallax: number;
}

export type BackdropRow = HillRow | ShapeRow;

export interface StrokeStyle {
  colour: string;
  width: number;
  /** A thin lighter line along the top, like Green Hills' grass. */
  light?: string;
  /** Drawn as a slab this deep (metres) under the line, not just a line: the desert's rock. */
  slab?: number;
}

export interface LevelTheme {
  sky: { top: string; bottom: string };
  /** The design's sun sprite, a plain disc in this colour, or the Earth seen from the moon. */
  sun: { kind: 'sprite' } | { kind: 'disc'; colour: string; radius: number } | { kind: 'earth' };
  /** A sky full of stars, some of them twinkling. */
  stars?: boolean;
  /** Where the sun sits, as a share of the screen's width and height. */
  sunAt: { x: number; y: number };
  clouds: boolean;
  rows: BackdropRow[];
  /** Metres of world from top to bottom of the screen; the camera's usual when left out. */
  viewHeightM?: number;
  ground: {
    earth: string;
    /** The shaded side of a floating island. */
    earthShade?: string;
    cave: string;
    pebble: string;
    /** Drawn instead of pebbles: small craters, a rim colour and a darker hollow (Moon Base). */
    craters?: { rim: string; hollow: string };
    strokes: Record<LevelStroke['style'], StrokeStyle>;
  };
  /** Huge jumps: the camera pulls back so you can see where you'll land. */
  cameraPullsBack?: boolean;
  /** The colour dust puffs are, kicked up from this level's sand (or snow). */
  dust: string;
  /** Dust hangs about and settles slowly, in low gravity. */
  dustDrifts?: boolean;
  /** Snow falling over everything, as on the Ice artboard. */
  snowfall?: boolean;
  /** Glowing embers floating up over everything, as on the Volcano artboard. */
  embers?: boolean;
  /** Flying dinosaurs crossing the sky. */
  pterosaurs?: boolean;
}

const GRASS: StrokeStyle = { colour: '#35a45c', width: 0.36, light: '#5cc97a' };
const GREY_ROCK: StrokeStyle = { colour: '#9b8f86', width: 0.22 };
/** Frozen Peak's ground, worn by every theme so any level can use it (Stage 38 gives the peak its own look). */
const SNOW: StrokeStyle = { colour: '#f4f9ff', width: 0.4, light: '#ffffff' };
const ICE: StrokeStyle = { colour: '#9fd4f5', width: 0.3, light: '#e2f4ff' };

export const GREEN_HILLS_THEME: LevelTheme = {
  sky: { top: '#7fd0f5', bottom: '#7fd0f5' },
  sun: { kind: 'sprite' },
  sunAt: { x: 0.47, y: 0.12 },
  clouds: true,
  rows: [
    { kind: 'hills', base: 430, wobble: 55, colour: '#5fb6d8', phase: 0, parallax: 0.15 },
    { kind: 'hills', base: 500, wobble: 45, colour: '#48b98c', phase: 1.7, parallax: 0.3 },
  ],
  ground: {
    earth: '#8a5636',
    cave: '#3a2418',
    pebble: '#704328',
    strokes: { grass: GRASS, rock: GREY_ROCK, sand: GRASS, sinking: GREY_ROCK, snow: SNOW, ice: ICE },
  },
  dust: '#e6d3b3',
};

/** LevelDesert: a warm sky, a pale sun, mesas and a pyramid, then two rows of dunes. */
export const DUSTY_DUNES_THEME: LevelTheme = {
  sky: { top: '#ffcf87', bottom: '#ffeccb' },
  sun: { kind: 'disc', colour: '#fff4cf', radius: 74 },
  sunAt: { x: 0.75, y: 0.3 },
  clouds: false,
  rows: [
    {
      kind: 'shapes',
      repeat: 1300,
      parallax: 0.1,
      shapes: [
        { path: 'M0 470V300H60L80 260H210L230 330H300V470ZM420 470L440 330H470L480 290H560L590 470Z', colour: '#d9805a' },
        { path: 'M640 470L820 250L1000 470Z', colour: '#e0a35c' },
        { path: 'M820 250L1000 470H880Z', colour: '#bf7f3f' },
      ],
    },
    { kind: 'hills', base: 430, wobble: 35, colour: '#f2bd6c', phase: 0.6, parallax: 0.18 },
    { kind: 'hills', base: 520, wobble: 50, colour: '#e8a850', phase: 2.1, parallax: 0.32 },
  ],
  ground: {
    earth: '#d98f3a',
    cave: '#5e330c',
    pebble: '#b06a24',
    strokes: {
      grass: GRASS,
      sand: { colour: '#f7c877', width: 0.36, light: '#fbe0ad' },
      rock: { colour: '#b9683f', width: 0.16, light: '#e09a72', slab: 0.9 },
      sinking: { colour: '#8a4e17', width: 0.3 },
      snow: SNOW,
      ice: ICE,
    },
  },
  dust: '#fbe0ad',
};

/**
 * LevelIce: a pale blue sky, a range of snow-capped mountains, icicles
 * hanging over the top now and then, and a thick white blanket of snow over
 * blue ice. Snow falls the whole way.
 */
export const FROZEN_PEAK_THEME: LevelTheme = {
  sky: { top: '#8fc4f0', bottom: '#e6f6ff' },
  // The artboard has no sun: the sky is all snow cloud.
  sun: { kind: 'disc', colour: '#e6f6ff', radius: 0 },
  sunAt: { x: 0.5, y: 0.2 },
  clouds: false,
  rows: [
    {
      kind: 'shapes',
      // The artboard's range, with one more valley so it repeats without a seam.
      repeat: 1300,
      parallax: 0.08,
      shapes: [
        { path: 'M0 520L170 250L300 420L470 180L660 460L820 280L1010 500L1194 330L1300 520V834H0Z', colour: '#a9cbe8' },
        {
          path: 'M170 250L230 330L190 320L160 350L130 316ZM470 180L548 296L500 280L462 318L408 270ZM820 280L884 354L836 342L790 366L772 337ZM1194 330L1240 390L1204 380L1176 404L1150 384Z',
          colour: '#ffffff',
        },
      ],
    },
    { kind: 'hills', base: 560, wobble: 40, colour: '#c8e2f6', phase: 0.9, parallax: 0.22 },
    {
      kind: 'shapes',
      // Icicles hanging from an overhang at the top, from the artboard's corner, passing by now and then.
      repeat: 2600,
      parallax: 0.35,
      shapes: [
        { path: 'M0 0H264V260L230 200L200 300L166 190L136 262L106 170L76 226L46 130L20 160Z', colour: '#cfeafb' },
        { path: 'M200 300L166 190L210 180ZM136 262L106 170L146 176Z', colour: '#9dcbe8' },
      ],
    },
  ],
  ground: {
    earth: '#5fa6d8',
    cave: '#2f6f9e',
    pebble: '#a7daf5',
    strokes: {
      grass: { colour: '#f4fbff', width: 0.5, light: '#ffffff' },
      snow: { colour: '#f4fbff', width: 0.5, light: '#ffffff' },
      ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' },
      rock: { colour: '#8aa7bf', width: 0.22 },
      sand: { colour: '#f4fbff', width: 0.5, light: '#ffffff' },
      sinking: { colour: '#8aa7bf', width: 0.3 },
    },
  },
  dust: '#ffffff',
  snowfall: true,
};

/**
 * LevelClouds: a sky from blue to pink with a low pale sun, more islands
 * floating far off, and purple rock under bright grass.
 */
export const CLOUD_ISLANDS_THEME: LevelTheme = {
  sky: { top: '#6f8cf0', bottom: '#ffd6ec' },
  sun: { kind: 'disc', colour: '#fff6cf', radius: 64 },
  sunAt: { x: 0.82, y: 0.56 },
  clouds: true,
  // Room above for the chests in the sky, and below for the clouds.
  viewHeightM: 13,
  rows: [
    {
      kind: 'shapes',
      repeat: 1300,
      parallax: 0.12,
      shapes: [
        { path: 'M420 310H540L526 332L494 343L480 370L463 341L434 330ZM1010 250H1140L1125 275L1091 287L1075 315L1057 284L1026 273Z', colour: '#a78abb' },
        { path: 'M480 370L494 343L526 332L540 310H492ZM1075 315L1091 287L1125 275L1140 250H1088Z', colour: '#8f72a6' },
        { path: 'M416 300L424 294H536L544 300V314L536 320H424L416 314ZM1006 240L1014 234H1136L1144 240V254L1136 260H1014L1006 254Z', colour: '#8fcfa6' },
      ],
    },
  ],
  ground: {
    earth: '#8d6a9c',
    earthShade: '#6d4f80',
    cave: '#4c3560',
    pebble: '#7a5a8c',
    strokes: {
      grass: { colour: '#46b35d', width: 0.42, light: '#8fe09a' },
      rock: { colour: '#6d4f80', width: 0.22 },
      sand: { colour: '#46b35d', width: 0.42, light: '#8fe09a' },
      sinking: { colour: '#6d4f80', width: 0.3 },
      snow: SNOW,
      ice: ICE,
    },
  },
  dust: '#ffffff',
};

/**
 * LevelMoon: a black starry sky with the Earth in it, dark purple hills, and
 * pale dust over grey rock dotted with craters.
 */
export const MOON_BASE_THEME: LevelTheme = {
  sky: { top: '#070a1c', bottom: '#1d2552' },
  sun: { kind: 'earth' },
  sunAt: { x: 0.637, y: 0.36 },
  stars: true,
  clouds: false,
  // Room above for the jumps.
  viewHeightM: 13,
  cameraPullsBack: true,
  rows: [{ kind: 'hills', base: 485, wobble: 40, colour: '#59608a', phase: 0.4, parallax: 0.2 }],
  ground: {
    earth: '#9aa1bd',
    cave: '#59608a',
    pebble: '#7a81a3',
    craters: { rim: '#7a81a3', hollow: '#646b8f' },
    strokes: {
      grass: { colour: '#d5daea', width: 0.42, light: '#eef1fa' },
      rock: { colour: '#7a81a3', width: 0.22 },
      sand: { colour: '#d5daea', width: 0.42, light: '#eef1fa' },
      sinking: { colour: '#7a81a3', width: 0.3 },
      snow: SNOW,
      ice: ICE,
    },
  },
  dust: '#d5daea',
  dustDrifts: true,
};

/** The boss screen (art/world/arena-sky.svg): a purple dusk, a huge orange sun, and a volcano. */
export const ARENA_THEME: LevelTheme = {
  sky: { top: '#4b2a6b', bottom: '#4b2a6b' },
  sun: { kind: 'disc', colour: '#ff8a5c', radius: 170 },
  sunAt: { x: 0.352, y: 0.396 },
  clouds: false,
  // Room above its head for the panel at the top.
  viewHeightM: 13,
  rows: [
    {
      kind: 'shapes',
      repeat: 1194,
      shapes: [
        { path: 'M0 500L150 330L270 440L440 250H500L690 470L860 330L1194 500V834H0Z', colour: '#35204f' },
        { path: 'M440 250H500L520 273L496 300L474 268L450 296L424 268Z', colour: '#ff6a3d' },
      ],
      parallax: 0.08,
    },
  ],
  ground: {
    earth: '#2b1a3e',
    cave: '#35204f',
    pebble: '#3d2857',
    strokes: {
      grass: { colour: '#e8583a', width: 0.3 },
      rock: { colour: '#e8583a', width: 0.3 },
      sand: { colour: '#e8583a', width: 0.3 },
      sinking: { colour: '#e8583a', width: 0.3 },
      snow: SNOW,
      ice: ICE,
    },
  },
  dust: '#c98a78',
};

const SPOUT = { width: 7, dash: 26, gap: 14 } as const;

/**
 * LevelVolcano: a dark sky going red at the bottom, the volcano erupting into
 * its own smoke with lava running down it (eruption.ts), and purple rock.
 */
export const DINO_VOLCANO_THEME: LevelTheme = {
  sky: { top: '#2a0f2e', bottom: '#a8362c' },
  // The volcano is the only light.
  sun: { kind: 'disc', colour: '#2a0f2e', radius: 0 },
  sunAt: { x: 0.5, y: 0.2 },
  clouds: false,
  // Room below for the lava.
  viewHeightM: 13,
  rows: [
    {
      kind: 'shapes',
      // One volcano, so far off that it's in sight nearly all the way, as on the artboard; wider apart than any phone.
      repeat: 2600,
      parallax: 0.012,
      shapes: [
        // Two more, further off, so there's always one in sight.
        { path: 'M40 645L176 392H224L390 645V834H40Z', colour: '#40203a' },
        { path: 'M176 392H224L236 412L214 436L200 410L184 428L166 411Z', colour: '#ff7a2f' },
        { path: 'M1380 645L1590 330H1650L1880 645V834H1380Z', colour: '#40203a' },
        { path: 'M1590 330H1650L1668 354L1640 392L1620 352L1596 380L1575 352Z', colour: '#ff7a2f' },
        { path: 'M560 645L830 200H970L1240 645V834H560Z', colour: '#3a1a30' },
        { path: 'M830 200H970L1000 250L960 300L920 240L890 330L850 250L820 280L802 246Z', colour: '#ff7a2f' },
      ],
      calmShapes: [
        { path: circlePath(870, 100, 56) + circlePath(1010, 70, 70), colour: '#41193a' },
        { path: circlePath(948, 126, 60) + circlePath(900, 170, 50), colour: '#48203a' },
        {
          path: dashedCurve([840, 200], [790, 90], [698, 110], SPOUT) + dashedCurve([890, 192], [894, 80], [870, 18], SPOUT) + dashedCurve([950, 196], [1030, 60], [1132, 122], SPOUT),
          colour: '#ffb03a',
        },
      ],
      vents: [
        { x: 200, y: 394, size: 0.36, every: 13, first: 9, rivers: [[[200, 410], [192, 460], [212, 510], [198, 640]]] },
        { x: 900, y: 202, size: 1, every: 11, first: 2.5, rivers: [[[890, 310], [876, 380], [908, 450], [884, 520], [920, 640]], [[822, 262], [800, 320], [764, 372], [752, 420]], [[958, 282], [990, 340], [996, 400], [1046, 460], [1060, 540], [1110, 640]]] },
        { x: 1620, y: 332, size: 0.46, every: 15, first: 6, rivers: [[[1620, 352], [1632, 430], [1606, 500], [1624, 640]]] },
      ],
    },
    { kind: 'hills', base: 530, wobble: 55, colour: '#4c2036', phase: 0.9, parallax: 0.2 },
  ],
  ground: {
    earth: '#2b1728',
    cave: '#1c0e1b',
    pebble: '#3d2136',
    strokes: {
      grass: { colour: '#6b3a4c', width: 0.4 },
      rock: { colour: '#6b3a4c', width: 0.22 },
      sand: { colour: '#6b3a4c', width: 0.4 },
      sinking: { colour: '#6b3a4c', width: 0.3 },
      snow: SNOW,
      ice: ICE,
    },
  },
  dust: '#8a5566',
  embers: true,
  pterosaurs: true,
};

const THEMES: Partial<Record<LevelId, LevelTheme>> = {
  'green-hills': GREEN_HILLS_THEME,
  'dusty-dunes': DUSTY_DUNES_THEME,
  'frozen-peak': FROZEN_PEAK_THEME,
  'cloud-islands': CLOUD_ISLANDS_THEME,
  'moon-base': MOON_BASE_THEME,
  'dino-volcano': DINO_VOLCANO_THEME,
  clankosaurus: ARENA_THEME,
};

export function themeFor(level: LevelId): LevelTheme {
  return THEMES[level] ?? GREEN_HILLS_THEME;
}
