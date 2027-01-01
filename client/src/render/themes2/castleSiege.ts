/**
 * How Castle Siege's ground looks: old grey-blue stone under wet grass.
 * (themes.ts reads this file as it starts, so nothing here can use its helpers.)
 */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const GRASS: StrokeStyle = { colour: '#5d9a55', width: 0.3 };
const STONE: StrokeStyle = { colour: '#8d93ab', width: 0.22 };

export const CASTLE_SIEGE_THEME: LevelTheme | null = {
  // Room for a drawbridge standing up, and for a fireball coming over.
  viewHeightM: 13,
  ground: {
    soil: ['#6b7088', '#454962', '#25283c'],
    stone: 'rgba(220,230,255,.18)',
    cave: '#1b1d33',
    cap: { depth: 17, edge: ['#9fd07a', '#5d9a55', '#356848'], grass: ['#9fd07a', '#6cae58', '#3f7c4c'] },
    capped: ['grass', 'sand', 'snow'],
    strokes: { grass: GRASS, sand: GRASS, snow: GRASS, rock: STONE, sinking: STONE, ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' } },
  },
  dust: '#aab0c8',
};
