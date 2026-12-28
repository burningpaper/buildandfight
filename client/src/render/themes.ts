/**
 * How each level looks: its sky, the rows of scenery behind it, and the
 * colours of its ground. The shapes come from the design's artboards
 * (Explore for Green Hills, LevelDesert for Dusty Dunes), in the artboard's
 * own pixels: 834 tall, scaled to the screen by the backdrop.
 *
 * A level without a theme of its own wears Green Hills', so a new level is
 * playable before its scenery is drawn.
 */
import type { LevelId } from '../../../shared/level/levels.ts';
import type { LevelStroke } from '../../../shared/level/types.ts';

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
  /** The design's sun sprite, or a plain disc in this colour. */
  sun: { kind: 'sprite' } | { kind: 'disc'; colour: string; radius: number };
  /** Where the sun sits, as a share of the screen's width and height. */
  sunAt: { x: number; y: number };
  clouds: boolean;
  rows: BackdropRow[];
  ground: {
    earth: string;
    cave: string;
    pebble: string;
    strokes: Record<LevelStroke['style'], StrokeStyle>;
  };
  /** The colour dust puffs are, kicked up from this level's sand. */
  dust: string;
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

const THEMES: Partial<Record<LevelId, LevelTheme>> = {
  'green-hills': GREEN_HILLS_THEME,
  'dusty-dunes': DUSTY_DUNES_THEME,
};

export function themeFor(level: LevelId): LevelTheme {
  return THEMES[level] ?? GREEN_HILLS_THEME;
}
